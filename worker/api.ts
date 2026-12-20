/// <reference types="@cloudflare/workers-types" />
/**
 * API de la app (Cloudflare Worker + base de datos D1).
 * Todas las rutas empiezan con /api/.
 */
import type { Compania, Datos, Operadora, ResumenDia, Turno } from '../src/types'
import { COMPANIAS_INICIALES } from '../src/defaults'

export interface Env {
  DB: D1Database
  ASSETS: Fetcher
}

interface Config {
  companias: Compania[]
  operadoras: Operadora[] // pin = hash
  pinAdmin: string // hash
  sal: string
}

type Sesion = { rol: 'admin' } | { rol: 'operadora'; operadoraId: string }

const DIAS_SESION = 30
const MAX_FALLOS = 5
const BLOQUEO_MS = 5 * 60 * 1000

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
const error = (status: number, mensaje: string) => json({ error: mensaje }, status)

let esquemaListo = false
async function esquema(db: D1Database) {
  if (esquemaListo) return
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS config (id INTEGER PRIMARY KEY CHECK (id = 1), valor TEXT NOT NULL)'),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS turnos (id TEXT PRIMARY KEY, operadora_id TEXT NOT NULL, fecha TEXT NOT NULL, estado TEXT NOT NULL, valor TEXT NOT NULL, actualizado INTEGER NOT NULL)',
    ),
    db.prepare('CREATE INDEX IF NOT EXISTS turnos_fecha ON turnos (fecha)'),
    db.prepare('CREATE TABLE IF NOT EXISTS resumenes (fecha TEXT PRIMARY KEY, valor TEXT NOT NULL, actualizado INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sesiones (token TEXT PRIMARY KEY, valor TEXT NOT NULL, expira INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS intentos (quien TEXT PRIMARY KEY, fallos INTEGER NOT NULL, desde INTEGER NOT NULL)'),
  ])
  esquemaListo = true
}

const aleatorio = (bytes = 24) =>
  [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('')

async function hash(sal: string, pin: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sal}:${pin}`))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function leerConfig(db: D1Database): Promise<Config> {
  const fila = await db.prepare('SELECT valor FROM config WHERE id = 1').first<{ valor: string }>()
  if (fila) return JSON.parse(fila.valor) as Config
  const sal = aleatorio(16)
  const cfg: Config = {
    companias: COMPANIAS_INICIALES.map((c) => ({ ...c })),
    operadoras: [],
    pinAdmin: await hash(sal, '0000'),
    sal,
  }
  await guardarConfig(db, cfg)
  return cfg
}

const guardarConfig = (db: D1Database, cfg: Config) =>
  db.prepare('INSERT INTO config (id, valor) VALUES (1, ?1) ON CONFLICT(id) DO UPDATE SET valor = ?1').bind(JSON.stringify(cfg)).run()

async function sesionDe(req: Request, db: D1Database): Promise<Sesion | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const fila = await db
    .prepare('SELECT valor FROM sesiones WHERE token = ?1 AND expira > ?2')
    .bind(token, Date.now())
    .first<{ valor: string }>()
  return fila ? (JSON.parse(fila.valor) as Sesion) : null
}

const sinPins = (ops: Operadora[]) => ops.map((o) => ({ ...o, pin: '' }))

async function guardarTurno(db: D1Database, t: Turno) {
  await db
    .prepare(
      `INSERT INTO turnos (id, operadora_id, fecha, estado, valor, actualizado) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT(id) DO UPDATE SET operadora_id = ?2, fecha = ?3, estado = ?4, valor = ?5, actualizado = ?6`,
    )
    .bind(t.id, t.operadoraId, t.fecha, t.estado, JSON.stringify(t), Date.now())
    .run()
}

async function guardarResumen(db: D1Database, r: ResumenDia) {
  await db
    .prepare(
      'INSERT INTO resumenes (fecha, valor, actualizado) VALUES (?1, ?2, ?3) ON CONFLICT(fecha) DO UPDATE SET valor = ?2, actualizado = ?3',
    )
    .bind(r.fecha, JSON.stringify(r), Date.now())
    .run()
}

const fechaValida = (f: unknown): f is string => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f)

function turnoValido(t: unknown): t is Turno {
  const x = t as Turno
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.operadoraId === 'string' &&
    fechaValida(x.fecha) &&
    (x.estado === 'abierto' || x.estado === 'cerrado') &&
    typeof x.lineas === 'object' &&
    x.lineas !== null &&
    (x.operaciones === undefined || Array.isArray(x.operaciones))
  )
}

export async function manejarApi(request: Request, env: Env, partes: string[]): Promise<Response> {
  const db = env.DB
  if (!db) return error(500, 'La base de datos (D1) no está conectada al proyecto.')
  await esquema(db)

  const ruta = partes.join('/')
  const metodo = request.method
  const cuerpo = async <T>() => (await request.json()) as T

  // --- Rutas públicas ---
  if (metodo === 'GET' && ruta === 'publico') {
    const cfg = await leerConfig(db)
    return json({
      operadoras: cfg.operadoras.filter((o) => o.activa).map((o) => ({ id: o.id, nombre: o.nombre })),
    })
  }

  if (metodo === 'POST' && ruta === 'login') {
    const { quien, pin } = await cuerpo<{ quien: string; pin: string }>()
    if (typeof quien !== 'string' || typeof pin !== 'string') return error(400, 'Datos incompletos')
    const ahora = Date.now()
    const intento = await db.prepare('SELECT fallos, desde FROM intentos WHERE quien = ?1').bind(quien).first<{ fallos: number; desde: number }>()
    if (intento && intento.fallos >= MAX_FALLOS && ahora - intento.desde < BLOQUEO_MS)
      return error(429, 'Demasiados intentos. Espere 5 minutos.')

    const cfg = await leerConfig(db)
    const h = await hash(cfg.sal, pin)
    let sesion: Sesion | null = null
    if (quien === 'admin' && h === cfg.pinAdmin) sesion = { rol: 'admin' }
    const op = cfg.operadoras.find((o) => o.id === quien && o.activa)
    if (op && h === op.pin) sesion = { rol: 'operadora', operadoraId: op.id }

    if (!sesion) {
      const reinicia = !intento || ahora - intento.desde >= BLOQUEO_MS
      await db
        .prepare('INSERT INTO intentos (quien, fallos, desde) VALUES (?1, 1, ?2) ON CONFLICT(quien) DO UPDATE SET fallos = ?3, desde = ?4')
        .bind(quien, ahora, reinicia ? 1 : (intento!.fallos + 1), reinicia ? ahora : intento!.desde)
        .run()
      return error(401, 'PIN incorrecto')
    }
    const token = aleatorio()
    await db.batch([
      db.prepare('DELETE FROM intentos WHERE quien = ?1').bind(quien),
      db.prepare('DELETE FROM sesiones WHERE expira < ?1').bind(ahora),
      db.prepare('INSERT INTO sesiones (token, valor, expira) VALUES (?1, ?2, ?3)').bind(token, JSON.stringify(sesion), ahora + DIAS_SESION * 864e5),
    ])
    return json({ token, sesion })
  }

  // --- Rutas con sesión ---
  const sesion = await sesionDe(request, db)
  if (!sesion) return error(401, 'Sesión vencida. Entre de nuevo.')
  const esAdmin = sesion.rol === 'admin'

  if (metodo === 'POST' && ruta === 'logout') {
    const token = request.headers.get('authorization')!.replace(/^Bearer\s+/i, '')
    await db.prepare('DELETE FROM sesiones WHERE token = ?1').bind(token).run()
    return json({ ok: true })
  }

  if (metodo === 'GET' && ruta === 'estado') {
    const cfg = await leerConfig(db)
    const turnosQ = esAdmin
      ? db.prepare('SELECT valor FROM turnos ORDER BY fecha, actualizado')
      : db.prepare('SELECT valor FROM turnos WHERE operadora_id = ?1 ORDER BY fecha, actualizado').bind(sesion.operadoraId)
    const { results: turnos } = await turnosQ.all<{ valor: string }>()
    const resumenes: Record<string, ResumenDia> = {}
    if (esAdmin) {
      const { results } = await db.prepare('SELECT valor FROM resumenes').all<{ valor: string }>()
      for (const r of results) {
        const x = JSON.parse(r.valor) as ResumenDia
        resumenes[x.fecha] = x
      }
    }
    const datos: Datos = {
      version: 1,
      companias: cfg.companias,
      operadoras: sinPins(cfg.operadoras),
      turnos: turnos.map((t) => JSON.parse(t.valor) as Turno),
      resumenes,
      pinAdmin: '',
    }
    return json({ datos, sesion })
  }

  if (metodo === 'PUT' && partes[0] === 'turnos' && partes[1]) {
    const t = await cuerpo<Turno>()
    if (!turnoValido(t) || t.id !== partes[1]) return error(400, 'Turno inválido')
    if (!esAdmin) {
      if (t.operadoraId !== sesion.operadoraId) return error(403, 'Solo puede cambiar su propio turno')
      const previo = await db.prepare('SELECT operadora_id, estado FROM turnos WHERE id = ?1').bind(t.id).first<{ operadora_id: string; estado: string }>()
      if (previo && previo.operadora_id !== sesion.operadoraId) return error(403, 'Solo puede cambiar su propio turno')
      if (previo && previo.estado === 'cerrado') return error(403, 'El turno está cerrado. Pida a la encargada que lo reabra.')
    }
    await guardarTurno(db, t)
    return json({ ok: true })
  }

  if (metodo === 'PUT' && ruta === 'pin') {
    const { id, pin } = await cuerpo<{ id: string; pin: string }>()
    if (!esAdmin && id !== sesion.operadoraId) return error(403, 'Solo puede cambiar su propio PIN')
    if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) return error(400, 'El PIN debe tener de 4 a 8 números')
    const cfg = await leerConfig(db)
    const h = await hash(cfg.sal, pin)
    if (id === 'admin') cfg.pinAdmin = h
    else {
      const op = cfg.operadoras.find((o) => o.id === id)
      if (!op) return error(404, 'Operadora no encontrada')
      op.pin = h
    }
    await guardarConfig(db, cfg)
    return json({ ok: true })
  }

  if (!esAdmin) return error(403, 'Solo la encargada puede hacer esto')

  if (metodo === 'PUT' && partes[0] === 'resumenes' && fechaValida(partes[1])) {
    const r = await cuerpo<ResumenDia>()
    if (!r || r.fecha !== partes[1]) return error(400, 'Resumen inválido')
    await guardarResumen(db, r)
    return json({ ok: true })
  }

  if (metodo === 'PUT' && ruta === 'config') {
    const { companias, operadoras } = await cuerpo<{ companias: Compania[]; operadoras: Operadora[] }>()
    if (!Array.isArray(companias) || !Array.isArray(operadoras)) return error(400, 'Configuración inválida')
    const cfg = await leerConfig(db)
    const pinInicial = await hash(cfg.sal, '1234')
    cfg.companias = companias
    cfg.operadoras = operadoras.map((o) => ({
      ...o,
      pin: cfg.operadoras.find((p) => p.id === o.id)?.pin ?? pinInicial,
    }))
    await guardarConfig(db, cfg)
    return json({ ok: true })
  }

  if (metodo === 'POST' && ruta === 'importar') {
    const d = await cuerpo<Datos>()
    if (!d || d.version !== 1 || !Array.isArray(d.turnos) || !Array.isArray(d.operadoras)) return error(400, 'Respaldo inválido')
    const cfg = await leerConfig(db)
    const operadoras: Operadora[] = []
    for (const o of d.operadoras) {
      const previa = cfg.operadoras.find((p) => p.id === o.id)
      const pin = /^\d{4,8}$/.test(o.pin ?? '') ? await hash(cfg.sal, o.pin) : (previa?.pin ?? (await hash(cfg.sal, '1234')))
      operadoras.push({ ...o, pin })
    }
    cfg.companias = d.companias
    cfg.operadoras = operadoras
    if (/^\d{4,8}$/.test(d.pinAdmin ?? '')) cfg.pinAdmin = await hash(cfg.sal, d.pinAdmin)
    await guardarConfig(db, cfg)
    for (const t of d.turnos) if (turnoValido(t)) await guardarTurno(db, t)
    for (const r of Object.values(d.resumenes ?? {})) if (fechaValida(r.fecha)) await guardarResumen(db, r)
    return json({ ok: true, turnos: d.turnos.length })
  }

  return error(404, 'Ruta no encontrada')
}

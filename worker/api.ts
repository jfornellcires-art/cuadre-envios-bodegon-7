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
  pinDev?: string // hash; sin valor = acceso de desarrollador apagado
  sal: string
}

type Sesion = { rol: 'admin' } | { rol: 'dev' } | { rol: 'operadora'; operadoraId: string }

const DIAS_SESION = 30
/** La sesión de desarrollador entra desde cualquier equipo, por eso dura menos. */
const HORAS_SESION_DEV = 12
const MAX_FALLOS = 5
/** Días que se pueden pedir de una vez en /api/estado. */
const MAX_DIAS = 10
/** Días que se pueden pedir en /api/periodo: un año. */
const MAX_DIAS_PERIODO = 366
const BLOQUEO_MS = 5 * 60 * 1000
/** Autorizar una PC nueva con el PIN se hace desde internet: tras 5 fallos se bloquea 24 h (el código de 6 cifras sigue sirviendo). */
const BLOQUEO_EQUIPO_MS = 24 * 60 * 60 * 1000

/**
 * Tamaño máximo de UNA base D1 en el plan gratis de Cloudflare: 500 MB (los 5 GB son el total de la cuenta).
 * En el plan pagado son 10 GB: si se cambia de plan, cambiar este número.
 * https://developers.cloudflare.com/d1/platform/limits/
 */
const LIMITE_BASE_BYTES = 500_000_000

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
    // Para no recorrer toda la tabla al buscar los abiertos o los de una operadora (D1 cobra por fila leída).
    db.prepare("CREATE INDEX IF NOT EXISTS turnos_abiertos ON turnos (fecha) WHERE estado = 'abierto'"),
    db.prepare('CREATE INDEX IF NOT EXISTS turnos_operadora ON turnos (operadora_id, fecha)'),
    db.prepare('CREATE TABLE IF NOT EXISTS resumenes (fecha TEXT PRIMARY KEY, valor TEXT NOT NULL, actualizado INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS sesiones (token TEXT PRIMARY KEY, valor TEXT NOT NULL, expira INTEGER NOT NULL)'),
    db.prepare('CREATE TABLE IF NOT EXISTS intentos (quien TEXT PRIMARY KEY, fallos INTEGER NOT NULL, desde INTEGER NOT NULL)'),
    db.prepare(
      'CREATE TABLE IF NOT EXISTS equipos (token_hash TEXT PRIMARY KEY, id TEXT NOT NULL, nombre TEXT NOT NULL, creado INTEGER NOT NULL, ultimo INTEGER NOT NULL)',
    ),
    db.prepare('CREATE TABLE IF NOT EXISTS codigos_equipo (codigo_hash TEXT PRIMARY KEY, expira INTEGER NOT NULL)'),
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

const sha = async (texto: string) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const CODIGO_MS = 15 * 60 * 1000

/** Equipo autorizado que hace la petición (cabecera X-Equipo), o null. */
async function equipoDe(req: Request, db: D1Database): Promise<{ id: string; nombre: string; ultimo: number } | null> {
  const token = req.headers.get('x-equipo')
  if (!token) return null
  const h = await sha(token)
  const fila = await db
    .prepare('SELECT id, nombre, ultimo FROM equipos WHERE token_hash = ?1')
    .bind(h)
    .first<{ id: string; nombre: string; ultimo: number }>()
  if (fila && Date.now() - fila.ultimo > 3600_000)
    await db.prepare('UPDATE equipos SET ultimo = ?1 WHERE token_hash = ?2').bind(Date.now(), h).run()
  return fila
}

/** Cuenta un intento fallido para `quien`; devuelve un error 429 si está bloqueado. */
async function bloqueado(db: D1Database, quien: string, ms = BLOQUEO_MS) {
  const intento = await db.prepare('SELECT fallos, desde FROM intentos WHERE quien = ?1').bind(quien).first<{ fallos: number; desde: number }>()
  return !!intento && intento.fallos >= MAX_FALLOS && Date.now() - intento.desde < ms
}
async function contarFallo(db: D1Database, quien: string, ms = BLOQUEO_MS) {
  const ahora = Date.now()
  const intento = await db.prepare('SELECT fallos, desde FROM intentos WHERE quien = ?1').bind(quien).first<{ fallos: number; desde: number }>()
  const reinicia = !intento || ahora - intento.desde >= ms
  await db
    .prepare('INSERT INTO intentos (quien, fallos, desde) VALUES (?1, 1, ?2) ON CONFLICT(quien) DO UPDATE SET fallos = ?3, desde = ?4')
    .bind(quien, ahora, reinicia ? 1 : intento!.fallos + 1, reinicia ? ahora : intento!.desde)
    .run()
}

/**
 * Reserva un intento ANTES de revisar el PIN, en un solo paso de la base de datos, para que muchas
 * peticiones a la vez no pasen del límite. Devuelve false si ya está bloqueado.
 */
async function reservarIntento(db: D1Database, quien: string, ms: number) {
  const fila = await db
    .prepare(
      `INSERT INTO intentos (quien, fallos, desde) VALUES (?1, 1, ?2)
       ON CONFLICT(quien) DO UPDATE SET
         fallos = CASE WHEN ?2 - desde >= ?3 THEN 1 ELSE fallos + 1 END,
         desde = CASE WHEN ?2 - desde >= ?3 THEN ?2 ELSE desde END
       RETURNING fallos`,
    )
    .bind(quien, Date.now(), ms)
    .first<{ fallos: number }>()
  return !!fila && fila.fallos <= MAX_FALLOS
}

/** El PIN de desarrollador es lo único que protege esa entrada: largo y no obvio. Devuelve el problema, o ''. */
function problemaPinDev(pin: unknown): string {
  if (typeof pin !== 'string' || !/^\d{8,12}$/.test(pin)) return 'El PIN de desarrollador debe tener de 8 a 12 números'
  const pasos = new Set([...pin].slice(1).map((c, i) => (Number(c) - Number(pin[i]) + 10) % 10))
  if (pasos.size === 1 && [0, 1, 9].includes([...pasos][0])) return 'Ese PIN es muy fácil. No use números iguales ni seguidos.'
  return ''
}

const SESION_DEV = JSON.stringify({ rol: 'dev' } satisfies Sesion)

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
    x.lineas !== null
  )
}

export async function manejarApi(request: Request, env: Env, partes: string[]): Promise<Response> {
  const db = env.DB
  if (!db) return error(500, 'La base de datos (D1) no está conectada al proyecto.')
  await esquema(db)

  const ruta = partes.join('/')
  const metodo = request.method
  const cuerpo = async <T>() => (await request.json()) as T

  // --- Autorización del equipo (PC) ---
  const equipo = await equipoDe(request, db)
  const sesion = await sesionDe(request, db)
  const esDev = sesion?.rol === 'dev'

  if (metodo === 'GET' && ruta === 'equipo')
    return json({ autorizado: !!equipo || esDev, nombre: equipo?.nombre ?? null })

  // --- Entrada del desarrollador: desde cualquier equipo, solo con su PIN ---
  if (metodo === 'POST' && ruta === 'dev/login') {
    const { pin } = await cuerpo<{ pin?: string }>()
    if (typeof pin !== 'string' || !pin) return error(400, 'Escriba el PIN de desarrollador.')
    const cfg = await leerConfig(db)
    if (!cfg.pinDev) return error(401, 'El acceso de desarrollador no está activado.')
    if (!(await reservarIntento(db, 'dev-pin', BLOQUEO_EQUIPO_MS)))
      return error(429, 'Demasiados intentos. Espere 24 horas o ponga un PIN nuevo desde una PC autorizada.')
    if ((await hash(cfg.sal, pin)) !== cfg.pinDev) return error(401, 'PIN de desarrollador incorrecto')
    const token = aleatorio()
    const ahora = Date.now()
    await db.batch([
      db.prepare('DELETE FROM intentos WHERE quien = ?1').bind('dev-pin'),
      db.prepare('DELETE FROM sesiones WHERE expira < ?1').bind(ahora),
      db.prepare('INSERT INTO sesiones (token, valor, expira) VALUES (?1, ?2, ?3)').bind(token, SESION_DEV, ahora + HORAS_SESION_DEV * 3600_000),
    ])
    return json({ token, sesion: { rol: 'dev' } })
  }

  if (metodo === 'POST' && ruta === 'equipo/autorizar') {
    const { nombre, pin, codigo } = await cuerpo<{ nombre?: string; pin?: string; codigo?: string }>()
    const nom = typeof nombre === 'string' ? nombre.trim().slice(0, 60) : ''
    if (!nom) return error(400, 'Escriba un nombre para este equipo (ej. PC caja 1).')
    let ok = false
    if (typeof pin === 'string' && pin) {
      // Contador propio y más estricto: esta puerta queda abierta a internet (sin Cloudflare Access).
      if (await bloqueado(db, 'equipo-pin', BLOQUEO_EQUIPO_MS))
        return error(429, 'Demasiados intentos con el PIN. Espere 24 horas o use un código desde una PC ya autorizada.')
      const cfg = await leerConfig(db)
      ok = (await hash(cfg.sal, pin)) === cfg.pinAdmin
      if (!ok) await contarFallo(db, 'equipo-pin', BLOQUEO_EQUIPO_MS)
      else await db.prepare('DELETE FROM intentos WHERE quien = ?1').bind('equipo-pin').run()
    } else if (typeof codigo === 'string' && codigo) {
      if (await bloqueado(db, 'codigo-equipo')) return error(429, 'Demasiados intentos. Espere 5 minutos.')
      const h = await sha(codigo.trim())
      const fila = await db
        .prepare('SELECT expira FROM codigos_equipo WHERE codigo_hash = ?1 AND expira > ?2')
        .bind(h, Date.now())
        .first<{ expira: number }>()
      ok = !!fila
      if (ok) await db.prepare('DELETE FROM codigos_equipo WHERE codigo_hash = ?1').bind(h).run()
      else await contarFallo(db, 'codigo-equipo')
    } else return error(400, 'Escriba el PIN de encargada o el código.')
    if (!ok) return error(401, pin ? 'PIN de encargada incorrecto' : 'Código incorrecto o vencido')
    const token = aleatorio(32)
    const ahora = Date.now()
    await db
      .prepare('INSERT INTO equipos (token_hash, id, nombre, creado, ultimo) VALUES (?1, ?2, ?3, ?4, ?4)')
      .bind(await sha(token), aleatorio(8), nom, ahora)
      .run()
    return json({ token, nombre: nom })
  }

  // Todo lo demás solo desde un equipo autorizado, o con la sesión del desarrollador.
  if (!equipo && !esDev) return json({ error: 'Este equipo no está autorizado.', equipo: false }, 403)

  // --- Rutas públicas (para equipos autorizados) ---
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
  if (!sesion) return error(401, 'Sesión vencida. Entre de nuevo.')
  // El desarrollador ve y hace lo mismo que la encargada.
  const esAdmin = sesion.rol !== 'operadora'

  if (metodo === 'POST' && ruta === 'logout') {
    const token = request.headers.get('authorization')!.replace(/^Bearer\s+/i, '')
    await db.prepare('DELETE FROM sesiones WHERE token = ?1').bind(token).run()
    return json({ ok: true })
  }

  // Con ?dias=AAAA-MM-DD,... trae solo esos días y los turnos abiertos (de cualquier día).
  // Sin ?dias trae todo: historial, respaldo y las pantallas que todavía tengan cargada una versión vieja.
  if (metodo === 'GET' && ruta === 'estado') {
    const dias = new URL(request.url).searchParams.get('dias')?.split(',') ?? null
    if (dias && (dias.length > MAX_DIAS || !dias.every(fechaValida))) return error(400, 'Días inválidos')
    const marcas = dias?.map(() => '?').join(',')
    const cfg = await leerConfig(db)
    // Dos consultas unidas y no un OR: con OR, SQLite recorre la tabla completa y D1 cobra todas las filas.
    // El "+" evita que en los abiertos use el índice por operadora, que recorrería todos sus turnos.
    const suyo = esAdmin ? '' : 'AND operadora_id = ?'
    const suyoAbierto = esAdmin ? '' : 'AND +operadora_id = ?'
    const op = esAdmin ? [] : [sesion.operadoraId]
    const { results: turnos } = await (
      dias
        ? db
            .prepare(
              `SELECT valor FROM (
                 SELECT valor, fecha, actualizado FROM turnos WHERE fecha IN (${marcas}) ${suyo}
                 UNION ALL
                 SELECT valor, fecha, actualizado FROM turnos WHERE estado = 'abierto' AND fecha NOT IN (${marcas}) ${suyoAbierto}
               ) ORDER BY fecha, actualizado`,
            )
            .bind(...dias, ...op, ...dias, ...op)
        : db.prepare(`SELECT valor FROM turnos WHERE 1 = 1 ${suyo} ORDER BY fecha, actualizado`).bind(...op)
    ).all<{ valor: string }>()
    const resumenes: Record<string, ResumenDia> = {}
    if (esAdmin) {
      const { results } = await db
        .prepare(`SELECT valor FROM resumenes ${dias ? `WHERE fecha IN (${marcas})` : ''}`)
        .bind(...(dias ?? []))
        .all<{ valor: string }>()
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

  // Un mes o un año, para el resumen. Se lee solo al pedirlo y por el índice de fecha (D1 cobra por fila leída).
  // Los valores ya están guardados en JSON: se juntan sin abrirlos, para no gastar el tiempo de CPU del Worker.
  if (metodo === 'GET' && ruta === 'periodo') {
    const q = new URL(request.url).searchParams
    const desde = q.get('desde')
    const hasta = q.get('hasta')
    if (!fechaValida(desde) || !fechaValida(hasta)) return error(400, 'Fechas inválidas')
    const largo = (Date.parse(hasta) - Date.parse(desde)) / 864e5 + 1
    if (!(largo >= 1 && largo <= MAX_DIAS_PERIODO)) return error(400, 'Fechas inválidas')
    const leer = (tabla: 'turnos' | 'resumenes') =>
      db.prepare(`SELECT valor FROM ${tabla} WHERE fecha BETWEEN ?1 AND ?2 ORDER BY fecha`).bind(desde, hasta).all<{ valor: string }>()
    const [turnos, resumenes, cfg] = await Promise.all([leer('turnos'), leer('resumenes'), leerConfig(db)])
    const lista = (r: { results: { valor: string }[] }) => `[${r.results.map((x) => x.valor).join(',')}]`
    return new Response(`{"companias":${JSON.stringify(cfg.companias)},"turnos":${lista(turnos)},"resumenes":${lista(resumenes)}}`, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    })
  }

  // Espacio usado: D1 informa el tamaño de la base en cada consulta.
  if (metodo === 'GET' && ruta === 'espacio') {
    const { meta } = await db.prepare('SELECT 1').run()
    return json({ usado: meta.size_after, limite: LIMITE_BASE_BYTES })
  }

  if (metodo === 'GET' && ruta === 'dev') return json({ activo: !!(await leerConfig(db)).pinDev })

  // Poner, cambiar o quitar el PIN de desarrollador cierra las otras sesiones de desarrollador.
  if ((metodo === 'PUT' || metodo === 'DELETE') && ruta === 'dev/pin') {
    const cfg = await leerConfig(db)
    if (metodo === 'PUT') {
      const { pin } = await cuerpo<{ pin?: string }>()
      const problema = problemaPinDev(pin)
      if (problema) return error(400, problema)
      const h = await hash(cfg.sal, pin!)
      if (h === cfg.pinAdmin) return error(400, 'Use un PIN distinto al de encargada.')
      cfg.pinDev = h
    } else delete cfg.pinDev
    await guardarConfig(db, cfg)
    const token = request.headers.get('authorization')!.replace(/^Bearer\s+/i, '')
    await db.batch([
      db.prepare('DELETE FROM intentos WHERE quien = ?1').bind('dev-pin'),
      db.prepare('DELETE FROM sesiones WHERE valor = ?1 AND token <> ?2').bind(SESION_DEV, metodo === 'PUT' ? token : ''),
    ])
    return json({ ok: true })
  }

  if (metodo === 'GET' && ruta === 'equipos') {
    const { results } = await db
      .prepare('SELECT id, nombre, creado, ultimo FROM equipos ORDER BY creado')
      .all<{ id: string; nombre: string; creado: number; ultimo: number }>()
    return json({ equipos: results.map((e) => ({ ...e, esEste: e.id === equipo?.id })) })
  }

  if (metodo === 'PUT' && partes[0] === 'equipos' && partes[1]) {
    const { nombre } = await cuerpo<{ nombre?: string }>()
    const nom = typeof nombre === 'string' ? nombre.trim().slice(0, 60) : ''
    if (!nom) return error(400, 'Escriba un nombre para el equipo.')
    await db.prepare('UPDATE equipos SET nombre = ?1 WHERE id = ?2').bind(nom, partes[1]).run()
    return json({ ok: true })
  }

  if (metodo === 'DELETE' && partes[0] === 'equipos' && partes[1]) {
    await db.prepare('DELETE FROM equipos WHERE id = ?1').bind(partes[1]).run()
    return json({ ok: true })
  }

  if (metodo === 'POST' && ruta === 'equipos/codigo') {
    const codigo = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, '0')
    const expira = Date.now() + CODIGO_MS
    await db.batch([
      db.prepare('DELETE FROM codigos_equipo WHERE expira < ?1').bind(Date.now()),
      db.prepare('INSERT OR REPLACE INTO codigos_equipo (codigo_hash, expira) VALUES (?1, ?2)').bind(await sha(codigo), expira),
    ])
    return json({ codigo, expira })
  }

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

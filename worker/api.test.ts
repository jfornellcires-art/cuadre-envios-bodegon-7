import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Json = Record<string, unknown>
type Cab = { token?: string; equipo?: string }

/** Tamaño de la base (bytes) que informa la imitación de D1. */
let tamano = 0

/** Imitación mínima de D1 sobre SQLite en memoria. */
function d1() {
  const base = new DatabaseSync(':memory:')
  const prepare = (sql: string) => {
    let args: (string | number)[] = []
    const st = {
      bind: (...a: (string | number)[]) => ((args = a), st),
      first: async () => base.prepare(sql).get(...args) ?? null,
      all: async () => ({ results: base.prepare(sql).all(...args) }),
      run: async () => ({ ...base.prepare(sql).run(...args), meta: { size_after: tamano } }),
    }
    return st
  }
  return { prepare, batch: async (l: { run: () => Promise<unknown> }[]) => { for (const s of l) await s.run() } }
}

let pedir: (metodo: string, ruta: string, cuerpo?: unknown, cab?: Cab) => Promise<{ status: number; data: Json }>
let pc: Cab // PC autorizada con sesión de encargada

const PIN = '80461937'

beforeEach(async () => {
  vi.resetModules()
  vi.useRealTimers()
  const { manejarApi } = await import('./api')
  const env = { DB: d1() } as unknown as Parameters<typeof manejarApi>[1]
  pedir = async (metodo, ruta, cuerpo, cab = {}) => {
    const req = new Request(`https://app.test/api/${ruta}`, {
      method: metodo,
      headers: {
        ...(cab.token ? { authorization: `Bearer ${cab.token}` } : {}),
        ...(cab.equipo ? { 'x-equipo': cab.equipo } : {}),
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
    const r = await manejarApi(req as unknown as Parameters<typeof manejarApi>[0], env, ruta.split('?')[0].split('/'))
    return { status: r.status, data: (await r.json()) as Json }
  }
  const equipo = (await pedir('POST', 'equipo/autorizar', { nombre: 'PC 1', pin: '0000' })).data.token as string
  const token = (await pedir('POST', 'login', { quien: 'admin', pin: '0000' }, { equipo })).data.token as string
  pc = { equipo, token }
})

const activar = (pin = PIN) => pedir('PUT', 'dev/pin', { pin }, pc)
const entrarDev = async (pin = PIN) => pedir('POST', 'dev/login', { pin })

describe('acceso de desarrollador', () => {
  it('apagado mientras no tenga PIN', async () => {
    expect((await entrarDev()).status).toBe(401)
    expect((await pedir('GET', 'dev', undefined, pc)).data).toEqual({ activo: false })
  })

  it('entra desde un equipo sin autorizar y ve lo mismo que la encargada', async () => {
    expect((await activar()).status).toBe(200)
    const token = (await entrarDev()).data.token as string
    expect((await pedir('GET', 'equipo', undefined, { token })).data.autorizado).toBe(true)
    expect((await pedir('GET', 'estado', undefined, { token })).data.sesion).toEqual({ rol: 'dev' })
    expect((await pedir('GET', 'equipos', undefined, { token })).status).toBe(200)
  })

  it('las demás sesiones siguen necesitando un equipo autorizado', async () => {
    expect((await pedir('GET', 'estado', undefined, { token: pc.token })).status).toBe(403)
    expect((await pedir('GET', 'publico')).status).toBe(403)
    expect((await pedir('PUT', 'dev/pin', { pin: PIN }, { token: pc.token })).status).toBe(403)
  })

  it('una operadora no puede poner el PIN de desarrollador', async () => {
    await pedir('PUT', 'config', { companias: [], operadoras: [{ id: 'o1', nombre: 'Ana', pin: '', activa: true }] }, pc)
    const token = (await pedir('POST', 'login', { quien: 'o1', pin: '1234' }, pc)).data.token as string
    expect((await pedir('PUT', 'dev/pin', { pin: PIN }, { equipo: pc.equipo, token })).status).toBe(403)
  })

  it('rechaza PIN cortos, fáciles o iguales al de encargada', async () => {
    for (const p of ['1234567', '11111111', '12345678', '87654321', 'abcdefgh']) expect((await activar(p)).status).toBe(400)
    await pedir('PUT', 'pin', { id: 'admin', pin: PIN }, pc)
    expect((await activar(PIN)).status).toBe(400)
  })

  it('5 fallos bloquean 24 horas, aunque lleguen todos a la vez', async () => {
    await activar()
    const r = await Promise.all(Array.from({ length: 12 }, () => entrarDev('99999990')))
    expect(r.filter((x) => x.status === 401)).toHaveLength(5)
    expect(r.filter((x) => x.status === 429)).toHaveLength(7)
    expect((await entrarDev()).status).toBe(429)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 24 * 3600_000 + 1000 })
    expect((await entrarDev()).status).toBe(200)
  })

  it('poner un PIN nuevo desde una PC autorizada quita el bloqueo y cierra las sesiones viejas', async () => {
    await activar()
    const token = (await entrarDev()).data.token as string
    for (let i = 0; i < 5; i++) await entrarDev('99999990')
    await activar('50283917')
    expect((await pedir('GET', 'estado', undefined, { token })).status).toBe(403)
    expect((await entrarDev('50283917')).status).toBe(200)
  })

  it('quitar el acceso cierra la sesión; y la sesión vence a las 12 horas', async () => {
    await activar()
    const token = (await entrarDev()).data.token as string
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 12 * 3600_000 + 1000 })
    expect((await pedir('GET', 'estado', undefined, { token })).status).toBe(403)
    vi.useRealTimers()
    expect((await pedir('GET', 'estado', undefined, { token })).status).toBe(200)
    await pedir('DELETE', 'dev/pin', undefined, pc)
    expect((await pedir('GET', 'estado', undefined, { token })).status).toBe(403)
    expect((await entrarDev()).status).toBe(401)
  })
})

describe('espacio de la base de datos', () => {
  it('la encargada ve lo usado y el límite de 500 MB', async () => {
    tamano = 450_000_000
    expect((await pedir('GET', 'espacio', undefined, pc)).data).toEqual({ usado: 450_000_000, limite: 500_000_000 })
  })

  it('una operadora no puede verlo', async () => {
    await pedir('PUT', 'config', { companias: [], operadoras: [{ id: 'o1', nombre: 'Ana', pin: '', activa: true }] }, pc)
    const token = (await pedir('POST', 'login', { quien: 'o1', pin: '1234' }, pc)).data.token as string
    expect((await pedir('GET', 'espacio', undefined, { equipo: pc.equipo, token })).status).toBe(403)
  })
})

describe('estado por días', () => {
  const turno = (id: string, operadoraId: string, fecha: string, estado = 'cerrado') => ({ id, operadoraId, fecha, estado, lineas: {} })
  const ids = (d: Json) => (d.datos as { turnos: { id: string }[] }).turnos.map((t) => t.id)
  const resumenes = (d: Json) => Object.keys((d.datos as { resumenes: Json }).resumenes)

  beforeEach(async () => {
    await pedir('PUT', 'config', { companias: [], operadoras: [{ id: 'y', nombre: 'Y', pin: '', activa: true }] }, pc)
    for (const t of [
      turno('viejo', 'y', '2026-01-05'),
      turno('olvidado', 'y', '2026-02-01', 'abierto'),
      turno('ajeno', 'm', '2026-12-29', 'abierto'),
      turno('hoy', 'y', '2026-12-29'),
    ])
      await pedir('PUT', `turnos/${t.id}`, t, pc)
    for (const fecha of ['2026-01-05', '2026-12-29']) await pedir('PUT', `resumenes/${fecha}`, { fecha, out: {}, deposito: 0, bolsas: [] }, pc)
  })

  it('trae los días pedidos y los abiertos de cualquier día', async () => {
    const r = await pedir('GET', 'estado?dias=2026-12-29', undefined, pc)
    expect(ids(r.data)).toEqual(['olvidado', 'ajeno', 'hoy'])
    expect(resumenes(r.data)).toEqual(['2026-12-29'])
    const dos = await pedir('GET', 'estado?dias=2026-12-29,2026-01-05', undefined, pc)
    expect(ids(dos.data)).toEqual(['viejo', 'olvidado', 'ajeno', 'hoy'])
    expect(resumenes(dos.data)).toHaveLength(2)
  })

  it('sin días trae todo', async () => {
    const r = await pedir('GET', 'estado', undefined, pc)
    expect(ids(r.data)).toHaveLength(4)
    expect(resumenes(r.data)).toHaveLength(2)
  })

  it('la operadora solo ve lo suyo, con días o sin días', async () => {
    const token = (await pedir('POST', 'login', { quien: 'y', pin: '1234' }, { equipo: pc.equipo })).data.token as string
    const op = { equipo: pc.equipo, token }
    const r = await pedir('GET', 'estado?dias=2026-12-29', undefined, op)
    expect(ids(r.data)).toEqual(['olvidado', 'hoy'])
    expect(resumenes(r.data)).toEqual([])
    expect(ids((await pedir('GET', 'estado', undefined, op)).data)).toEqual(['viejo', 'olvidado', 'hoy'])
  })

  it('un periodo trae solo esas fechas, y solo a la encargada', async () => {
    const r = await pedir('GET', 'periodo?desde=2026-12-01&hasta=2026-12-31', undefined, pc)
    expect((r.data.turnos as { id: string }[]).map((t) => t.id).sort()).toEqual(['ajeno', 'hoy'])
    expect(r.data.resumenes).toMatchObject([{ fecha: '2026-12-29' }])
    expect((await pedir('GET', 'periodo?desde=2026-01-01&hasta=2026-12-31', undefined, pc)).data.turnos).toHaveLength(4)
    for (const q of ['', '?desde=2026-12-31&hasta=2026-12-01', '?desde=2025-01-01&hasta=2026-12-31', '?desde=ayer&hasta=hoy'])
      expect((await pedir('GET', `periodo${q}`, undefined, pc)).status).toBe(400)
    const token = (await pedir('POST', 'login', { quien: 'y', pin: '1234' }, { equipo: pc.equipo })).data.token as string
    expect((await pedir('GET', 'periodo?desde=2026-12-01&hasta=2026-12-31', undefined, { equipo: pc.equipo, token })).status).toBe(403)
  })

  it('rechaza días mal escritos', async () => {
    expect((await pedir('GET', 'estado?dias=ayer', undefined, pc)).status).toBe(400)
    expect((await pedir('GET', 'estado?dias=', undefined, pc)).status).toBe(400)
  })
})

import { useCallback, useEffect, useRef, useState } from 'react'
import { hoy } from './money'
import type { Datos, ResumenDia } from './types'

/**
 * Capa de datos v2: todo se guarda en la nube (Cloudflare D1) a través de /api.
 * Las pantallas solo usan `datos` y `actualizar`; esta capa envía los cambios.
 */

export type Sesion = { tipo: 'operadora'; operadoraId: string } | { tipo: 'admin'; dev?: boolean }
type SesionApi = { rol: 'admin' } | { rol: 'dev' } | { rol: 'operadora'; operadoraId: string }

const CLAVE_TOKEN = 'cuadre-envios-bodegon-7:token'
const CLAVE_V1 = 'cuadre-envios-bodegon-7:datos'
/** Sesión de la operadora guardada mientras el menú de encargada está desbloqueado. */
const CLAVE_TOKEN_OP = 'cuadre-envios-bodegon-7:token-operadora'
const CLAVE_OP_ID = 'cuadre-envios-bodegon-7:operadora-base'
const REFRESCO_MS = 30_000
/** Token que identifica este equipo (PC) como autorizado por la encargada. */
const CLAVE_EQUIPO = 'cuadre-envios-bodegon-7:equipo'
/** Evento que avisa que el servidor ya no reconoce este equipo. */
export const EVENTO_EQUIPO_NO = 'cuadre:equipo-no-autorizado'

export class ErrorApi extends Error {
  status: number
  constructor(status: number, mensaje: string) {
    super(mensaje)
    this.status = status
  }
}

export async function api<T>(ruta: string, metodo = 'GET', cuerpo?: unknown): Promise<T> {
  const token = localStorage.getItem(CLAVE_TOKEN)
  const equipo = localStorage.getItem(CLAVE_EQUIPO)
  const res = await fetch(`/api/${ruta}`, {
    method: metodo,
    headers: {
      ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(equipo ? { 'x-equipo': equipo } : {}),
    },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; equipo?: boolean }
  if (res.status === 403 && data.equipo === false) window.dispatchEvent(new Event(EVENTO_EQUIPO_NO))
  if (!res.ok) throw new ErrorApi(res.status, data.error ?? `Error ${res.status}`)
  return data
}

const aSesion = (s: SesionApi): Sesion =>
  s.rol === 'operadora' ? { tipo: 'operadora', operadoraId: s.operadoraId } : { tipo: 'admin', dev: s.rol === 'dev' }

export async function entrar(quien: string, pin: string): Promise<void> {
  const r = await api<{ token: string }>('login', 'POST', { quien, pin })
  localStorage.setItem(CLAVE_TOKEN, r.token)
}

/** Quién entra como desarrollador (con su propio PIN, sin que el equipo esté autorizado). */
export const DESARROLLADOR = 'desarrollador'
async function entrarDev(pin: string): Promise<void> {
  const r = await api<{ token: string }>('dev/login', 'POST', { pin })
  localStorage.setItem(CLAVE_TOKEN, r.token)
}
export const estadoDev = () => api<{ activo: boolean }>('dev')
export const ponerPinDev = (pin: string) => api('dev/pin', 'PUT', { pin })
export const quitarDev = () => api('dev/pin', 'DELETE')

export const estadoEquipo = () => api<{ autorizado: boolean; nombre: string | null }>('equipo')

export async function autorizarEquipo(nombre: string, clave: { pin: string } | { codigo: string }) {
  const r = await api<{ token: string }>('equipo/autorizar', 'POST', { nombre, ...clave })
  localStorage.setItem(CLAVE_EQUIPO, r.token)
}

export interface EquipoInfo {
  id: string
  nombre: string
  creado: number
  ultimo: number
  esEste: boolean
}
/** Días sin usar a partir de los cuales un equipo se marca como "sin uso". */
export const DIAS_SIN_USO = 30
/** Horas durante las que un equipo recién autorizado se avisa en el Panel de hoy. */
export const HORAS_EQUIPO_NUEVO = 24
export const listarEquipos = () => api<{ equipos: EquipoInfo[] }>('equipos')
export const renombrarEquipo = (id: string, nombre: string) => api(`equipos/${id}`, 'PUT', { nombre })
export const quitarEquipo = (id: string) => api(`equipos/${id}`, 'DELETE')
export const generarCodigoEquipo = () => api<{ codigo: string; expira: number }>('equipos/codigo', 'POST')

export interface Espacio {
  /** Bytes que ocupa la base de datos. */
  usado: number
  /** Bytes que admite como máximo. */
  limite: number
}
/** Parte del espacio (0 a 1) a partir de la cual se avisa en el Panel de hoy. */
export const AVISO_ESPACIO = 0.9
export const leerEspacio = () => api<Espacio>('espacio')
export const espacioCasiLleno = (e: Espacio) => e.usado >= e.limite * AVISO_ESPACIO
/** Ej. "12.3 MB de 500 MB (2.5%)". Se trunca, para no decir 90% antes de llegar. */
export const textoEspacio = ({ usado, limite }: Espacio) => {
  const trunc1 = (n: number) => (n < 0.1 ? 'menos de 0.1' : Math.floor(n * 10) / 10)
  return `${trunc1(usado / 1e6)} MB de ${limite / 1e6} MB (${trunc1((usado / limite) * 100)}%)`
}

export const cambiarPin = (id: string, pin: string) => api('pin', 'PUT', { id, pin })

export const importarRespaldo = (d: Datos) => api<{ turnos: number }>('importar', 'POST', d)

/** Datos de la versión 1 que quedaron guardados en este navegador, si hay. */
export function datosV1(): Datos | null {
  try {
    const raw = localStorage.getItem(CLAVE_V1)
    if (!raw) return null
    const d = JSON.parse(raw) as Datos
    return d.version === 1 && (d.turnos.length > 0 || d.operadoras.length > 0) ? d : null
  } catch {
    return null
  }
}
export const olvidarV1 = () => localStorage.removeItem(CLAVE_V1)

export function useNube() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [cargando, setCargando] = useState(() => !!localStorage.getItem(CLAVE_TOKEN))
  const [aviso, setAviso] = useState('')
  const ref = useRef<Datos | null>(null)
  const enviando = useRef(0)
  /** Guardados en camino, para esperar a que terminen. */
  const pendientes = useRef(new Set<Promise<void>>())
  /** Cuenta los guardados: una lectura que empezó antes de uno puede traer datos viejos. */
  const guardados = useRef(0)
  /** Se descartó una lectura por un guardado en camino: hay que leer otra vez al terminar. */
  const releer = useRef(false)
  const lectura = useRef(0)
  /** Día que se está viendo además de hoy; null = solo hoy. */
  const viendo = useRef<string | null>(null)
  /** Días que están en `datos`. Los demás siguen en la nube y se leen al pedirlos. */
  const [dias, setDiasEstado] = useState<string[]>([])
  const cargados = useRef<string[]>([])
  const setDias = useCallback((d: string[]) => {
    cargados.current = d
    setDiasEstado(d)
  }, [])
  const esDev = useRef(false)

  const [operadoraBase, setOperadoraBase] = useState<string | null>(() =>
    localStorage.getItem(CLAVE_TOKEN_OP) ? localStorage.getItem(CLAVE_OP_ID) : null,
  )

  const salirLocal = useCallback(() => {
    localStorage.removeItem(CLAVE_TOKEN)
    localStorage.removeItem(CLAVE_TOKEN_OP)
    localStorage.removeItem(CLAVE_OP_ID)
    setOperadoraBase(null)
    ref.current = null
    lectura.current++ // lo que venga en camino ya no cuenta
    setDias([])
    setDatos(null)
    setSesion(null)
  }, [setDias])

  /** Lee de la nube hoy, el día que se está viendo y los turnos abiertos. */
  const recargar = useCallback(async () => {
    const n = ++lectura.current
    const g = guardados.current
    const pedidos = [...new Set([hoy(), ...(viendo.current ? [viendo.current] : [])])]
    try {
      const r = await api<{ datos: Datos; sesion: SesionApi }>(`estado?dias=${pedidos.join(',')}`)
      if (n !== lectura.current) return // ya hay una lectura más nueva en camino
      if (enviando.current > 0 || g !== guardados.current) {
        // No pisar cambios que se están guardando: se lee otra vez al terminar.
        releer.current = true
        if (enviando.current === 0) void recargarRef.current()
        return
      }
      releer.current = false
      setDias(pedidos)
      ref.current = r.datos
      setDatos(r.datos)
      setSesion(aSesion(r.sesion))
      esDev.current = r.sesion.rol === 'dev'
      setAviso('')
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 401) {
        // Si venció la sesión de encargada, se vuelve a la de la operadora.
        const tokenOp = localStorage.getItem(CLAVE_TOKEN_OP)
        if (tokenOp && localStorage.getItem(CLAVE_TOKEN) !== tokenOp) {
          localStorage.setItem(CLAVE_TOKEN, tokenOp)
          localStorage.removeItem(CLAVE_TOKEN_OP)
          localStorage.removeItem(CLAVE_OP_ID)
          setOperadoraBase(null)
          return
        } else salirLocal()
      }
      // Sesión de desarrollador vencida en un equipo no autorizado: no se dejan los datos en pantalla.
      else if (e instanceof ErrorApi && e.status === 403 && esDev.current) salirLocal()
      else setAviso('Sin conexión con el servidor. Se reintentará.')
    } finally {
      setCargando(false)
    }
  }, [salirLocal, setDias])
  const recargarRef = useRef(recargar)

  /** Dice qué día se está viendo; si no está en `datos`, lo trae. */
  const verDia = useCallback(
    (dia: string | null) => {
      if (viendo.current === dia) return
      viendo.current = dia
      if (dia && !cargados.current.includes(dia)) void recargar()
    },
    [recargar],
  )

  /** Espera a que terminen los guardados en camino. */
  const esperarGuardado = useCallback(async () => {
    while (pendientes.current.size) await Promise.all(pendientes.current)
  }, [])

  /** Trae TODOS los días (historial, respaldo, borrar una compañía). Solo cuando hace falta: lee la base completa. */
  const leerTodo = useCallback(async (): Promise<Datos> => {
    await esperarGuardado()
    return (await api<{ datos: Datos }>('estado')).datos
  }, [esperarGuardado])

  useEffect(() => {
    if (localStorage.getItem(CLAVE_TOKEN)) void recargar()
  }, [recargar])

  // Refresca para ver lo que entran otros equipos. En segundo plano no lee; al volver, lee enseguida.
  const conSesion = !!sesion
  useEffect(() => {
    if (!conSesion) return
    const siVisible = () => {
      if (document.visibilityState === 'visible') void recargar()
    }
    const id = window.setInterval(siVisible, REFRESCO_MS)
    document.addEventListener('visibilitychange', siVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', siVisible)
    }
  }, [conSesion, recargar])

  const enviar = useCallback(
    async (envios: Promise<unknown>[]) => {
      enviando.current++
      guardados.current++
      try {
        await Promise.all(envios)
      } catch (e) {
        setAviso(`No se pudo guardar: ${e instanceof Error ? e.message : 'error'}`)
        enviando.current--
        await recargar()
        return
      }
      enviando.current--
      if (releer.current && enviando.current === 0) void recargar()
    },
    [recargar],
  )

  const actualizar = useCallback(
    (fn: (d: Datos) => Datos) => {
      const previo = ref.current
      if (!previo) return
      const nuevo = fn(previo)
      ref.current = nuevo
      setDatos(nuevo)

      const envios: Promise<unknown>[] = []
      for (const t of nuevo.turnos) {
        if (previo.turnos.find((p) => p.id === t.id) !== t) envios.push(api(`turnos/${t.id}`, 'PUT', t))
      }
      for (const [fecha, r] of Object.entries(nuevo.resumenes)) {
        if (previo.resumenes[fecha] !== r) envios.push(api(`resumenes/${fecha}`, 'PUT', r))
      }
      if (previo.companias !== nuevo.companias || previo.operadoras !== nuevo.operadoras) {
        envios.push(api('config', 'PUT', { companias: nuevo.companias, operadoras: nuevo.operadoras }))
      }
      if (envios.length) {
        const p: Promise<void> = enviar(envios).finally(() => pendientes.current.delete(p))
        pendientes.current.add(p)
      }
    },
    [enviar],
  )

  /**
   * Guarda el resumen de un día y lo vuelve a leer de la nube para comprobar que quedó completo.
   * Da error si algo no quedó guardado.
   */
  const guardarComprobado = useCallback(
    async (r: ResumenDia) => {
      await esperarGuardado()
      enviando.current++
      guardados.current++
      try {
        await api(`resumenes/${r.fecha}`, 'PUT', r)
        const leido = (await api<{ datos: Datos }>(`estado?dias=${r.fecha}`)).datos.resumenes[r.fecha]
        if (JSON.stringify(leido) !== JSON.stringify(r)) throw new Error('Lo guardado no coincide con la pantalla.')
        if (ref.current) {
          ref.current = { ...ref.current, resumenes: { ...ref.current.resumenes, [r.fecha]: r } }
          setDatos(ref.current)
        }
      } finally {
        enviando.current--
      }
      if (releer.current && enviando.current === 0) void recargar()
    },
    [esperarGuardado, recargar],
  )

  const iniciar = useCallback(
    async (quien: string, pin: string) => {
      await (quien === DESARROLLADOR ? entrarDev(pin) : entrar(quien, pin))
      setCargando(true)
      await recargar()
    },
    [recargar],
  )

  const salir = useCallback(async () => {
    try {
      await api('logout', 'POST')
      const tokenOp = localStorage.getItem(CLAVE_TOKEN_OP)
      if (tokenOp) {
        localStorage.setItem(CLAVE_TOKEN, tokenOp)
        await api('logout', 'POST')
      }
    } catch {
      // aunque falle, se sale en este equipo
    }
    salirLocal()
  }, [salirLocal])

  /** Desde la sesión de una operadora: entra con el PIN de encargada sin perder la sesión de la operadora. */
  const desbloquear = useCallback(
    async (pin: string) => {
      if (sesion?.tipo !== 'operadora') return
      const tokenOp = localStorage.getItem(CLAVE_TOKEN)
      const r = await api<{ token: string }>('login', 'POST', { quien: 'admin', pin })
      if (tokenOp) localStorage.setItem(CLAVE_TOKEN_OP, tokenOp)
      localStorage.setItem(CLAVE_OP_ID, sesion.operadoraId)
      localStorage.setItem(CLAVE_TOKEN, r.token)
      setOperadoraBase(sesion.operadoraId)
      await recargar()
    },
    [sesion, recargar],
  )

  /** Cierra la sesión de encargada y vuelve a la de la operadora. */
  const bloquear = useCallback(async () => {
    const tokenOp = localStorage.getItem(CLAVE_TOKEN_OP)
    if (!tokenOp) return
    try {
      await api('logout', 'POST')
    } catch {
      // igual se vuelve a la operadora
    }
    localStorage.setItem(CLAVE_TOKEN, tokenOp)
    localStorage.removeItem(CLAVE_TOKEN_OP)
    localStorage.removeItem(CLAVE_OP_ID)
    setOperadoraBase(null)
    await recargar()
  }, [recargar])

  return {
    datos,
    dias,
    sesion,
    operadoraBase,
    cargando,
    aviso,
    actualizar,
    recargar,
    verDia,
    leerTodo,
    esperarGuardado,
    guardarComprobado,
    iniciar,
    salir,
    desbloquear,
    bloquear,
  }
}

export function descargarRespaldo(d: Datos) {
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `respaldo-cuadre-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export function descargarCSV(nombre: string, filas: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = filas.map((f) => f.map(esc).join(',')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  a.click()
  URL.revokeObjectURL(a.href)
}

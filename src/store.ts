import { useCallback, useEffect, useRef, useState } from 'react'
import {
  borrarPendiente,
  cambios,
  conflicto,
  escribirPendiente,
  fechaDe,
  igual,
  leerCola,
  operadoraDe,
  unir,
  yaEnviadoPorOtra,
  type Config,
  type Pendiente,
} from './cola'
import { hoy } from './money'
import type { Datos, ResumenDia, Turno } from './types'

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
  /** El equipo dejó de estar autorizado (no es que se rechazó lo que se mandó). */
  equipoNo: boolean
  constructor(status: number, mensaje: string, equipoNo = false) {
    super(mensaje)
    this.status = status
    this.equipoNo = equipoNo
  }
}

/** Con internet malo una petición puede quedarse colgada: pasado este tiempo se da por fallida. */
const ESPERA_MS = 30_000

export async function api<T>(ruta: string, metodo = 'GET', cuerpo?: unknown, esperaMs = ESPERA_MS): Promise<T> {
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
    signal: AbortSignal.timeout(esperaMs),
  })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; equipo?: boolean }
  if (res.status === 403 && data.equipo === false) window.dispatchEvent(new Event(EVENTO_EQUIPO_NO))
  if (!res.ok) throw new ErrorApi(res.status, data.error ?? `Error ${res.status}`, data.equipo === false)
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

export const importarRespaldo = (d: Datos) => api<{ turnos: number }>('importar', 'POST', d, 5 * 60_000)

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

/** Espera entre reintentos cuando no se pudo guardar. */
const REINTENTOS_MS = [5_000, 10_000, 20_000, 30_000]

export interface EstadoCola {
  /** Cambios que todavía no llegan a la nube. */
  total: number
  /** De esos, los que no puede mandar quien está dentro (son de otra operadora o de la encargada). */
  ajenos: number
  /** El último intento falló; se está reintentando. */
  falla: boolean
}

const puedeMandar = (s: Sesion, p: Pendiente) => s.tipo === 'admin' || operadoraDe(p) === s.operadoraId

/** Lo que hay en la nube para ese cambio. */
const enDatos = (d: Datos, p: Pendiente): unknown => {
  if (p.clave === 'config') return { companias: d.companias, operadoras: d.operadoras } satisfies Config
  if (operadoraDe(p) !== null) return d.turnos.find((t) => `turnos/${t.id}` === p.clave)
  return d.resumenes[fechaDe(p)!]
}

/** Pone encima de lo leído de la nube lo que todavía no se ha mandado. */
function conPendientes(d: Datos, cola: Iterable<Pendiente>, s: Sesion, dias: string[] | null): Datos {
  let r = d
  for (const p of cola) {
    if (!puedeMandar(s, p)) continue
    const nube = enDatos(r, p)
    if (conflicto(p, nube)) continue // se avisa al intentar mandarlo
    const u = unir(p.base, p.doc, nube)
    if (p.clave === 'config') {
      r = { ...r, ...(u as Config) }
    } else if (operadoraDe(p) !== null) {
      const t = u as Turno
      if (nube) r = { ...r, turnos: r.turnos.map((x) => (x.id === t.id ? t : x)) }
      else if (!dias || dias.includes(t.fecha) || t.estado === 'abierto') r = { ...r, turnos: [...r.turnos, t] }
    } else if (nube || !dias || dias.includes(fechaDe(p)!)) {
      r = { ...r, resumenes: { ...r.resumenes, [fechaDe(p)!]: u as ResumenDia } }
    }
  }
  return r
}

export function useNube() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [cargando, setCargando] = useState(() => !!localStorage.getItem(CLAVE_TOKEN))
  const [aviso, setAviso] = useState('')
  const ref = useRef<Datos | null>(null)
  /** Cambios sin confirmar por la nube; también están en el disco de esta PC. */
  const [colaInicial] = useState(leerCola)
  const cola = useRef(colaInicial)
  const [estadoCola, setEstadoCola] = useState<EstadoCola>({ total: colaInicial.size, ajenos: 0, falla: false })
  /** Lo que la nube no aceptó, para que se vea hasta que alguien lo lea. */
  const [rechazos, setRechazos] = useState<string[]>([])
  /** Envío en marcha; solo uno a la vez, para que los cambios lleguen en orden. */
  const enviando = useRef<Promise<void> | null>(null)
  const comprobando = useRef(false)
  const fallos = useRef(0)
  const reloj = useRef(0)
  const sesionRef = useRef<Sesion | null>(null)
  /** Cuenta los guardados: una lectura que empezó antes de uno puede traer datos viejos. */
  const guardados = useRef(0)
  /** Se descartó una lectura por un guardado que terminó a la vez: hay que leer otra vez al terminar. */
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
    sesionRef.current = null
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
      if (g !== guardados.current) {
        // Algo se guardó mientras se leía: esto puede ser viejo. Se lee otra vez al terminar.
        releer.current = true
        if (!enviando.current && !comprobando.current) void recargarRef.current()
        return
      }
      releer.current = false
      setDias(pedidos)
      const s = aSesion(r.sesion)
      ref.current = conPendientes(r.datos, cola.current.values(), s, pedidos)
      sesionRef.current = s
      setDatos(ref.current)
      setSesion(s)
      esDev.current = r.sesion.rol === 'dev'
      setAviso('')
      void enviarColaRef.current()
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 401) {
        // Si venció la sesión de encargada, se vuelve a la de la operadora.
        const tokenOp = localStorage.getItem(CLAVE_TOKEN_OP)
        if (tokenOp && localStorage.getItem(CLAVE_TOKEN) !== tokenOp) {
          localStorage.setItem(CLAVE_TOKEN, tokenOp)
          localStorage.removeItem(CLAVE_TOKEN_OP)
          localStorage.removeItem(CLAVE_OP_ID)
          setOperadoraBase(null)
          sesionRef.current = null
          void recargarRef.current()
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

  /** Espera a que termine el envío en marcha. Si falla no espera los reintentos: lo pendiente queda en el disco. */
  const esperarGuardado = useCallback(async () => {
    while (enviando.current) await enviando.current
  }, [])

  /** Trae TODOS los días (historial, respaldo, borrar una compañía). Solo cuando hace falta: lee la base completa. */
  const leerTodo = useCallback(async (): Promise<Datos> => {
    await esperarGuardado()
    const r = await api<{ datos: Datos; sesion: SesionApi }>('estado')
    return conPendientes(r.datos, cola.current.values(), aSesion(r.sesion), null)
  }, [esperarGuardado])

  /** Trae un mes o un año para el resumen. Solo al pedirlo: no se refresca ni queda en `datos`. */
  const leerPeriodo = useCallback(
    async (desde: string, hasta: string): Promise<Datos> => {
      await esperarGuardado()
      const r = await api<Pick<Datos, 'companias' | 'turnos'> & { resumenes: ResumenDia[] }>(`periodo?desde=${desde}&hasta=${hasta}`)
      const nube: Datos = {
        version: 1,
        companias: r.companias,
        operadoras: [],
        turnos: r.turnos,
        resumenes: Object.fromEntries(r.resumenes.map((x) => [x.fecha, x])),
        pinAdmin: '',
      }
      const s = sesionRef.current
      if (!s) return nube
      // Lo escrito en esta PC que todavía no llega a la nube también cuenta, si es de esas fechas.
      const suyos = [...cola.current.values()].filter((p) => {
        const f = fechaDe(p)
        return f !== null && f >= desde && f <= hasta
      })
      return conPendientes(nube, suyos, s, null)
    },
    [esperarGuardado],
  )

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

  const contarCola = useCallback(() => {
    const s = sesionRef.current
    const todos = [...cola.current.values()]
    const n: EstadoCola = {
      total: todos.length,
      ajenos: s ? todos.filter((p) => !puedeMandar(s, p)).length : 0,
      falla: todos.length > 0 && fallos.current > 0,
    }
    setEstadoCola((v) => (igual(v, n) ? v : n))
  }, [])

  /** Manda lo pendiente, de uno en uno. Lo que falla se queda en la cola y se reintenta. */
  const enviarCola = useCallback((): Promise<void> => {
    if (enviando.current) return enviando.current
    window.clearTimeout(reloj.current)

    const quitar = (p: Pendiente) => {
      cola.current.delete(p.clave)
      borrarPendiente(p.clave)
    }
    const rechazar = (p: Pendiente, motivo: string) => {
      const ultimo = cola.current.get(p.clave) ?? p
      quitar(ultimo)
      const op = ref.current?.operadoras.find((o) => o.id === operadoraDe(ultimo))?.nombre
      const que = p.clave === 'config' ? 'la configuración' : op ? `el turno de ${op} del ${fechaDe(p)}` : `el día ${fechaDe(p)}`
      const lista = cambios(ultimo, ref.current?.companias ?? [])
      setRechazos((r) => [...r, `No se guardó ${que}: ${motivo}.${lista.length ? ` Lo escrito fue: ${lista.join('; ')}.` : ''}`])
      releer.current = true
    }

    const trabajar = async () => {
      for (;;) {
        const s = sesionRef.current
        const token = localStorage.getItem(CLAVE_TOKEN)
        const p = s && [...cola.current.values()].find((x) => puedeMandar(s, x))
        if (!p) break
        if (yaEnviadoPorOtra(p)) {
          quitar(p)
          releer.current = true
          continue
        }
        try {
          let doc = p.doc
          let llego = false
          if (p.reintento) {
            const r = await api<{ datos: Datos }>(`estado?dias=${fechaDe(p) ?? hoy()}`)
            if (!sesionRef.current || localStorage.getItem(CLAVE_TOKEN) !== token) break
            const nube = enDatos(r.datos, p)
            const motivo = conflicto(p, nube)
            if (motivo) {
              rechazar(p, motivo)
              continue
            }
            doc = unir(p.base, p.doc, nube)
            llego = igual(doc, nube) // el intento anterior sí llegó y se perdió la respuesta
            releer.current = true
          }
          if (!llego) await api(p.clave, 'PUT', doc)
          fallos.current = 0
          guardados.current++
          const ahora = cola.current.get(p.clave)
          if (ahora && ahora !== p) {
            // Se siguió escribiendo mientras se mandaba: falta mandar lo nuevo.
            const n = { ...ahora, base: p.doc, reintento: p.reintento }
            cola.current.set(p.clave, n)
            escribirPendiente(n)
          } else quitar(p)
        } catch (e) {
          const estado = e instanceof ErrorApi ? e.status : 0
          if ([400, 403, 404].includes(estado) && !(e as ErrorApi).equipoNo && sesionRef.current && localStorage.getItem(CLAVE_TOKEN) === token) {
            rechazar(p, (e as Error).message.replace(/\.$/, ''))
            continue
          }
          const ahora = cola.current.get(p.clave)
          if (ahora) {
            const n = { ...ahora, reintento: true }
            cola.current.set(p.clave, n)
            escribirPendiente(n)
          }
          if (estado === 401) releer.current = true // al leer se resuelve la sesión vencida
          else {
            const espera = REINTENTOS_MS[Math.min(fallos.current++, REINTENTOS_MS.length - 1)]
            reloj.current = window.setTimeout(() => void enviarColaRef.current(), espera)
          }
          break
        }
        contarCola()
      }
    }
    const t = trabajar().finally(() => {
      enviando.current = null
      contarCola()
      if (releer.current) {
        releer.current = false
        void recargarRef.current()
      }
    })
    enviando.current = t
    return t
  }, [contarCola])
  const enviarColaRef = useRef(enviarCola)

  // Al volver el internet se intenta enseguida.
  useEffect(() => {
    const alVolver = () => {
      if (sesionRef.current) void enviarColaRef.current()
    }
    window.addEventListener('online', alVolver)
    return () => {
      window.removeEventListener('online', alVolver)
      window.clearTimeout(reloj.current)
    }
  }, [])

  const actualizar = useCallback(
    (fn: (d: Datos) => Datos) => {
      const previo = ref.current
      if (!previo) return
      const nuevo = fn(previo)
      ref.current = nuevo
      setDatos(nuevo)

      const cambio = (clave: string, base: unknown, doc: unknown) => {
        const antes = cola.current.get(clave)
        const p: Pendiente = { clave, base: antes ? antes.base : (base ?? null), doc, reintento: antes?.reintento ?? false }
        cola.current.set(clave, p)
        escribirPendiente(p)
      }
      for (const t of nuevo.turnos) {
        const antes = previo.turnos.find((p) => p.id === t.id)
        if (antes !== t) cambio(`turnos/${t.id}`, antes, t)
      }
      for (const [fecha, r] of Object.entries(nuevo.resumenes)) {
        if (previo.resumenes[fecha] !== r) cambio(`resumenes/${fecha}`, previo.resumenes[fecha], r)
      }
      if (previo.companias !== nuevo.companias || previo.operadoras !== nuevo.operadoras) {
        cambio(
          'config',
          { companias: previo.companias, operadoras: previo.operadoras } satisfies Config,
          { companias: nuevo.companias, operadoras: nuevo.operadoras } satisfies Config,
        )
      }
      if (cola.current.size) void enviarCola()
    },
    [enviarCola],
  )

  /**
   * Guarda el resumen de un día y lo vuelve a leer de la nube para comprobar que quedó completo.
   * Da error si algo no quedó guardado.
   */
  const guardarComprobado = useCallback(
    async (r: ResumenDia) => {
      await esperarGuardado()
      const s = sesionRef.current
      if ([...cola.current.values()].some((p) => s && puedeMandar(s, p))) throw new Error('Hay cambios que todavía no llegan a la nube.')
      comprobando.current = true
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
        guardados.current++
        comprobando.current = false
      }
      if (releer.current) void recargar()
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
    await esperarGuardado()
    if (
      fallos.current > 0 &&
      cola.current.size &&
      !window.confirm(
        'Hay cambios que todavía no llegan a la nube. Quedan guardados en esta PC y se envían cuando vuelva a entrar aquí la misma persona o la encargada.\n\n¿Salir de todos modos?',
      )
    )
      return
    sesionRef.current = null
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
  }, [salirLocal, esperarGuardado])

  /** Desde la sesión de una operadora: entra con el PIN de encargada sin perder la sesión de la operadora. */
  const desbloquear = useCallback(
    async (pin: string) => {
      if (sesion?.tipo !== 'operadora') return
      const tokenOp = localStorage.getItem(CLAVE_TOKEN)
      const r = await api<{ token: string }>('login', 'POST', { quien: 'admin', pin })
      sesionRef.current = null // hasta leer con la sesión nueva no se manda nada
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
    await esperarGuardado()
    sesionRef.current = null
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
  }, [recargar, esperarGuardado])

  return {
    datos,
    dias,
    sesion,
    operadoraBase,
    cargando,
    aviso,
    estadoCola,
    rechazos,
    olvidarRechazos: () => setRechazos([]),
    actualizar,
    recargar,
    verDia,
    leerTodo,
    leerPeriodo,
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

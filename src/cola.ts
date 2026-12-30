import { cashLinea, LINEA_VACIA } from './calc'
import { r2, usd } from './money'
import type { Compania, LineaTurno, Operadora, ResumenDia, Turno } from './types'

/**
 * Cambios que todavía no llegan a la nube. Se guardan en esta PC (localStorage) hasta que la nube confirma,
 * así un corte de internet o cerrar la ventana no borra lo escrito.
 */

export interface Config {
  companias: Compania[]
  operadoras: Operadora[]
}

export interface Pendiente {
  /** Ruta donde se guarda: turnos/ID, resumenes/FECHA o config. */
  clave: string
  /** Cómo estaba antes del cambio (null = no existía). Sirve para saber qué se cambió aquí. */
  base: unknown
  /** Cómo quedó en esta pantalla. */
  doc: unknown
  /** Ya falló una vez: antes de mandarlo se lee la nube, porque otro equipo pudo cambiar lo mismo. */
  reintento: boolean
}

type Objeto = Record<string, unknown>
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)
const conId = (v: unknown): v is { id: string }[] => Array.isArray(v) && v.every((x) => esObjeto(x) && typeof x.id === 'string')

/**
 * La operadora escribe cash y débito, pero se guarda total y débito. Para comparar o unir una línea se usa
 * lo que se escribió; si no, el cash de un equipo y el débito de otro darían un total equivocado.
 */
const esLinea = (v: unknown): v is LineaTurno => esObjeto(v) && 'recibos' in v && 'debitos' in v
const aEscrito = (l: LineaTurno): Objeto => {
  const { recibos: _, ...resto } = l
  return { ...resto, cobroCash: cashLinea(l) }
}
const deEscrito = ({ cobroCash, ...resto }: Objeto): Objeto => ({
  ...resto,
  recibos: r2(Number(cobroCash || 0) + Number(resto.debitos || 0)),
})

/** Compara sin importar el orden de los campos. Un campo sin valor es igual a no tenerlo. */
export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => igual(x, b[i]))
  if (esObjeto(a) && esObjeto(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => igual(a[k], b[k]))
  return false
}

/**
 * Une lo cambiado aquí con lo que hay en la nube: solo se imponen los campos que se tocaron en esta pantalla;
 * lo demás queda como está en la nube. Si los dos cambiaron el mismo campo, vale el de aquí.
 */
export function unir(base: unknown, mio: unknown, nube: unknown): unknown {
  if (igual(mio, base)) return nube
  if (igual(nube, base)) return mio
  if (esLinea(mio) && esLinea(nube))
    return deEscrito(unir(aEscrito(esLinea(base) ? base : LINEA_VACIA), aEscrito(mio), aEscrito(nube)) as Objeto)
  if (esObjeto(mio) && esObjeto(nube)) {
    const b = esObjeto(base) ? base : {}
    const r: Objeto = {}
    for (const k of new Set([...Object.keys(nube), ...Object.keys(mio)])) {
      const v = unir(b[k], mio[k], nube[k])
      if (v !== undefined) r[k] = v
    }
    return r
  }
  // Listas de cosas con id (bolsas, compañías, operadoras): se unen una por una.
  if (conId(mio) && conId(nube) && (base === undefined || base === null || conId(base))) {
    const porId = (l: { id: string }[]): Objeto => Object.fromEntries(l.map((x) => [x.id, x]))
    const r = unir(porId(base ?? []), porId(mio), porId(nube)) as Objeto
    return [...new Set([...mio, ...nube].map((x) => x.id))].map((id) => r[id]).filter((x) => x !== undefined)
  }
  return mio
}

/** Motivo por el que ya no se puede guardar lo de aquí, o ''. */
export function conflicto(p: Pendiente, nube: unknown): string {
  if (!esObjeto(nube) || igual(unir(p.base, p.doc, nube), nube)) return ''
  const antes = esObjeto(p.base) ? p.base : {}
  if (p.clave.startsWith('turnos/') && nube.estado === 'cerrado' && antes.estado !== 'cerrado') return 'el turno se cerró en otro equipo'
  if (p.clave.startsWith('resumenes/') && nube.cerrado && !antes.cerrado) return 'el día se cerró en otro equipo'
  return ''
}

const ETIQUETAS: Record<string, string> = {
  cobroCash: 'Cash',
  debitos: 'Débito',
  entregas: 'Entregas',
  cancelados: 'Cancelados cash',
  canceladosDebito: 'Cancelados débito',
  fondoInicial: 'Fondo inicial',
  debitoTienda: 'Débito de tienda',
  efectivoContado: 'Efectivo contado',
  notas: 'Notas',
  estado: 'Estado',
  out: 'OUT',
  deposito: 'Depósito',
  depositoNota: 'Nota del depósito',
  depositoNumero: '# de recibo',
  observaciones: 'Observación',
  cash: 'Cash de la bolsa',
}

/** Lista legible de lo que se cambió aquí, para poder escribirlo otra vez si no se guardó. */
export function cambios(p: Pendiente, companias: Compania[]): string[] {
  const nombre = (k: string) => ETIQUETAS[k] ?? companias.find((c) => c.id === k)?.nombre
  const r: string[] = []
  const recorrer = (a: unknown, b: unknown, ruta: string[]) => {
    if (igual(a, b)) return
    if (conId(b)) {
      const previos = conId(a) ? a : []
      for (const x of b) {
        const co = companias.find((c) => c.id === (x as unknown as Objeto).companiaId)?.nombre
        recorrer(previos.find((y) => y.id === x.id), x, [...ruta, ...(co ? [co] : [])])
      }
    } else if (esLinea(b)) {
      recorrer(esLinea(a) ? aEscrito(a) : undefined, aEscrito(b), ruta)
    } else if (esObjeto(b)) {
      for (const k of Object.keys(b)) {
        const n = nombre(k)
        if (n || k === 'lineas' || k === 'bolsas') recorrer(esObjeto(a) ? a[k] : undefined, b[k], n ? [...ruta, n] : ruta)
      }
    } else if (b !== undefined && b !== '' && !(b === 0 && a === undefined)) {
      r.push(`${ruta.join(' · ')}: ${typeof b === 'number' ? usd(b) : String(b)}`)
    }
  }
  recorrer(p.base, p.doc, [])
  return r
}

/** De quién es el turno pendiente; null si es algo que solo guarda la encargada. */
export const operadoraDe = (p: Pendiente) => (p.clave.startsWith('turnos/') ? (p.doc as Turno).operadoraId : null)
export const fechaDe = (p: Pendiente): string | null => (p.clave === 'config' ? null : (p.doc as Turno | ResumenDia).fecha)

const PREFIJO = 'cuadre-envios-bodegon-7:pendiente:'

export function leerCola(): Map<string, Pendiente> {
  const cola = new Map<string, Pendiente>()
  for (const k of Object.keys(localStorage)) {
    if (!k.startsWith(PREFIJO)) continue
    try {
      const p = JSON.parse(localStorage.getItem(k)!) as Pendiente
      if (p.clave && p.doc) cola.set(p.clave, { ...p, reintento: true })
    } catch {
      localStorage.removeItem(k)
    }
  }
  return cola
}

/** Lo que esta ventana dejó escrito en el disco, para no borrar lo de otra ventana. */
const enDisco = new Map<string, string>()

export function escribirPendiente(p: Pendiente) {
  const texto = JSON.stringify(p)
  try {
    localStorage.setItem(PREFIJO + p.clave, texto)
    enDisco.set(p.clave, texto)
  } catch {
    enDisco.delete(p.clave) // disco lleno: sigue en memoria mientras la ventana esté abierta
  }
}

export function borrarPendiente(clave: string) {
  const mio = enDisco.get(clave)
  if (mio === undefined || localStorage.getItem(PREFIJO + clave) === mio) localStorage.removeItem(PREFIJO + clave)
  enDisco.delete(clave)
}

/** Otra ventana de esta PC ya lo mandó. */
export const yaEnviadoPorOtra = (p: Pendiente) => enDisco.has(p.clave) && localStorage.getItem(PREFIJO + p.clave) === null

import type { Compania, LineaTurno, ResumenDia, Turno } from './types'
import { r2 } from './money'

export const LINEA_VACIA: LineaTurno = { recibos: 0, debitos: 0, cancelados: 0, entregas: 0 }

export const linea = (t: Turno, companiaId: string): LineaTurno =>
  t.lineas[companiaId] ?? LINEA_VACIA

export interface CuadreTurno {
  totalRecibos: number
  totalDebitos: number
  totalCancelados: number
  /** Pagos en cash a clientes. */
  totalEntregas: number
  /** Cash cobrado según lo entrado = recibos − débitos. */
  cashCobrado: number
  /** Cash que debe haber = total − débitos − entregas (el total del portal ya viene sin cancelados). */
  cashEsperado: number
  /** Cash contado = efectivo contado (la operadora cuenta sin el fondo; el fondo es solo dato). */
  cash: number
  /** entregado = cash + débitos + entregas. */
  entregado: number
  /** entregado − recibos. Positivo = sobrante, negativo = faltante. */
  diferencia: number
}

export function cuadreTurno(t: Turno): CuadreTurno {
  let totalRecibos = 0
  let totalDebitos = 0
  let totalCancelados = 0
  let totalEntregas = 0
  for (const l of Object.values(t.lineas)) {
    totalRecibos += l.recibos || 0
    totalDebitos += l.debitos || 0
    totalCancelados += l.cancelados || 0
    totalEntregas += l.entregas || 0
  }
  const cash = r2(t.efectivoContado || 0)
  // Los cancelados ya vienen restados en el Total del portal: solo se muestran, no entran al cuadre.
  const entregado = r2(cash + totalDebitos + totalEntregas)
  return {
    totalRecibos: r2(totalRecibos),
    totalDebitos: r2(totalDebitos),
    totalCancelados: r2(totalCancelados),
    totalEntregas: r2(totalEntregas),
    cashCobrado: r2(totalRecibos - totalDebitos),
    cashEsperado: r2(totalRecibos - totalDebitos - totalEntregas),
    cash,
    entregado,
    diferencia: r2(entregado - totalRecibos),
  }
}

export type EstadoCuadre = 'cuadrado' | 'sobrante' | 'faltante'

export function estadoCuadre(diferencia: number): EstadoCuadre {
  if (Math.abs(diferencia) < 0.005) return 'cuadrado'
  return diferencia > 0 ? 'sobrante' : 'faltante'
}

export const ETIQUETA_ESTADO: Record<EstadoCuadre, string> = {
  cuadrado: 'Cuadrado',
  sobrante: 'Sobrante',
  faltante: 'Faltante',
}

export interface FilaDia {
  compania: Compania
  in: number
  out: number
  profit: number
}

/** Vista "DIA": IN = recibos del día, OUT lo escribe la encargada, PROFIT = IN − OUT. */
export function filasDia(
  companias: Compania[],
  turnosDelDia: Turno[],
  resumen: ResumenDia | undefined,
): FilaDia[] {
  return companias.map((compania) => {
    let entrada = 0
    for (const t of turnosDelDia) entrada += linea(t, compania.id).recibos || 0
    const out = resumen?.out[compania.id] ?? 0
    return { compania, in: r2(entrada), out: r2(out), profit: r2(entrada - out) }
  })
}

export function totalesDia(filas: FilaDia[]) {
  const suma = (k: 'in' | 'out' | 'profit') => r2(filas.reduce((a, f) => a + f[k], 0))
  return { in: suma('in'), out: suma('out'), profit: suma('profit') }
}

/** Compañías a mostrar: las activas y las desactivadas que tienen montos en estos turnos. */
export function companiasVisibles(companias: Compania[], turnos: Turno[], resumen?: ResumenDia): Compania[] {
  return companias.filter(
    (c) =>
      c.activa ||
      turnos.some((t) => {
        const l = t.lineas[c.id]
        return !!l && !!(l.recibos || l.debitos || l.cancelados || l.entregas)
      }) ||
      !!resumen?.out[c.id],
  )
}

/** Límites para avisar de montos dudosos al cerrar un turno. */
export const LIMITES = {
  /** Sobrante o faltante a partir del cual se pide confirmar. */
  diferencia: 10,
}

export interface Revision {
  /** No dejan cerrar el turno. */
  errores: string[]
  /** Dejan cerrar, pero hay que confirmar. */
  avisos: string[]
}

/** Revisa el turno antes de cerrarlo: campos vacíos o imposibles (errores) y montos dudosos (avisos). */
export function revisarCierre(t: Turno, companias: Compania[]): Revision {
  const errores: string[] = []
  const avisos: string[] = []
  const nombre = (id: string) => companias.find((c) => c.id === id)?.nombre ?? id
  const c = cuadreTurno(t)

  if (c.totalRecibos === 0 && c.totalDebitos === 0 && c.totalCancelados === 0 && c.totalEntregas === 0)
    errores.push('No hay ningún total entrado en el turno.')
  if (!(t.efectivoContado > 0) && c.cashEsperado > 0.005)
    errores.push('Falta el efectivo contado al cierre.')
  for (const [id, l] of Object.entries(t.lineas)) {
    if ((l.debitos || 0) > (l.recibos || 0) + 0.005)
      errores.push(`En ${nombre(id)} el débito (${(l.debitos || 0).toFixed(2)}) es mayor que el total (${(l.recibos || 0).toFixed(2)}).`)
  }
  if (c.totalEntregas > r2((t.fondoInicial || 0) + c.cashCobrado) + 0.005)
    avisos.push('Las entregas son mayores que el fondo más el cash cobrado. ¿Están bien escritas?')
  if (errores.length === 0 && Math.abs(c.diferencia) >= LIMITES.diferencia)
    avisos.push(
      `${ETIQUETA_ESTADO[estadoCuadre(c.diferencia)]} de ${Math.abs(c.diferencia).toFixed(2)}. Revise los totales y el efectivo contado.`,
    )
  return { errores, avisos }
}

import type { Compania, LineaTurno, Operacion, ResumenDia, Turno, TipoOperacion } from './types'
import { r2 } from './money'

export const LINEA_VACIA: LineaTurno = { recibos: 0, envios: 0, debitos: 0, cancelados: 0, pagos: 0 }

export const ETIQUETA_TIPO: Record<TipoOperacion, string> = {
  cash: 'Cash',
  debito: 'Débito / tarjeta',
  pago: 'Pago en cash',
}

/** Lo que cobra la oficina en una operación: monto + fee. Un pago en cash es solo el monto que sale. */
export const totalOperacion = (o: Operacion) => r2((o.monto || 0) + (o.tipo === 'pago' ? 0 : o.fee || 0))

/**
 * Línea de una compañía calculada de sus operaciones.
 * Recibos = cash + débitos (monto + fee). Débitos = las de tarjeta. Pagos = pagos en cash.
 * Los cancelados se siguen escribiendo a mano y se conservan.
 */
export function lineaDeOperaciones(ops: Operacion[], companiaId: string, cancelados: number): LineaTurno {
  let recibos = 0
  let debitos = 0
  let pagos = 0
  let envios = 0
  for (const o of ops) {
    if (o.companiaId !== companiaId) continue
    const v = totalOperacion(o)
    if (o.tipo === 'pago') pagos += v
    else {
      recibos += v
      envios += 1
      if (o.tipo === 'debito') debitos += v
    }
  }
  return { recibos: r2(recibos), envios, debitos: r2(debitos), cancelados, pagos: r2(pagos) }
}

/** Devuelve el turno con sus operaciones cambiadas y la línea de esa compañía recalculada. */
export function conOperaciones(t: Turno, companiaId: string, operaciones: Operacion[]): Turno {
  const cancelados = t.lineas[companiaId]?.cancelados ?? 0
  return {
    ...t,
    operaciones,
    lineas: { ...t.lineas, [companiaId]: lineaDeOperaciones(operaciones, companiaId, cancelados) },
  }
}

export const linea = (t: Turno, companiaId: string): LineaTurno =>
  t.lineas[companiaId] ?? LINEA_VACIA

export interface CuadreTurno {
  totalRecibos: number
  totalDebitos: number
  totalCancelados: number
  totalPagos: number
  totalEnvios: number
  cash: number
  entregado: number
  /** entregado = cash + débitos + cancelados + pagos en cash. entregado − recibos. Positivo = sobrante, negativo = faltante. */
  diferencia: number
}

export function cuadreTurno(t: Turno): CuadreTurno {
  let totalRecibos = 0
  let totalDebitos = 0
  let totalCancelados = 0
  let totalEnvios = 0
  let totalPagos = 0
  for (const l of Object.values(t.lineas)) {
    totalRecibos += l.recibos || 0
    totalDebitos += l.debitos || 0
    totalCancelados += l.cancelados || 0
    totalEnvios += l.envios || 0
    totalPagos += l.pagos || 0
  }
  const cash = r2((t.efectivoContado || 0) - (t.fondoInicial || 0))
  const entregado = r2(cash + totalDebitos + totalCancelados + totalPagos)
  return {
    totalRecibos: r2(totalRecibos),
    totalDebitos: r2(totalDebitos),
    totalCancelados: r2(totalCancelados),
    totalPagos: r2(totalPagos),
    totalEnvios,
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
  envios: number
}

/** Vista "DIA": IN = recibos del día, OUT lo escribe la encargada, PROFIT = IN − OUT. */
export function filasDia(
  companias: Compania[],
  turnosDelDia: Turno[],
  resumen: ResumenDia | undefined,
): FilaDia[] {
  return companias.map((compania) => {
    let entrada = 0
    let envios = 0
    for (const t of turnosDelDia) {
      const l = linea(t, compania.id)
      entrada += l.recibos || 0
      envios += l.envios || 0
    }
    const out = resumen?.out[compania.id] ?? 0
    return { compania, in: r2(entrada), out: r2(out), profit: r2(entrada - out), envios }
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
        return !!l && !!(l.recibos || l.envios || l.debitos || l.cancelados || l.pagos)
      }) ||
      !!resumen?.out[c.id],
  )
}

/** Límites para avisar de montos dudosos al cerrar un turno. */
export const LIMITES = {
  /** Sobrante o faltante a partir del cual se pide confirmar. */
  diferencia: 10,
  /** Monto de una sola operación que parece demasiado alto. */
  montoAlto: 3000,
  /** Fee mayor que este % del monto. */
  feePorciento: 20,
}

export interface Revision {
  /** No dejan cerrar el turno. */
  errores: string[]
  /** Dejan cerrar, pero hay que confirmar. */
  avisos: string[]
}

/** Revisa el turno antes de cerrarlo: campos vacíos (errores) y montos dudosos (avisos). */
export function revisarCierre(t: Turno, companias: Compania[]): Revision {
  const errores: string[] = []
  const avisos: string[] = []
  const nombre = (id: string) => companias.find((c) => c.id === id)?.nombre ?? id
  const ops = t.operaciones ?? []
  const c = cuadreTurno(t)
  const cashCobrado = r2(c.totalRecibos - c.totalDebitos)

  if (ops.length === 0 && c.totalRecibos === 0 && c.totalPagos === 0)
    errores.push('No hay ninguna operación entrada en el turno.')
  if (!(t.efectivoContado > 0) && (t.fondoInicial > 0 || cashCobrado > 0))
    errores.push('Falta el efectivo contado al cierre.')
  for (const o of ops) {
    const donde = `${nombre(o.companiaId)}${o.confirmacion ? ` #${o.confirmacion}` : ''}`
    if (!o.confirmacion?.trim()) errores.push(`Una operación de ${nombre(o.companiaId)} no tiene número de confirmación.`)
    if (!(o.monto > 0)) errores.push(`La operación ${donde} no tiene monto.`)
    if (o.monto >= LIMITES.montoAlto) avisos.push(`Monto alto en ${donde}: ${o.monto.toFixed(2)}. ¿Está bien escrito?`)
    if (o.tipo !== 'pago' && o.monto > 0 && o.fee > (o.monto * LIMITES.feePorciento) / 100)
      avisos.push(`El fee de ${donde} (${o.fee.toFixed(2)}) es más del ${LIMITES.feePorciento}% del monto.`)
  }
  const confs = new Map<string, number>()
  for (const o of ops) {
    const k = `${o.companiaId}|${o.confirmacion.trim()}`
    confs.set(k, (confs.get(k) ?? 0) + 1)
  }
  for (const [k, n] of confs)
    if (n > 1 && k.split('|')[1]) avisos.push(`La confirmación ${k.split('|')[1]} está repetida en ${nombre(k.split('|')[0])}.`)
  if (c.totalPagos > r2((t.fondoInicial || 0) + cashCobrado))
    avisos.push('Los pagos en cash son mayores que el fondo más el cash cobrado.')
  if (errores.length === 0 && Math.abs(c.diferencia) >= LIMITES.diferencia)
    avisos.push(
      `${ETIQUETA_ESTADO[estadoCuadre(c.diferencia)]} de ${Math.abs(c.diferencia).toFixed(2)}. Revise las operaciones y el efectivo contado.`,
    )
  return { errores, avisos }
}

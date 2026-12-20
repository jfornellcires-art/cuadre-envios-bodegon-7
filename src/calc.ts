import type { Compania, LineaTurno, ResumenDia, Turno } from './types'
import { r2 } from './money'

export const LINEA_VACIA: LineaTurno = { recibos: 0, envios: 0, debitos: 0, cancelados: 0 }

export const linea = (t: Turno, companiaId: string): LineaTurno =>
  t.lineas[companiaId] ?? LINEA_VACIA

export interface CuadreTurno {
  totalRecibos: number
  totalDebitos: number
  totalCancelados: number
  totalEnvios: number
  cash: number
  entregado: number
  /** entregado − recibos. Positivo = sobrante, negativo = faltante. */
  diferencia: number
}

export function cuadreTurno(t: Turno): CuadreTurno {
  let totalRecibos = 0
  let totalDebitos = 0
  let totalCancelados = 0
  let totalEnvios = 0
  for (const l of Object.values(t.lineas)) {
    totalRecibos += l.recibos || 0
    totalDebitos += l.debitos || 0
    totalCancelados += l.cancelados || 0
    totalEnvios += l.envios || 0
  }
  const cash = r2((t.efectivoContado || 0) - (t.fondoInicial || 0))
  const entregado = r2(cash + totalDebitos + totalCancelados)
  return {
    totalRecibos: r2(totalRecibos),
    totalDebitos: r2(totalDebitos),
    totalCancelados: r2(totalCancelados),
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
        return !!l && !!(l.recibos || l.envios || l.debitos || l.cancelados)
      }) ||
      !!resumen?.out[c.id],
  )
}

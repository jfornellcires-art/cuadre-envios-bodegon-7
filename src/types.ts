export type TipoCompania = 'envio' | 'servicio'

export interface Compania {
  id: string
  nombre: string
  tipo: TipoCompania
  tieneDebitos: boolean
  tieneCancelados: boolean
  activa: boolean
}

export interface Operadora {
  id: string
  nombre: string
  pin: string
  activa: boolean
}

/**
 * Montos que la operadora escribe para una compañía en su turno (USD).
 * recibos = total cobrado (cash + débito, con fee). cash = recibos − debitos.
 * entregas = pagos en cash a clientes que cobran un envío (sale de la caja).
 */
export interface LineaTurno {
  recibos: number
  debitos: number
  cancelados: number
  entregas?: number
}

export interface Turno {
  id: string
  operadoraId: string
  /** Fecha del día de trabajo, formato YYYY-MM-DD. */
  fecha: string
  apertura: string
  cierre?: string
  fondoInicial: number
  efectivoContado: number
  estado: 'abierto' | 'cerrado'
  notas: string
  lineas: Record<string, LineaTurno>
}

export interface Bolsa {
  id: string
  companiaId: string
  cash: number
  numero: string
  contadoPor: string
  verificado: boolean
  notas: string
}

/** Datos que la encargada completa para el resumen del día. */
export interface ResumenDia {
  fecha: string
  out: Record<string, number>
  deposito: number
  bolsas: Bolsa[]
}

export interface Datos {
  version: 1
  companias: Compania[]
  operadoras: Operadora[]
  turnos: Turno[]
  resumenes: Record<string, ResumenDia>
  pinAdmin: string
}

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

/** Montos que la operadora escribe para una compañía en su turno (USD). */
export interface LineaTurno {
  recibos: number
  envios: number
  debitos: number
  cancelados: number
  /** Pagos en cash de envíos (dinero que sale de la caja). */
  pagos?: number
}

/** cash = el cliente paga en efectivo; debito = paga con tarjeta; pago = la oficina paga en cash un envío. */
export type TipoOperacion = 'cash' | 'debito' | 'pago'

/** Una operación del turno, escrita a mano por la operadora. */
export interface Operacion {
  id: string
  companiaId: string
  tipo: TipoOperacion
  monto: number
  fee: number
  confirmacion: string
  hora: string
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
  /** Operaciones una por una. Si una compañía tiene operaciones, su línea se calcula de ellas. */
  operaciones?: Operacion[]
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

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
 * La operadora escribe cash y débito; se guarda recibos = total cobrado (cash + débito, con fee) y debitos.
 * cash = recibos − debitos (ver conCobro en calc.ts).
 * entregas = pagos en cash a clientes que cobran un envío (sale de la caja).
 */
export interface LineaTurno {
  recibos: number
  debitos: number
  /** Cancelado en cash: se resta del cash que debe haber. */
  cancelados: number
  /** Cancelado por débito: vuelve a la tarjeta, no sale de la caja y no se resta. */
  canceladosDebito?: number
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
  /** Débito de tienda: un solo monto por turno, sin compañía. Se resta del cash que debe haber. */
  debitoTienda?: number
  estado: 'abierto' | 'cerrado'
  notas: string
  lineas: Record<string, LineaTurno>
}

export interface Bolsa {
  id: string
  companiaId: string
  /** Cash de la bolsa. Si cashManual no es true, la app usa OUT − débitos de la compañía ese día. */
  cash: number
  /** true = el cash se escribió a mano; false = se calcula (OUT − débitos). */
  cashManual?: boolean
  numero: string
  contadoPor: string
  verificado: boolean
  notas: string
  /** Hora en que se registró la bolsa (queda fija). Vacío = sin registrar. */
  registrada?: string
}

export interface CierreDia {
  /** Momento del cierre (ms). */
  en: number
  /** Total de recibos al cerrar, para avisar si después entró otro turno. */
  recibos: number
}

/** Datos que la encargada completa para el resumen del día. */
export interface ResumenDia {
  fecha: string
  out: Record<string, number>
  /** Observación a mano por compañía (tabla IN / OUT / PROFIT). */
  observaciones?: Record<string, string>
  /** Depósito del Bodegón escrito a mano (el que se registra). El Valor Real se calcula aparte. */
  deposito: number
  /** Nota a mano del depósito. */
  depositoNota?: string
  bolsas: Bolsa[]
  /** Efectivo que quedó al terminar las bolsas, contado a mano (opcional, para la comprobación). */
  quedaContado?: number
  /** # de recibo del depósito del Bodegón. */
  depositoNumero?: string
  /** Hora en que se registró el depósito (queda fijo). */
  depositoRegistrado?: string
  /** Día cerrado por la encargada: DIA queda fijo hasta reabrirlo. */
  cerrado?: CierreDia
}

export interface Datos {
  version: 1
  companias: Compania[]
  operadoras: Operadora[]
  turnos: Turno[]
  resumenes: Record<string, ResumenDia>
  pinAdmin: string
}

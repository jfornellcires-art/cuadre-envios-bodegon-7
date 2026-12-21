import type { Bolsa, Compania, LineaTurno, ResumenDia, Turno } from './types'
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
  /** Cash que debe haber = total − débitos − entregas − cancelados. */
  cashEsperado: number
  /** Cash contado = efectivo contado (la operadora cuenta sin el fondo; el fondo es solo dato). */
  cash: number
  /** entregado = cash + débitos + entregas + cancelados. */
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
  const entregado = r2(cash + totalDebitos + totalEntregas + totalCancelados)
  return {
    totalRecibos: r2(totalRecibos),
    totalDebitos: r2(totalDebitos),
    totalCancelados: r2(totalCancelados),
    totalEntregas: r2(totalEntregas),
    cashCobrado: r2(totalRecibos - totalDebitos),
    cashEsperado: r2(totalRecibos - totalDebitos - totalEntregas - totalCancelados),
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

/** Cash calculado de la bolsa de una compañía: OUT del día − débitos de todos los turnos del día. */
export function cashBolsaCalculado(companiaId: string, turnosDelDia: Turno[], resumen: ResumenDia | undefined): number {
  const out = resumen?.out[companiaId] ?? 0
  const debitos = turnosDelDia.reduce((a, t) => a + (linea(t, companiaId).debitos || 0), 0)
  return r2(out - debitos)
}

/** ¿El cash de la bolsa se escribió a mano? Las bolsas viejas (sin la marca) con monto cuentan como escritas a mano. */
export const bolsaManual = (b: Bolsa) => b.cashManual ?? b.cash !== 0

/** Cash que se muestra y se exporta para una bolsa. */
export function cashBolsa(b: Bolsa, turnosDelDia: Turno[], resumen: ResumenDia | undefined): number {
  return bolsaManual(b) ? b.cash : cashBolsaCalculado(b.companiaId, turnosDelDia, resumen)
}

/** id de la fila de bolsa que la app pone sola para una compañía (aún no guardada). */
export const idBolsaAuto = (companiaId: string) => `auto-${companiaId}`

/**
 * Filas de la tabla de bolsas: las guardadas y, para cada compañía con cash calculado (OUT − débitos ≠ 0)
 * que todavía no tiene bolsa, una fila puesta sola. Ordenadas como las compañías.
 */
export function bolsasDelDia(companias: Compania[], turnosDelDia: Turno[], resumen: ResumenDia | undefined): Bolsa[] {
  const guardadas = resumen?.bolsas ?? []
  const filas: Bolsa[] = []
  for (const c of companias) {
    const propias = guardadas.filter((b) => b.companiaId === c.id)
    if (propias.length) filas.push(...propias)
    else if (cashBolsaCalculado(c.id, turnosDelDia, resumen) !== 0)
      filas.push({ id: idBolsaAuto(c.id), companiaId: c.id, cash: 0, cashManual: false, numero: '', contadoPor: '', verificado: false, notas: '' })
  }
  filas.push(...guardadas.filter((b) => !filas.includes(b)))
  return filas
}

export interface ComprobacionBolsas {
  /** Hay turnos abiertos: la comprobación no es final. */
  incompleta: boolean
  /** Efectivo contado por las operadoras en todos los turnos cerrados del día. */
  efectivo: number
  totalBolsas: number
  /** efectivo − total bolsas. */
  queda: number
  /** PROFIT de DIA (envíos + otros) = IN − OUT. */
  ganancia: number
  entregas: number
  cancelados: number
  /** Lo que debería quedar = ganancia (IN − OUT), decisión del usuario 20-dic. */
  deberia: number
  /** queda − deberia. */
  diferencia: number
  /** Parte de la diferencia que viene de los sobrantes (+) / faltantes (−) de los turnos. */
  porTurnos: number
  /** Parte que viene de bolsas con cash distinto de OUT − débitos (cambiadas a mano). */
  porBolsas: number
  /** Lo que no explican los turnos ni las bolsas. */
  resto: number
  /** Efectivo que quedó contado a mano (si se escribió) y su diferencia contra "queda". */
  contado?: number
  diferenciaContado?: number
}

/**
 * Comprueba las bolsas contra la ganancia del día.
 * Efectivo del día = IN − débitos − entregas − cancelados ± sobrantes de turnos.
 * Bolsas = OUT − débitos. Lo que queda = IN − OUT − entregas − cancelados ± sobrantes.
 * Lo que debería quedar = ganancia (IN − OUT); las entregas y cancelados se explican como parte de la diferencia.
 */
export function comprobarBolsas(companias: Compania[], turnosDelDia: Turno[], resumen: ResumenDia | undefined): ComprobacionBolsas {
  const cerrados = turnosDelDia.filter((t) => t.estado === 'cerrado')
  const cs = cerrados.map(cuadreTurno)
  const suma = (f: (c: CuadreTurno) => number) => r2(cs.reduce((a, c) => a + f(c), 0))
  const efectivo = suma((c) => c.cash)
  const entregas = suma((c) => c.totalEntregas)
  const cancelados = suma((c) => c.totalCancelados)
  const porTurnos = suma((c) => c.diferencia)
  const bolsas = bolsasDelDia(companias, cerrados, resumen)
  const totalBolsas = r2(bolsas.reduce((a, b) => a + cashBolsa(b, cerrados, resumen), 0))
  const ganancia = totalesDia(filasDia(companias, cerrados, resumen)).profit
  const queda = r2(efectivo - totalBolsas)
  const deberia = ganancia
  const diferencia = r2(queda - deberia)
  const calculadas = r2(companias.reduce((a, c) => a + cashBolsaCalculado(c.id, cerrados, resumen), 0))
  const porBolsas = r2(calculadas - totalBolsas)
  const resto = r2(diferencia - porTurnos - porBolsas + entregas + cancelados)
  const contado = resumen?.quedaContado
  return {
    incompleta: cerrados.length < turnosDelDia.length,
    efectivo,
    totalBolsas,
    queda,
    ganancia,
    entregas,
    cancelados,
    deberia,
    diferencia,
    porTurnos,
    porBolsas,
    resto,
    ...(contado ? { contado, diferenciaContado: r2(contado - queda) } : {}),
  }
}

/** Frases cortas que explican de dónde sale la diferencia. */
export function explicarDiferencia(c: ComprobacionBolsas, usd: (n: number) => string): string[] {
  if (Math.abs(c.diferencia) < 0.005) return []
  const fr: string[] = []
  if (c.entregas || c.cancelados) {
    const partes = [c.entregas ? `entregas ${usd(c.entregas)}` : '', c.cancelados ? `cancelados ${usd(c.cancelados)}` : ''].filter(Boolean)
    fr.push(`Salieron de la caja ${partes.join(' y ')} (${usd(r2(c.entregas + c.cancelados))}).`)
  }
  if (Math.abs(c.porTurnos) >= 0.005)
    fr.push(`Los turnos cerraron con ${c.porTurnos > 0 ? 'sobrante' : 'faltante'} de ${usd(Math.abs(c.porTurnos))}.`)
  if (Math.abs(c.porBolsas) >= 0.005)
    fr.push(
      `Las bolsas llevan ${usd(Math.abs(c.porBolsas))} ${c.porBolsas > 0 ? 'menos' : 'más'} de lo calculado (OUT − débitos); revise el cash escrito a mano.`,
    )
  if (Math.abs(c.resto) >= 0.005) fr.push(`Hay ${usd(Math.abs(c.resto))} que no se explican; revise el OUT y los débitos.`)
  return fr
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

export interface ColumnaCuadre {
  /** id del turno. */
  id: string
  /** "Yanet", o "Yanet T1" si la operadora hizo más de un turno ese día. */
  nombre: string
  /** Horario del turno, p. ej. "08:00 – 16:00". */
  horario: string
  turno: Turno
}

/**
 * Una columna por turno, ordenadas por operadora y por orden de apertura.
 * La hora se guarda como texto ("08:00 a. m."), así que el orden sale del id, que empieza con la marca de tiempo.
 */
export function columnasCuadre(operadoras: { id: string; nombre: string }[], turnos: Turno[]): ColumnaCuadre[] {
  const nombreDe = (id: string) => operadoras.find((o) => o.id === id)?.nombre ?? '¿?'
  const orden = turnos
    .slice()
    .sort((a, b) => nombreDe(a.operadoraId).localeCompare(nombreDe(b.operadoraId)) || a.id.slice(0, 8).localeCompare(b.id.slice(0, 8)))
  const vistos: Record<string, number> = {}
  return orden.map((t) => {
    const total = turnos.filter((x) => x.operadoraId === t.operadoraId).length
    vistos[t.operadoraId] = (vistos[t.operadoraId] ?? 0) + 1
    const nombre = total > 1 ? `${nombreDe(t.operadoraId)} T${vistos[t.operadoraId]}` : nombreDe(t.operadoraId)
    return { id: t.id, nombre, horario: `${t.apertura || '?'} – ${t.cierre || 'abierto'}`, turno: t }
  })
}

import type { Bolsa, Compania, LineaTurno, ResumenDia, Turno } from './types'
import { r2 } from './money'

export const LINEA_VACIA: LineaTurno = { recibos: 0, debitos: 0, cancelados: 0, entregas: 0 }

export const linea = (t: Turno, companiaId: string): LineaTurno =>
  t.lineas[companiaId] ?? LINEA_VACIA

/** Cash cobrado por una compañía: se guarda el total y el débito, y el cash es la resta. */
export const cashLinea = (l: LineaTurno) => r2((l.recibos || 0) - (l.debitos || 0))

/** Cash de una compañía ya rebajado = cash − cancelados en cash − entregas. Se ve en su cuadro del turno. */
export const cashNetoLinea = (l: LineaTurno) => r2(cashLinea(l) - (l.cancelados || 0) - (l.entregas || 0))

/** Débito de una compañía ya rebajado = débito − cancelados por débito (negativo si no se escribió el débito). */
export const debitoNetoLinea = (l: LineaTurno) => r2((l.debitos || 0) - (l.canceladosDebito || 0))

/**
 * Total de una compañía en un turno, ya rebajado =
 * (cash − cancelados en cash − entregas) + (débito − cancelados por débito).
 * Es la celda Total (cash + débito) del turno y el IN de DIA. El Cuadre diario usa lo cobrado sin restar (recibos).
 */
export const netoLinea = (l: LineaTurno) => r2(cashNetoLinea(l) + debitoNetoLinea(l))

/** Cambia el cash o el débito de una línea; el otro queda igual y el total se calcula (cash + débito). */
export function conCobro(l: LineaTurno, parte: 'cash' | 'debito', valor: number): LineaTurno {
  const cash = parte === 'cash' ? valor : cashLinea(l)
  const debitos = parte === 'debito' ? valor : l.debitos || 0
  return { ...l, debitos, recibos: r2(cash + debitos) }
}

/** Montos de una línea para los reportes; los cancelados van separados en cash y débito. */
export type CampoMonto = 'recibos' | 'debitos' | 'entregas' | 'canceladosCash' | 'canceladosDebito'

export function montoLinea(l: LineaTurno, campo: CampoMonto): number {
  return l[campo === 'canceladosCash' ? 'cancelados' : campo] || 0
}

/** Suma de un campo de una compañía en varios turnos. */
export const sumaLinea = (turnos: Turno[], companiaId: string, campo: CampoMonto) =>
  r2(turnos.reduce((a, t) => a + montoLinea(linea(t, companiaId), campo), 0))

export interface CuadreTurno {
  totalRecibos: number
  /** Débitos de las compañías (sin el débito de tienda). */
  totalDebitos: number
  /** Débito de tienda del turno (no es de ninguna compañía). */
  debitoTienda: number
  /** Todo lo cancelado (cash + débito). */
  totalCancelados: number
  /** Cancelado en cash: se resta del cash que debe haber. */
  canceladosCash: number
  /** Cancelado por débito: solo dato, no se resta. */
  canceladosDebito: number
  /** Pagos en cash a clientes. */
  totalEntregas: number
  /** Cash cobrado según lo entrado = recibos − débitos − débito de tienda. */
  cashCobrado: number
  /** Total de cash de la tabla del turno, ya rebajado = cash − cancelados en cash − entregas. */
  totalCashNeto: number
  /** Total de débito de la tabla del turno, ya rebajado = débito − cancelados por débito. */
  totalDebitoNeto: number
  /** Total de la tabla del turno, ya rebajado = totalCashNeto + totalDebitoNeto. */
  totalNeto: number
  /** Cash que debe haber = totalCashNeto − débito de tienda = total − débitos − débito de tienda − entregas − cancelados en cash. */
  cashEsperado: number
  /** Cash contado = efectivo contado (la operadora cuenta sin el fondo; el fondo es solo dato). */
  cash: number
  /** entregado = cash + débitos + débito de tienda + entregas + cancelados en cash. */
  entregado: number
  /** entregado − recibos. Positivo = sobrante, negativo = faltante. */
  diferencia: number
}

export function cuadreTurno(t: Turno): CuadreTurno {
  let totalRecibos = 0
  let totalDebitos = 0
  let canceladosCash = 0
  let canceladosDebito = 0
  let totalEntregas = 0
  for (const l of Object.values(t.lineas)) {
    totalRecibos += l.recibos || 0
    totalDebitos += l.debitos || 0
    canceladosCash += montoLinea(l, 'canceladosCash')
    canceladosDebito += montoLinea(l, 'canceladosDebito')
    totalEntregas += l.entregas || 0
  }
  const cash = r2(t.efectivoContado || 0)
  const debitoTienda = r2(t.debitoTienda || 0)
  const entregado = r2(cash + totalDebitos + debitoTienda + totalEntregas + canceladosCash)
  return {
    totalRecibos: r2(totalRecibos),
    totalDebitos: r2(totalDebitos),
    debitoTienda,
    totalCancelados: r2(canceladosCash + canceladosDebito),
    canceladosCash: r2(canceladosCash),
    canceladosDebito: r2(canceladosDebito),
    totalEntregas: r2(totalEntregas),
    cashCobrado: r2(totalRecibos - totalDebitos - debitoTienda),
    totalCashNeto: r2(totalRecibos - totalDebitos - totalEntregas - canceladosCash),
    totalDebitoNeto: r2(totalDebitos - canceladosDebito),
    totalNeto: r2(totalRecibos - totalEntregas - canceladosCash - canceladosDebito),
    cashEsperado: r2(totalRecibos - totalDebitos - debitoTienda - totalEntregas - canceladosCash),
    cash,
    entregado,
    diferencia: r2(entregado - totalRecibos),
  }
}

/** Suma del débito de tienda de los turnos del día. */
export const debitoTiendaDia = (turnosDelDia: Turno[]) => r2(turnosDelDia.reduce((a, t) => a + (t.debitoTienda || 0), 0))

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
  observacion: string
}

/** Vista "DIA": IN = Total (cash + débito) de la compañía en los turnos del día (ya rebajado, netoLinea), OUT lo escribe la encargada, PROFIT = IN − OUT. */
export function filasDia(
  companias: Compania[],
  turnosDelDia: Turno[],
  resumen: ResumenDia | undefined,
): FilaDia[] {
  return companias.map((compania) => {
    let entrada = 0
    for (const t of turnosDelDia) entrada += netoLinea(linea(t, compania.id))
    const out = resumen?.out[compania.id] ?? 0
    return { compania, in: r2(entrada), out: r2(out), profit: r2(entrada - out), observacion: resumen?.observaciones?.[compania.id] ?? '' }
  })
}

/** Débito que se resta en la bolsa: el que se ve en el turno (débito − cancelados por débito); si da negativo no se resta. */
export const debitoBolsaLinea = (l: LineaTurno) => Math.max(0, debitoNetoLinea(l))

/** Cash calculado de la bolsa de una compañía: OUT del día − débito de cada turno del día (debitoBolsaLinea). */
export function cashBolsaCalculado(companiaId: string, turnosDelDia: Turno[], resumen: ResumenDia | undefined): number {
  const out = resumen?.out[companiaId] ?? 0
  const debitos = turnosDelDia.reduce((a, t) => a + debitoBolsaLinea(linea(t, companiaId)), 0)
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
  /** Efectivo del día de los turnos cerrados = contado + débito de tienda − débito en negativo. */
  efectivo: number
  /** Débito de tienda incluido en efectivo. */
  debitoTienda: number
  totalBolsas: number
  /** efectivo − total bolsas. */
  queda: number
  /** PROFIT de DIA (envíos + otros) = IN − OUT. */
  ganancia: number
  /** Débito en negativo (cancelado por débito de más): baja el IN pero no la bolsa, por eso se resta en efectivo. */
  debitoNegativo: number
  /** Lo que debería quedar = Ganancia Bodegón (IN − OUT) tal cual. Regla definitiva del usuario (20-dic). */
  deberia: number
  /** queda − deberia. */
  diferencia: number
  /** Parte de la diferencia que viene de los sobrantes (+) / faltantes (−) de los turnos. */
  porTurnos: number
  /** Parte que viene de bolsas con cash distinto de OUT − débitos (cambiadas a mano). */
  porBolsas: number
  /** Lo que no explican los turnos ni las bolsas. */
  resto: number
}

/**
 * Comprueba las bolsas contra la ganancia del día.
 * El IN y el OUT ya traen descontados entregas y cancelados:
 * efectivo del día = contado + débito de tienda − débito en negativo = IN − débito de bolsa ± sobrantes.
 * Bolsas = OUT − débito de bolsa (débito − cancelados por débito; si da negativo, 0). Lo que queda = IN − OUT ± sobrantes = ganancia cuando todo está bien contado.
 */
export function comprobarBolsas(companias: Compania[], turnosDelDia: Turno[], resumen: ResumenDia | undefined): ComprobacionBolsas {
  const cerrados = turnosDelDia.filter((t) => t.estado === 'cerrado')
  const cs = cerrados.map(cuadreTurno)
  const suma = (f: (c: CuadreTurno) => number) => r2(cs.reduce((a, c) => a + f(c), 0))
  const debitoNegativo = r2(
    cerrados.reduce((a, t) => a + Object.values(t.lineas).reduce((b, l) => b + debitoBolsaLinea(l) - debitoNetoLinea(l), 0), 0),
  )
  const efectivo = r2(suma((c) => c.cash + c.debitoTienda) - debitoNegativo)
  const debitoTienda = suma((c) => c.debitoTienda)
  const porTurnos = suma((c) => c.diferencia)
  const bolsas = bolsasDelDia(companias, cerrados, resumen)
  const totalBolsas = r2(bolsas.reduce((a, b) => a + cashBolsa(b, cerrados, resumen), 0))
  const ganancia = totalesDia(filasDia(companias, cerrados, resumen)).profit
  const queda = r2(efectivo - totalBolsas)
  const deberia = ganancia
  const diferencia = r2(queda - deberia)
  const calculadas = r2(companias.reduce((a, c) => a + cashBolsaCalculado(c.id, cerrados, resumen), 0))
  const porBolsas = r2(calculadas - totalBolsas)
  const resto = r2(diferencia - porTurnos - porBolsas)
  return {
    incompleta: cerrados.length < turnosDelDia.length,
    efectivo,
    debitoTienda,
    totalBolsas,
    queda,
    ganancia,
    debitoNegativo,
    deberia,
    diferencia,
    porTurnos,
    porBolsas,
    resto,
  }
}

/** Frases cortas que explican de dónde sale la diferencia. */
export function explicarDiferencia(c: ComprobacionBolsas, usd: (n: number) => string): string[] {
  if (Math.abs(c.diferencia) < 0.005) return []
  const fr: string[] = []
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

/** Ganancia Bodegón del día = IN − OUT de todas las compañías visibles (igual que en DIA). */
export function gananciaBodegon(companias: Compania[], turnosDelDia: Turno[], resumen: ResumenDia | undefined): number {
  const filas = filasDia(companiasVisibles(companias, turnosDelDia, resumen), turnosDelDia, resumen)
  return totalesDia(filas).profit
}

export interface DepositoCalculado {
  ganancia: number
  /** OUT de las compañías de la tabla OTROS (tipo servicio): ese dinero no va en bolsas. */
  outOtros: number
  /** Valor Real = ganancia + outOtros. */
  total: number
}

/** Valor Real del Depósito del Bodegón: Ganancia Bodegón + OUT de las compañías de OTROS. */
export function depositoCalculado(companias: Compania[], turnosDelDia: Turno[], resumen: ResumenDia | undefined): DepositoCalculado {
  const filas = filasDia(companiasVisibles(companias, turnosDelDia, resumen), turnosDelDia, resumen)
  const ganancia = totalesDia(filas).profit
  const outOtros = totalesDia(filas.filter((f) => f.compania.tipo === 'servicio')).out
  return { ganancia, outOtros, total: r2(ganancia + outOtros) }
}

/** Compañías a mostrar: las activas y las desactivadas que tienen montos (u observación) ese día. */
export function companiasVisibles(companias: Compania[], turnos: Turno[], resumen?: ResumenDia): Compania[] {
  return companias.filter(
    (c) =>
      c.activa ||
      turnos.some((t) => {
        const l = t.lineas[c.id]
        return !!l && !!(l.recibos || l.debitos || l.cancelados || l.canceladosDebito || l.entregas)
      }) ||
      !!resumen?.out[c.id] ||
      !!resumen?.observaciones?.[c.id],
  )
}

/** ¿La compañía tuvo algún monto (total, débito, cancelado o entrega) en estos turnos? */
export function companiaConMovimiento(companiaId: string, turnos: Turno[]): boolean {
  return turnos.some((t) => {
    const l = t.lineas[companiaId]
    return !!l && !!(l.recibos || l.debitos || l.cancelados || l.canceladosDebito || l.entregas)
  })
}

/** ¿El campo suma distinto de 0 en estos turnos? (para no mostrar filas en cero). */
export function campoConMonto(companiaId: string, turnos: Turno[], campo: CampoMonto): boolean {
  return Math.abs(sumaLinea(turnos, companiaId, campo)) >= 0.005
}

/**
 * Compañías y filas del Cuadre diario. Con todas = false (normal) quedan fuera las compañías
 * sin ningún monto ese día y las filas de débitos/cancelados/entregas en cero.
 */
export function filasCuadreDiario(companias: Compania[], turnos: Turno[], todas = false) {
  const visibles = companiasVisibles(companias, turnos)
  const base = todas ? visibles : visibles.filter((c) => companiaConMovimiento(c.id, turnos))
  return {
    companias: base,
    conDebitos: base.filter((c) => c.tieneDebitos && (todas || campoConMonto(c.id, turnos, 'debitos'))),
    conCancelados: base.filter((c) => c.tieneCancelados && (todas || campoConMonto(c.id, turnos, 'canceladosCash'))),
    // Los cancelados por débito salen solo con monto: son un dato, no entran en el cuadre.
    conCanceladosDebito: base.filter((c) => campoConMonto(c.id, turnos, 'canceladosDebito')),
    // Entregas ya salían solo con monto.
    conEntregas: base.filter((c) => campoConMonto(c.id, turnos, 'entregas')),
    ocultas: visibles.length - base.length,
  }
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
    if (cashLinea(l) < -0.005) errores.push(`En ${nombre(id)} el cash está en negativo (${cashLinea(l).toFixed(2)}). Corríjalo.`)
  }
  if (c.totalRecibos > 0 && c.cashCobrado < -0.005 && errores.length === 0)
    errores.push(
      `Los débitos con el débito de tienda (${r2(c.totalDebitos + c.debitoTienda).toFixed(2)}) son mayores que el total del turno (${c.totalRecibos.toFixed(2)}).`,
    )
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

/** Une dos listas de turnos; si un turno está en las dos, vale el de `nuevos`. Mantiene el orden por fecha. */
export function unirTurnos(base: Turno[], nuevos: Turno[]): Turno[] {
  const porId = new Map(nuevos.map((t) => [t.id, t]))
  const lista = base.map((t) => porId.get(t.id) ?? t)
  const estan = new Set(base.map((t) => t.id))
  lista.push(...nuevos.filter((t) => !estan.has(t.id)))
  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export interface PendientesDia {
  /** No dejan cerrar el día. */
  errores: string[]
  /** Dejan cerrar, pero hay que confirmar. */
  avisos: string[]
}

/** Lo que falta en DIA antes de cerrar el día. */
export function pendientesDia(
  companias: Compania[],
  turnosDelDia: Turno[],
  resumen: ResumenDia,
  usd: (n: number) => string,
): PendientesDia {
  const errores: string[] = []
  const avisos: string[] = []
  const nombre = (id: string) => companias.find((c) => c.id === id)?.nombre ?? id
  const abiertos = turnosDelDia.filter((t) => t.estado === 'abierto').length
  if (abiertos) errores.push(`Hay ${abiertos} turno(s) abierto(s). Ciérrelos primero.`)

  const sinOut = filasDia(companias, turnosDelDia, resumen).filter((f) => f.in !== 0 && f.out === 0)
  if (sinOut.length) avisos.push(`Sin OUT: ${sinOut.map((f) => f.compania.nombre).join(', ')}.`)

  const sinRegistrar = bolsasDelDia(companias, turnosDelDia, resumen).filter(
    (b) => !b.registrada && cashBolsa(b, turnosDelDia, resumen) !== 0,
  )
  if (sinRegistrar.length) avisos.push(`Bolsas sin registrar: ${sinRegistrar.map((b) => nombre(b.companiaId)).join(', ')}.`)

  const valorReal = depositoCalculado(companias, turnosDelDia, resumen).total
  if (!resumen.deposito) {
    if (valorReal !== 0) avisos.push(`Falta escribir el Depósito del Bodegón (Valor Real: ${usd(valorReal)}).`)
  } else {
    if (r2(resumen.deposito - valorReal) !== 0)
      avisos.push(`El Depósito del Bodegón (${usd(resumen.deposito)}) es distinto al Valor Real (${usd(valorReal)}).`)
    if (!resumen.depositoRegistrado) avisos.push('El Depósito del Bodegón está sin registrar.')
  }

  const dif = comprobarBolsas(companias, turnosDelDia, resumen).diferencia
  if (!abiertos && Math.abs(dif) >= 0.005)
    avisos.push(`La comprobación de las bolsas no cuadra: ${dif > 0 ? 'sobran' : 'faltan'} ${usd(Math.abs(dif))}.`)
  return { errores, avisos }
}

/** ¿Cambiaron los turnos después de cerrar el día? */
export const cambioTrasCierre = (resumen: ResumenDia | undefined, turnosDelDia: Turno[]) =>
  !!resumen?.cerrado &&
  (turnosDelDia.some((t) => t.estado === 'abierto') ||
    r2(turnosDelDia.reduce((a, t) => a + cuadreTurno(t).totalRecibos, 0)) !== resumen.cerrado.recibos)

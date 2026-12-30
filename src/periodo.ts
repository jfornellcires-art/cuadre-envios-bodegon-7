import { cambioTrasCierre, companiasVisibles, depositoCalculado, filasDia, totalesDia } from './calc'
import type { FilaDia } from './calc'
import { r2 } from './money'
import type { Compania, Datos } from './types'

/**
 * Resumen de una semana, de un mes o de un año. No tiene fórmulas propias: calcula cada día con las mismas
 * funciones de la hoja DIA (filasDia, totalesDia, depositoCalculado) y suma los días.
 */

/** Primer año con datos en la app. */
export const PRIMER_ANIO = 2026

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]
const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

const dos = (n: number) => String(n).padStart(2, '0')

const texto = (f: Date) => `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}`

export function sumarDias(fecha: string, n: number) {
  const [y, m, d] = fecha.split('-').map(Number)
  return texto(new Date(y, m - 1, d + n))
}

/** Lunes de la semana de esa fecha (la semana va de lunes a domingo). */
export function lunesDe(fecha: string) {
  const [y, m, d] = fecha.split('-').map(Number)
  return sumarDias(fecha, -((new Date(y, m - 1, d).getDay() + 6) % 7))
}

/** Un periodo es un año ("2026"), un mes ("2026-12") o una semana (la fecha de su lunes, "2026-12-28"). */
export const esAnio = (p: string) => p.length === 4
export const esSemana = (p: string) => p.length === 10

const mesCorto = (fecha: string) => MESES[Number(fecha.slice(5, 7)) - 1].slice(0, 3).toLowerCase()

/** "Diciembre 2026", "2026" o "Semana del 28 dic 2026 al 3 ene 2027". */
export function nombrePeriodo(p: string) {
  if (esAnio(p)) return p
  if (!esSemana(p)) return `${MESES[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`
  const { desde, hasta } = limitesPeriodo(p)
  const corta = (f: string, conAnio: boolean) => `${Number(f.slice(8))} ${mesCorto(f)}${conAnio ? ` ${f.slice(0, 4)}` : ''}`
  return `Semana del ${corta(desde, desde.slice(0, 4) !== hasta.slice(0, 4))} al ${corta(hasta, true)}`
}

/** Primer y último día del periodo. */
export function limitesPeriodo(p: string): { desde: string; hasta: string } {
  if (esSemana(p)) return { desde: p, hasta: sumarDias(p, 6) }
  if (esAnio(p)) return { desde: `${p}-01-01`, hasta: `${p}-12-31` }
  const [y, m] = p.split('-').map(Number)
  return { desde: `${p}-01`, hasta: `${p}-${dos(new Date(y, m, 0).getDate())}` }
}

/** "lun 28"; en la semana lleva el mes ("lun 28 dic") porque puede tener días de dos meses. */
export function nombreDia(fecha: string, conMes = false) {
  const [y, m, d] = fecha.split('-').map(Number)
  return `${DIAS_SEMANA[new Date(y, m - 1, d).getDay()]} ${d}${conMes ? ` ${mesCorto(fecha)}` : ''}`
}

export type EstadoDia = 'cerrado' | 'cambio' | 'abierto' | 'sin-cerrar' | 'sin-turnos'

interface Montos {
  in: number
  out: number
  profit: number
  /** Valor Real del depósito (lo que debía depositarse). */
  valorReal: number
  /** Depósito escrito a mano en DIA. */
  deposito: number
  /** Parte de `deposito` que no se ha registrado en DIA. */
  sinRegistrar: number
}

export interface DiaPeriodo extends Montos {
  fecha: string
  estado: EstadoDia
  numero: string
  /** Compañías de envío con IN y sin OUT en un día sin cerrar: la ganancia de ese día sale de más. */
  sinOut: string[]
}

export interface MesPeriodo extends Montos {
  mes: string
  /** Días con turnos. */
  dias: number
  cerrados: number
}

export interface ResumenPeriodo {
  periodo: string
  envios: FilaDia[]
  otros: FilaDia[]
  dias: DiaPeriodo[]
  /** Solo en el resumen anual. */
  meses: MesPeriodo[]
  total: Montos
  /** Días con turnos que no están cerrados (o que cambiaron después de cerrarse). */
  pendientes: DiaPeriodo[]
}

function sumar(filas: Montos[]): Montos {
  const s = (k: keyof Montos) => r2(filas.reduce((a, f) => a + f[k], 0))
  return { in: s('in'), out: s('out'), profit: s('profit'), valorReal: s('valorReal'), deposito: s('deposito'), sinRegistrar: s('sinRegistrar') }
}

function agrupar<T>(lista: T[], clave: (x: T) => string): Map<string, T[]> {
  const g = new Map<string, T[]>()
  for (const x of lista) {
    const k = clave(x)
    const l = g.get(k)
    if (l) l.push(x)
    else g.set(k, [x])
  }
  return g
}

const conDatos = (d: DiaPeriodo) => d.estado !== 'sin-turnos'
const cerradoBien = (d: DiaPeriodo) => d.estado === 'cerrado'

export function resumenPeriodo(datos: Pick<Datos, 'companias' | 'turnos' | 'resumenes'>, periodo: string, hoy: string): ResumenPeriodo {
  const { desde, hasta } = limitesPeriodo(periodo)
  const porFecha = agrupar(datos.turnos, (t) => t.fecha)
  const porCompania = new Map<string, { in: number; out: number }>()
  const dias: DiaPeriodo[] = []

  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    const turnos = porFecha.get(fecha) ?? []
    const resumen = datos.resumenes[fecha]
    // Los días que no han llegado no salen, salvo que ya tengan algo escrito.
    if (fecha > hoy && !turnos.length && !resumen) continue

    const filas = filasDia(companiasVisibles(datos.companias, turnos, resumen), turnos, resumen)
    for (const x of filas) {
      const a = porCompania.get(x.compania.id) ?? { in: 0, out: 0 }
      porCompania.set(x.compania.id, { in: r2(a.in + x.in), out: r2(a.out + x.out) })
    }
    const t = totalesDia(filas)
    const deposito = resumen?.deposito || 0
    const vacio = !turnos.length && !t.out && !deposito
    const estado: EstadoDia = vacio
      ? 'sin-turnos'
      : turnos.some((x) => x.estado === 'abierto')
        ? 'abierto'
        : !resumen?.cerrado
          ? 'sin-cerrar'
          : cambioTrasCierre(resumen, turnos)
            ? 'cambio'
            : 'cerrado'
    dias.push({
      fecha,
      ...t,
      valorReal: depositoCalculado(datos.companias, turnos, resumen).total,
      deposito,
      sinRegistrar: resumen?.depositoRegistrado ? 0 : deposito,
      numero: resumen?.depositoNumero ?? '',
      estado,
      sinOut:
        estado === 'cerrado' ? [] : filas.filter((x) => x.compania.tipo === 'envio' && x.in !== 0 && x.out === 0).map((x) => x.compania.nombre),
    })
  }

  const filaCompania = (compania: Compania): FilaDia => {
    const a = porCompania.get(compania.id) ?? { in: 0, out: 0 }
    return { compania, in: a.in, out: a.out, profit: r2(a.in - a.out), observacion: '' }
  }
  const filas = datos.companias.map(filaCompania).filter((f) => f.in !== 0 || f.out !== 0)

  const meses: MesPeriodo[] = !esAnio(periodo)
    ? []
    : [...agrupar(dias, (x) => x.fecha.slice(0, 7))].map(([mes, ds]) => ({
        mes,
        ...sumar(ds),
        dias: ds.filter(conDatos).length,
        cerrados: ds.filter(cerradoBien).length,
      }))

  // Los meses de antes de empezar a usar la app no salen; un mes vacío en el medio sí.
  while (meses.length && !meses[0].dias) meses.shift()

  return {
    periodo,
    envios: filas.filter((f) => f.compania.tipo === 'envio'),
    otros: filas.filter((f) => f.compania.tipo === 'servicio'),
    dias,
    meses,
    total: sumar(dias),
    pendientes: dias.filter((x) => conDatos(x) && !cerradoBien(x)),
  }
}

export const ETIQUETA_DIA: Record<EstadoDia, string> = {
  cerrado: 'Cerrado',
  cambio: 'Cambió después de cerrar',
  abierto: 'Turno abierto',
  'sin-cerrar': 'Sin cerrar',
  'sin-turnos': 'Sin turnos',
}

/** Estado del día con lo que le falta. */
export const textoEstado = (d: DiaPeriodo) => ETIQUETA_DIA[d.estado] + (d.sinOut.length ? ` · falta OUT de ${d.sinOut.join(', ')}` : '')

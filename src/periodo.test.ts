import { describe, expect, it } from 'vitest'
import { depositoCalculado, gananciaBodegon } from './calc'
import { COMPANIAS_INICIALES } from './defaults'
import { hojasPeriodo } from './excel'
import { r2 } from './money'
import { limitesPeriodo, lunesDe, nombreDia, nombrePeriodo, resumenPeriodo, textoEstado } from './periodo'
import type { ResumenDia, Turno } from './types'

const turno = (id: string, fecha: string, lineas: Turno['lineas'], estado: Turno['estado'] = 'cerrado'): Turno => ({
  id, operadoraId: 'y', fecha, apertura: '', fondoInicial: 0, efectivoContado: 0, estado, notas: '', lineas,
})
const l = (recibos: number, debitos = 0, cancelados = 0) => ({ recibos, debitos, cancelados })
const dia = (fecha: string, out: Record<string, number>, mas: Partial<ResumenDia> = {}): ResumenDia => ({ fecha, out, deposito: 0, bolsas: [], ...mas })

const datos = {
  companias: COMPANIAS_INICIALES.map((c) => (c.id === 'colocar' ? { ...c, activa: false } : c)),
  turnos: [
    turno('a', '2026-11-30', { vigo: l(100) }),
    turno('b', '2026-12-01', { vigo: l(1000.1, 200, 50), boss: l(40) }),
    turno('c', '2026-12-01', { vigo: l(500.2), colocar: l(30) }),
    turno('d', '2026-12-02', { ria: l(300) }),
    turno('e', '2026-12-03', { ria: l(80) }, 'abierto'),
  ],
  resumenes: {
    '2026-11-30': dia('2026-11-30', { vigo: 90 }, { deposito: 10, depositoRegistrado: '8:00' }),
    '2026-12-01': dia('2026-12-01', { vigo: 1400, boss: 35, colocar: 25 }, { deposito: 145.3, depositoRegistrado: '8:00', cerrado: { en: 1, recibos: 1570.3 } }),
    '2026-12-02': dia('2026-12-02', {}, { deposito: 20 }),
  },
}
const mes = resumenPeriodo(datos, '2026-12', '2026-12-05')

describe('resumen del mes', () => {
  it('cada día da lo mismo que la hoja DIA', () => {
    for (const d of mes.dias) {
      const ts = datos.turnos.filter((t) => t.fecha === d.fecha)
      const r = (datos.resumenes as Record<string, ResumenDia>)[d.fecha]
      expect(d.profit).toBe(gananciaBodegon(datos.companias, ts, r))
      expect(d.valorReal).toBe(depositoCalculado(datos.companias, ts, r).total)
    }
    expect(mes.dias[0]).toMatchObject({ in: 1520.3, out: 1460, profit: 60.3, valorReal: 95.3, deposito: 145.3, sinRegistrar: 0 })
  })

  it('las compañías, los días y el total suman igual, con las desactivadas', () => {
    const filas = [...mes.envios, ...mes.otros]
    expect(filas.map((f) => f.compania.id)).toEqual(['vigo', 'ria', 'colocar', 'boss'])
    expect(r2(filas.reduce((a, f) => a + f.profit, 0))).toBe(mes.total.profit)
    expect(mes.total).toEqual({ in: 1900.3, out: 1460, profit: 440.3, valorReal: 475.3, deposito: 165.3, sinRegistrar: 20 })
  })

  it('dice el estado de cada día y no pasa de hoy', () => {
    expect(mes.dias.map(textoEstado)).toEqual(['Cerrado', 'Sin cerrar · falta OUT de Ria', 'Turno abierto · falta OUT de Ria', 'Sin turnos', 'Sin turnos'])
    expect(mes.pendientes).toHaveLength(2)
  })

  it('avisa si los turnos cambiaron después de cerrar', () => {
    const otro = resumenPeriodo({ ...datos, turnos: [...datos.turnos, turno('z', '2026-12-01', { vigo: l(1) })] }, '2026-12', '2026-12-05')
    expect(otro.dias[0].estado).toBe('cambio')
  })
})

it('el año suma sus meses, y diciembre es igual al resumen del mes', () => {
  const anio = resumenPeriodo(datos, '2026', '2026-12-05')
  expect(anio.meses).toHaveLength(2)
  expect(anio.meses[1]).toEqual({ mes: '2026-12', ...mes.total, dias: 3, cerrados: 1 })
  expect(anio.total.profit).toBe(450.3)
})

it('límites del mes, con febrero bisiesto', () => {
  expect(limitesPeriodo('2028-02')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' })
  expect(limitesPeriodo('2026')).toEqual({ desde: '2026-01-01', hasta: '2026-12-31' })
})

describe('resumen de la semana', () => {
  it('va de lunes a domingo, aunque cambie de mes o de año', () => {
    expect(['2026-12-28', '2026-12-30', '2027-01-03'].map(lunesDe)).toEqual(['2026-12-28', '2026-12-28', '2026-12-28'])
    expect(lunesDe('2027-01-04')).toBe('2027-01-04')
    expect(limitesPeriodo('2026-12-28')).toEqual({ desde: '2026-12-28', hasta: '2027-01-03' })
    expect(nombrePeriodo('2026-12-28')).toBe('Semana del 28 dic 2026 al 3 ene 2027')
    expect(nombrePeriodo('2026-12-21')).toBe('Semana del 21 dic al 27 dic 2026')
    expect(nombreDia('2027-01-01', true)).toBe('vie 1 ene')
  })

  it('suma sus días, también los del mes anterior', () => {
    const sem = resumenPeriodo(datos, '2026-11-30', '2026-12-05')
    expect(sem.dias.map((d) => d.fecha)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
    expect(sem.dias.slice(1)).toEqual(mes.dias)
    expect(sem.total.profit).toBe(r2(mes.total.profit + 10))
    expect(sem.meses).toEqual([])
  })
})

it('el Excel lleva los mismos totales', () => {
  for (const r of [mes, resumenPeriodo(datos, '2026-11-30', '2026-12-05'), resumenPeriodo(datos, '2026', '2026-12-05')]) {
    const [porCompania, detalle] = hojasPeriodo(r).map((h) => (h as unknown as { data: ({ value: unknown } | null)[][] }).data.map((f) => f.map((c) => c?.value)))
    expect(porCompania.find((f) => f[0] === 'GANANCIA BODEGON')?.[3]).toBe(r.total.profit)
    expect(detalle.at(-1)!.slice(0, 6)).toEqual(['TOTAL', r.total.in, r.total.out, r.total.profit, r.total.valorReal, r.total.deposito])
  }
})

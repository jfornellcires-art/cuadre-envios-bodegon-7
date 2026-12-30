import { describe, expect, it } from 'vitest'
import { hojasCierre, tituloFecha } from './excel'
import { COMPANIAS_INICIALES } from './defaults'
import type { Datos, Turno } from './types'

const turnoYanet: Turno = {
  id: 't1',
  operadoraId: 'yanet',
  fecha: '2026-12-19',
  apertura: '08:00',
  cierre: '16:00',
  fondoInicial: 0,
  efectivoContado: 2132,
  estado: 'cerrado',
  notas: '',
  lineas: {
    intermex: { recibos: 2907, debitos: 2312, cancelados: 0 },
    vigo: { recibos: 1648.25, debitos: 640.21, cancelados: 0 },
    moneygram: { recibos: 1648.25, debitos: 2020, cancelados: 0 },
    ria: { recibos: 3733.06, debitos: 3277.86, cancelados: 0 },
    boss: { recibos: 194.86, debitos: 0, cancelados: 0 },
    'sin-pin': { recibos: 40, debitos: 0, cancelados: 0 },
    copias: { recibos: 9, debitos: 0, cancelados: 0 },
    viamericas: { recibos: 0, debitos: 171.24, cancelados: 0 },
  },
}

const datosEjemplo: Datos = {
  version: 1,
  companias: COMPANIAS_INICIALES,
  operadoras: [{ id: 'yanet', nombre: 'Yanet', pin: '', activa: true }],
  turnos: [turnoYanet],
  resumenes: {
    '2026-12-19': {
      fecha: '2026-12-19',
      out: { intermex: 2850 },
      deposito: 1114.69,
      bolsas: [{ id: 'b1', companiaId: 'intermex', cash: 1713.55, numero: 'DC 11317330', contadoPor: 'Yanet', verificado: true, notas: '' }],
    },
  },
  pinAdmin: '',
}

const filasDe = (hoja: unknown) => (hoja as { data: unknown[][] }).data.map((f) => valores(f))
const valores = (fila: unknown[]) => fila.map((c) => (c && typeof c === 'object' ? (c as { value: unknown }).value : c))

describe('Excel del cierre', () => {
  it('pone el día de la semana como en la hoja', () => {
    expect(tituloFecha('2026-12-19')).toEqual({ dia: 'SATURDAY', fecha: 'December 19 2026' })
  })

  it('arma CUADRE DIARIO con el sobrante de la hoja (Yanet 19-dic = 372.89)', () => {
    const [cuadre] = hojasCierre(datosEjemplo, '2026-12-19')
    expect(cuadre.sheet).toBe('CUADRE DIARIO 19')
    const filas = filasDe(cuadre)
    expect(filas[1]).toEqual(['COMPANY', 'YANET', 'SUBTOTAL'])
    expect(filas.find((f) => f[0] === 'TOTAL RECIBOS')?.[1]).toBe(10180.42)
    expect(filas.find((f) => f[0] === 'TOTAL')?.[1]).toBe(10553.31)
    expect(filas.find((f) => f[0] === 'SOBRANTE / FALTANTE')?.[1]).toBe(372.89)
  })

  it('pone el débito de tienda como fila aparte y lo cuenta en el total', () => {
    const d = { ...datosEjemplo, turnos: [{ ...turnoYanet, efectivoContado: 2032, debitoTienda: 100 }] }
    const filas = filasDe(hojasCierre(d, '2026-12-19')[0])
    expect(filas.find((f) => f[0] === 'DEBITO DE TIENDA')?.[1]).toBe(100)
    expect(filas.find((f) => f[0] === 'SOBRANTE / FALTANTE')?.[1]).toBe(372.89)
  })

  it('el segundo SUBTOTAL suma entregas y cancelados en cash, y los dos llegan al TOTAL', () => {
    const lineas = { ...turnoYanet.lineas, ria: { recibos: 3733.06, debitos: 3277.86, cancelados: 50, canceladosDebito: 30, entregas: 80 } }
    const filas = filasDe(hojasCierre({ ...datosEjemplo, turnos: [{ ...turnoYanet, debitoTienda: 100, lineas }] }, '2026-12-19')[0])
    const [uno, dos] = filas.filter((f) => String(f[0]).startsWith('SUBTOTAL')).map((f) => f[1] as number)
    expect(dos).toBe(130)
    expect(filas.some((f) => f[0] === 'SUBTOTAL (ENTREGAS + CANCELADOS CASH)')).toBe(true)
    expect(uno + dos).toBeCloseTo(filas.find((f) => f[0] === 'TOTAL')?.[1] as number, 2)
  })

  it('quita el segundo SUBTOTAL cuando no hay entregas ni cancelados en cash', () => {
    const hacer = (canceladosDebito: number) => {
      const lineas = { moneygram: { recibos: 500, debitos: 0, cancelados: 0, canceladosDebito, entregas: 0 } }
      return filasDe(hojasCierre({ ...datosEjemplo, turnos: [{ ...turnoYanet, lineas }] }, '2026-12-19')[0])
    }
    const conDebito = hacer(63)
    expect(conDebito.filter((f) => String(f[0]).startsWith('SUBTOTAL'))).toHaveLength(1)
    const i = conDebito.findIndex((f) => String(f[0]).includes('(DEBITO, NO SE RESTA)'))
    expect(conDebito[i][1]).toBe(63)
    expect(conDebito.slice(i + 1, i + 3).map((f) => f[0])).toEqual([undefined, 'TOTAL'])
    // Sin nada en esa parte queda una sola fila en blanco antes del TOTAL.
    const sinNada = hacer(0)
    const j = sinNada.findIndex((f) => f[0] === 'SUBTOTAL')
    expect(sinNada.slice(j + 1, j + 3).map((f) => f[0])).toEqual([undefined, 'TOTAL'])
  })

  it('arma DIA con IN / OUT / PROFIT y depósito', () => {
    const [, dia] = hojasCierre(datosEjemplo, '2026-12-19')
    const filas = filasDe(dia)
    expect(filas.find((f) => f[0] === 'INTERMEX')?.slice(0, 5)).toEqual(['INTERMEX', 2907, 2850, 57, null])
    expect(filas.find((f) => f[0] === 'DEPOSITO DEL BODEGON')?.[2]).toBe(1114.69)
    expect(filas.find((f) => f[0] === 'DEPOSITO DEL BODEGON (VALOR REAL)')?.[2]).toBe(7330.42)
  })

  it('pone en DIA la observación de cada compañía y el débito de tienda del día', () => {
    const r = datosEjemplo.resumenes['2026-12-19']
    const d = {
      ...datosEjemplo,
      turnos: [{ ...turnoYanet, debitoTienda: 100 }, { ...turnoYanet, id: 't2', lineas: {}, debitoTienda: 25.5 }],
      resumenes: { '2026-12-19': { ...r, observaciones: { intermex: 'Falta un recibo', boss: 'Pagado' } } },
    }
    const filas = filasDe(hojasCierre(d, '2026-12-19')[1])
    expect(filas.find((f) => f[0] === 'INTERMEX')?.[4]).toBe('Falta un recibo')
    expect(filas.find((f) => f[0] === 'BOSS')?.[4]).toBe('Pagado')
    // Va en la casilla de observaciones de la fila TOTAL de las compañías de envío.
    expect(filas.find((f) => f[0] === 'TOTAL')?.[4]).toBe(125.5)
  })

  it('muestra el débito de tienda en las dos pestañas aunque sea cero', () => {
    const [cuadre, dia] = hojasCierre(datosEjemplo, '2026-12-19').map(filasDe)
    expect(cuadre.find((f) => f[0] === 'DEBITO DE TIENDA')?.[1]).toBe(0)
    expect(dia.find((f) => f[0] === 'TOTAL')?.[4]).toBe(0)
  })

  it('pone en DIA el registro de bolsas y depósito y la comprobación', () => {
    const r = datosEjemplo.resumenes['2026-12-19']
    const d = {
      ...datosEjemplo,
      resumenes: {
        '2026-12-19': { ...r, depositoNumero: 'R-55', depositoNota: 'Faltó cambio', depositoRegistrado: '09:10 p. m.', bolsas: [{ ...r.bolsas[0], registrada: '09:05 p. m.' }] },
      },
    }
    const filas = filasDe(hojasCierre(d, '2026-12-19')[1])
    expect(filas.find((f) => f[0] === 'DEPOSITO DEL BODEGON')?.slice(3)).toEqual(['# R-55', 'REGISTRADO 09:10 p. m.', null, 'Faltó cambio'])
    expect(filas.find((f) => f[0] === 'INTERMEX' && f[2] === 'DC 11317330')?.[6]).toBe('09:05 p. m.')
    expect(filas.some((f) => f[0] === 'COMPROBACION DE BOLSAS')).toBe(true)
    expect(filas.some((f) => f[0] === 'QUEDA DESPUES DE LAS BOLSAS')).toBe(true)
  })
})

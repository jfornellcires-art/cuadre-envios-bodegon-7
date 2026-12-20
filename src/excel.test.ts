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
    intermex: { recibos: 2907, envios: 10, debitos: 2312, cancelados: 0 },
    vigo: { recibos: 1648.25, envios: 5, debitos: 640.21, cancelados: 0 },
    moneygram: { recibos: 1648.25, envios: 4, debitos: 2020, cancelados: 0 },
    ria: { recibos: 3733.06, envios: 12, debitos: 3277.86, cancelados: 0 },
    boss: { recibos: 194.86, envios: 0, debitos: 0, cancelados: 0 },
    'sin-pin': { recibos: 40, envios: 0, debitos: 0, cancelados: 0 },
    copias: { recibos: 9, envios: 0, debitos: 0, cancelados: 0 },
    viamericas: { recibos: 0, envios: 0, debitos: 171.24, cancelados: 0 },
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

  it('arma DIA con IN / OUT / PROFIT y depósito', () => {
    const [, dia] = hojasCierre(datosEjemplo, '2026-12-19')
    const filas = filasDe(dia)
    expect(filas.find((f) => f[0] === 'INTERMEX')?.slice(0, 5)).toEqual(['INTERMEX', 2907, 2850, 57, 'SEND 10'])
    expect(filas.find((f) => f[0] === 'DEPOSITO')?.[2]).toBe(1114.69)
  })
})

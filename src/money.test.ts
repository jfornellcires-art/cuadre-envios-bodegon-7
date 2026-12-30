import { describe, expect, it } from 'vitest'
import { leerMonto, usd } from './money'

describe('leerMonto', () => {
  it.each([
    ['', 0], ['0', 0], ['12', 12], ['12.5', 12.5], ['.5', 0.5], ['12.', 12], ['12.345', 12.35],
    ['12,5', 12.5], ['12,50', 12.5], ['1250,75', 1250.75], [',50', 0.5], ['0,75', 0.75],
    ['1,250', 1250], ['1,250.75', 1250.75], ['12,345,678.90', 12345678.9],
    ['$1,250.00', 1250], [' $ 1 250 ', 1250], ['-5', -5],
  ])('%j = %d', (t, n) => expect(leerMonto(t)).toBe(n))

  it.each(['12a', 'abc', '1.250,50', '1,250,50', '1250,500', '0,125', '12,3456', '1..2', ',', '.', '-', '5-3', '1e3'])(
    '%j no se entiende',
    (t) => expect(leerMonto(t)).toBeNull(),
  )

  it('lo que se muestra se vuelve a leer igual', () => {
    for (const n of [0.05, 12.5, 999.99, 1250, 1234567.89]) expect(leerMonto(usd(n))).toBe(n)
  })
})

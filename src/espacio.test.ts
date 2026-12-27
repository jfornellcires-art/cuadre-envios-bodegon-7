import { describe, expect, it } from 'vitest'
import { espacioCasiLleno, textoEspacio } from './store'

const limite = 500_000_000

describe('aviso de espacio', () => {
  it('avisa justo al llegar al 90%, no antes', () => {
    expect(espacioCasiLleno({ usado: 449_999_999, limite })).toBe(false)
    expect(espacioCasiLleno({ usado: 450_000_000, limite })).toBe(true)
  })

  it('dice cuánto se ha usado', () => {
    expect(textoEspacio({ usado: 61_440, limite })).toBe('menos de 0.1 MB de 500 MB (menos de 0.1%)')
    expect(textoEspacio({ usado: 1_250_000, limite })).toBe('1.2 MB de 500 MB (0.2%)')
    expect(textoEspacio({ usado: 449_999_999, limite })).toBe('449.9 MB de 500 MB (89.9%)')
  })
})

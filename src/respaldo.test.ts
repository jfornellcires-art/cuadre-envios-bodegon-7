import { describe, expect, it } from 'vitest'
import { DIAS_GUARDADOS, nombreFichero, sobrantes } from './respaldo'

describe('ficheros de respaldo que sobran', () => {
  const dias = Array.from({ length: DIAS_GUARDADOS + 2 }, (_, i) =>
    nombreFichero(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)),
  )
  it('borra solo los más viejos y nunca otros ficheros', () => {
    expect(sobrantes(['a-fotos.jpg', 'respaldo-cuadre-2020-01-01.json', ...dias.toReversed()])).toEqual(dias.slice(0, 2))
  })
  it('con pocos no borra nada', () => {
    expect(sobrantes(dias.slice(0, 5))).toEqual([])
  })
})

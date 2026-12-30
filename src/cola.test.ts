import { describe, expect, it } from 'vitest'
import { cambios, conflicto, igual, unir, type Pendiente } from './cola'
import { COMPANIAS_INICIALES } from './defaults'

const L = (recibos: number, debitos = 0) => ({ recibos, debitos, cancelados: 0 })
const T = (lineas: object, estado = 'abierto', mas: object = {}) => ({ id: 't', operadoraId: 'y', fecha: '2026-12-29', estado, notas: '', lineas, ...mas })
const P = (base: unknown, doc: unknown, clave = 'turnos/t'): Pendiente => ({ clave, base, doc, reintento: true })

describe('unir', () => {
  it('conserva lo de aquí y lo que cambió otro equipo', () => {
    const r = unir(T({ ria: L(1) }), T({ ria: L(5) }), T({ ria: L(10, 9), maxi: L(3) }))
    expect(igual(r, T({ ria: L(14, 9), maxi: L(3) }))).toBe(true)
  })
  it('une el cash de un equipo con el débito de otro sin perder ninguno', () => {
    // Aquí cash 100 → 150; en la nube otro equipo puso débito 50 → total 200, no 150.
    const r = unir(T({ ria: L(100) }), T({ ria: L(150) }), T({ ria: L(150, 50) }))
    expect(igual(r, T({ ria: L(200, 50) }))).toBe(true)
    // Línea que no existía antes: el 0 de aquí no borra el débito de la nube.
    expect(igual(unir(T({}), T({ ria: L(150) }), T({ ria: L(50, 50) })), T({ ria: L(200, 50) }))).toBe(true)
  })
  it('en el mismo campo vale lo de aquí', () => expect(unir({ a: 1 }, { a: 2 }, { a: 3 })).toEqual({ a: 2 }))
  it('un turno nuevo que no está en la nube queda igual', () => expect(unir(null, T({}), undefined)).toEqual(T({})))
  it('un campo borrado aquí queda borrado', () => {
    expect(unir({ a: 1, cierre: 'x' }, { a: 1, cierre: undefined }, { a: 2, cierre: 'x' })).toEqual({ a: 2 })
  })
  it('une las bolsas una por una y respeta la que se quitó', () => {
    const b = (id: string, cash: number) => ({ id, cash })
    expect(unir([b('1', 1), b('2', 2)], [b('1', 5), b('3', 3)], [b('1', 1), b('2', 2), b('4', 4)])).toEqual([b('1', 5), b('3', 3), b('4', 4)])
  })
})

describe('conflicto', () => {
  it('avisa si el turno o el día se cerró en otro equipo', () => {
    expect(conflicto(P(T({}), T({ ria: L(5) })), T({}, 'cerrado'))).toContain('turno se cerró')
    expect(conflicto(P({ deposito: 0 }, { deposito: 5 }, 'resumenes/x'), { deposito: 0, cerrado: { en: 1 } })).toContain('día se cerró')
  })
  it('no avisa si lo de aquí ya había llegado, ni si no hay nada cerrado', () => {
    expect(conflicto(P(T({}), T({}, 'cerrado')), T({}, 'cerrado'))).toBe('')
    expect(conflicto(P(T({}), T({ ria: L(5) })), T({ maxi: L(1) }))).toBe('')
  })
})

it('lista los montos cambiados con su compañía', () => {
  expect(cambios(P(T({ ria: L(1, 2) }), T({ ria: L(1250.5, 2) }, 'abierto', { efectivoContado: 40 })), COMPANIAS_INICIALES)).toEqual([
    'Ria · Cash: $1,248.50',
    'Efectivo contado: $40.00',
  ])
})

import { describe, expect, it } from 'vitest'
import { companiasVisibles, conOperaciones, revisarCierre, cuadreTurno, estadoCuadre, filasDia, totalesDia } from './calc'
import { COMPANIAS_INICIALES } from './defaults'
import type { Operacion, Turno } from './types'

const turno = (over: Partial<Turno> = {}): Turno => ({
  id: 't1',
  operadoraId: 'yanet',
  fecha: '2026-12-19',
  apertura: '08:00',
  fondoInicial: 0,
  efectivoContado: 0,
  estado: 'abierto',
  notas: '',
  lineas: {},
  ...over,
})

describe('cuadreTurno', () => {
  // Columna YANET de la hoja del 19 de diciembre de 2026.
  it('reproduce el sobrante de la hoja actual (Yanet, 19-dic)', () => {
    const t = turno({
      efectivoContado: 2132,
      lineas: {
        intermex: { recibos: 2907, envios: 0, debitos: 2312, cancelados: 0 },
        vigo: { recibos: 1648.25, envios: 0, debitos: 640.21, cancelados: 0 },
        moneygram: { recibos: 1648.25, envios: 0, debitos: 2020, cancelados: 0 },
        ria: { recibos: 3733.06, envios: 0, debitos: 3277.86, cancelados: 0 },
        boss: { recibos: 194.86, envios: 0, debitos: 0, cancelados: 0 },
        'sin-pin': { recibos: 40, envios: 0, debitos: 0, cancelados: 0 },
        copias: { recibos: 9, envios: 0, debitos: 0, cancelados: 0 },
        viamericas: { recibos: 0, envios: 0, debitos: 171.24, cancelados: 0 },
      },
    })
    const c = cuadreTurno(t)
    expect(c.totalRecibos).toBe(10180.42)
    expect(c.entregado).toBe(10553.31)
    expect(c.diferencia).toBe(372.89)
    expect(estadoCuadre(c.diferencia)).toBe('sobrante')
  })

  it('resta el fondo inicial del efectivo contado', () => {
    const c = cuadreTurno(
      turno({
        fondoInicial: 200,
        efectivoContado: 700,
        lineas: { ria: { recibos: 500, envios: 1, debitos: 0, cancelados: 0 } },
      }),
    )
    expect(c.cash).toBe(500)
    expect(c.diferencia).toBe(0)
    expect(estadoCuadre(c.diferencia)).toBe('cuadrado')
  })

  it('marca faltante cuando falta dinero', () => {
    const c = cuadreTurno(
      turno({
        efectivoContado: 90,
        lineas: { ria: { recibos: 100, envios: 1, debitos: 0, cancelados: 5 } },
      }),
    )
    expect(c.diferencia).toBe(-5)
    expect(estadoCuadre(c.diferencia)).toBe('faltante')
  })
})

describe('filasDia', () => {
  it('suma recibos de todos los turnos y calcula profit = IN − OUT', () => {
    const t1 = turno({ lineas: { intermex: { recibos: 2907, envios: 10, debitos: 0, cancelados: 0 } } })
    const t2 = turno({
      id: 't2',
      lineas: { intermex: { recibos: 2503.73, envios: 13, debitos: 0, cancelados: 0 } },
    })
    const filas = filasDia(COMPANIAS_INICIALES, [t1, t2], {
      fecha: '2026-12-19',
      out: { intermex: 5319.28 },
      deposito: 0,
      bolsas: [],
    })
    const intermex = filas.find((f) => f.compania.id === 'intermex')!
    expect(intermex.in).toBe(5410.73)
    expect(intermex.profit).toBe(91.45)
    expect(intermex.envios).toBe(23)
    expect(totalesDia(filas).profit).toBe(91.45)
  })
})

describe('companiasVisibles', () => {
  it('oculta compañías desactivadas sin montos y muestra las que tienen montos', () => {
    const cs = [
      { id: 'a', nombre: 'A', tipo: 'envio' as const, tieneDebitos: false, tieneCancelados: false, activa: true },
      { id: 'b', nombre: 'B', tipo: 'envio' as const, tieneDebitos: false, tieneCancelados: false, activa: false },
      { id: 'c', nombre: 'C', tipo: 'envio' as const, tieneDebitos: false, tieneCancelados: false, activa: false },
    ]
    const t = turno({ lineas: { b: { recibos: 10, envios: 1, debitos: 0, cancelados: 0 } } })
    expect(companiasVisibles(cs, [t]).map((c) => c.id)).toEqual(['a', 'b'])
  })
})

describe('operaciones una por una', () => {
  const op = (o: Partial<Operacion>): Operacion => ({
    id: Math.random().toString(36),
    companiaId: 'ria',
    tipo: 'cash',
    monto: 0,
    fee: 0,
    confirmacion: '',
    hora: '09:00',
    ...o,
  })

  it('calcula la línea de la compañía y cuadra la caja', () => {
    let t = turno({ fondoInicial: 200, lineas: { ria: { recibos: 0, envios: 0, debitos: 0, cancelados: 15 } } })
    t = conOperaciones(t, 'ria', [
      op({ tipo: 'cash', monto: 300, fee: 10, confirmacion: 'A1' }),
      op({ tipo: 'cash', monto: 100, fee: 5, confirmacion: 'A2' }),
      op({ tipo: 'debito', monto: 500, fee: 12, confirmacion: 'A3' }),
      op({ tipo: 'pago', monto: 250, fee: 99, confirmacion: 'P1' }),
    ])
    const l = t.lineas.ria
    expect(l.recibos).toBe(927) // 310 + 105 + 512
    expect(l.debitos).toBe(512)
    expect(l.pagos).toBe(250) // el fee no cuenta en un pago
    expect(l.envios).toBe(3)
    expect(l.cancelados).toBe(15) // se conserva lo escrito a mano

    // Caja esperada: 200 + 415 cash − 250 pagos − 15 cancelados = 350
    const cuadrado = cuadreTurno({ ...t, efectivoContado: 350 })
    expect(cuadrado.diferencia).toBe(0)
    expect(cuadreTurno({ ...t, efectivoContado: 340 }).diferencia).toBe(-10)
  })

  it('al borrar todas las operaciones la línea queda en cero', () => {
    let t = conOperaciones(turno(), 'ria', [op({ monto: 50, confirmacion: 'X' })])
    t = conOperaciones(t, 'ria', [])
    expect(t.lineas.ria.recibos).toBe(0)
    expect(t.operaciones).toEqual([])
  })
})

describe('revisarCierre', () => {
  const op = (o: Partial<Operacion>): Operacion => ({
    id: Math.random().toString(36),
    companiaId: 'ria',
    tipo: 'cash',
    monto: 100,
    fee: 5,
    confirmacion: 'A1',
    hora: '09:00',
    ...o,
  })

  it('no deja cerrar un turno vacío ni sin efectivo contado', () => {
    expect(revisarCierre(turno(), COMPANIAS_INICIALES).errores).toContain('No hay ninguna operación entrada en el turno.')
    const t = conOperaciones(turno({ fondoInicial: 100 }), 'ria', [op({})])
    expect(revisarCierre(t, COMPANIAS_INICIALES).errores).toContain('Falta el efectivo contado al cierre.')
  })

  it('un turno cuadrado y normal no tiene avisos', () => {
    const t = conOperaciones(turno({ fondoInicial: 100, efectivoContado: 205 }), 'ria', [op({})])
    expect(revisarCierre(t, COMPANIAS_INICIALES)).toEqual({ errores: [], avisos: [] })
  })

  it('avisa de montos dudosos y diferencias grandes', () => {
    const t = conOperaciones(turno({ efectivoContado: 3000 }), 'ria', [
      op({ monto: 3500, fee: 10, confirmacion: 'X1' }),
      op({ monto: 50, fee: 20, confirmacion: 'X2' }),
      op({ monto: 50, fee: 2, confirmacion: 'X2' }),
    ])
    const r = revisarCierre(t, COMPANIAS_INICIALES)
    expect(r.errores).toEqual([])
    expect(r.avisos.some((a) => a.startsWith('Monto alto en Ria #X1'))).toBe(true)
    expect(r.avisos.some((a) => a.includes('fee de Ria #X2'))).toBe(true)
    expect(r.avisos.some((a) => a.includes('X2 está repetida'))).toBe(true)
    expect(r.avisos.some((a) => a.startsWith('Faltante de'))).toBe(true)
  })
})

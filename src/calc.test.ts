import { describe, expect, it } from 'vitest'
import { cashNetoLinea, debitoNetoLinea, netoLinea, cashLinea, conCobro, LINEA_VACIA, companiasVisibles, revisarCierre, cuadreTurno, estadoCuadre, filasDia, totalesDia, columnasCuadre, cashBolsa, cashBolsaCalculado, bolsasDelDia, comprobarBolsas, explicarDiferencia, filasCuadreDiario, gananciaBodegon, depositoCalculado, unirTurnos, pendientesDia, cambioTrasCierre } from './calc'
import { COMPANIAS_INICIALES } from './defaults'
import type { Bolsa, ResumenDia, Turno } from './types'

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
        intermex: { recibos: 2907, debitos: 2312, cancelados: 0 },
        vigo: { recibos: 1648.25, debitos: 640.21, cancelados: 0 },
        moneygram: { recibos: 1648.25, debitos: 2020, cancelados: 0 },
        ria: { recibos: 3733.06, debitos: 3277.86, cancelados: 0 },
        boss: { recibos: 194.86, debitos: 0, cancelados: 0 },
        'sin-pin': { recibos: 40, debitos: 0, cancelados: 0 },
        copias: { recibos: 9, debitos: 0, cancelados: 0 },
        viamericas: { recibos: 0, debitos: 171.24, cancelados: 0 },
      },
    })
    const c = cuadreTurno(t)
    expect(c.totalRecibos).toBe(10180.42)
    expect(c.entregado).toBe(10553.31)
    expect(c.diferencia).toBe(372.89)
    expect(estadoCuadre(c.diferencia)).toBe('sobrante')
  })

  it('el fondo no se resta: el efectivo se cuenta sin el fondo', () => {
    const c = cuadreTurno(
      turno({
        fondoInicial: 200,
        efectivoContado: 500,
        lineas: { ria: { recibos: 500, debitos: 0, cancelados: 0 } },
      }),
    )
    expect(c.cash).toBe(500)
    expect(c.diferencia).toBe(0)
    expect(estadoCuadre(c.diferencia)).toBe('cuadrado')
  })

  it('resta el débito de tienda del cash que debe haber', () => {
    const t = turno({ efectivoContado: 300, debitoTienda: 120, lineas: { ria: { recibos: 500, debitos: 80, cancelados: 0 } } })
    const c = cuadreTurno(t)
    expect(c.totalDebitos).toBe(80)
    expect(c.cashEsperado).toBe(300)
    expect(c.diferencia).toBe(0)
    expect(revisarCierre(t, COMPANIAS_INICIALES).errores).toEqual([])
    expect(revisarCierre({ ...t, debitoTienda: 450 }, COMPANIAS_INICIALES).errores[0]).toMatch(/débito de tienda \(530.00\)/)
  })

  it('marca faltante cuando falta dinero', () => {
    const c = cuadreTurno(
      turno({
        efectivoContado: 90,
        lineas: { ria: { recibos: 100, debitos: 0, cancelados: 5 } },
      }),
    )
    expect(c.diferencia).toBe(-5) // debe haber 100 − 5 cancelados = 95; hay 90
    expect(estadoCuadre(c.diferencia)).toBe('faltante')
  })
})

describe('filasDia', () => {
  it('suma recibos de todos los turnos y calcula profit = IN − OUT', () => {
    const t1 = turno({ lineas: { intermex: { recibos: 2907, debitos: 0, cancelados: 0 } } })
    const t2 = turno({
      id: 't2',
      lineas: { intermex: { recibos: 2503.73, debitos: 0, cancelados: 0 } },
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
    const t = turno({ lineas: { b: { recibos: 10, debitos: 0, cancelados: 0 } } })
    expect(companiasVisibles(cs, [t]).map((c) => c.id)).toEqual(['a', 'b'])
  })
})

describe('totales por compañía', () => {
  it('cash = total − débito y la caja cuadra', () => {
    // Ria: total 927 (cash + débito, con fee), débito 512 → cash 415. Cancelados 15.
    const t = turno({ fondoInicial: 200, lineas: { ria: { recibos: 927, debitos: 512, cancelados: 15 } } })
    const c = cuadreTurno({ ...t, efectivoContado: 400 })
    expect(c.cashCobrado).toBe(415)
    // Debe haber = 927 − 512 − 15 cancelados = 400 → cuadrado (el fondo es solo dato)
    expect(c.diferencia).toBe(0)
    expect(cuadreTurno({ ...t, efectivoContado: 390 }).diferencia).toBe(-10)
  })
})

describe('entregas (pagos en cash)', () => {
  it('cash que debe haber = total − débito − entregas − cancelados; el fondo no entra', () => {
    // fondo 200, Ria total 927, débito 512, entregas 250, cancelados 15 → debe haber 150 (contado sin fondo)
    const t = turno({ fondoInicial: 200, lineas: { ria: { recibos: 927, debitos: 512, cancelados: 15, entregas: 250 } } })
    const c = cuadreTurno({ ...t, efectivoContado: 150 })
    expect(c.cashEsperado).toBe(150) // 927 − 512 − 250 − 15
    expect(c.cash).toBe(150)
    expect(c.diferencia).toBe(0)
    expect(cuadreTurno({ ...t, efectivoContado: 140 }).diferencia).toBe(-10)
  })

  it('ejemplo del usuario: 24,500 − 7,000 − 1,200 = 16,300 contado sin fondo → cuadrado', () => {
    const t = turno({ fondoInicial: 200, efectivoContado: 16300, lineas: { ria: { recibos: 24500, debitos: 7000, cancelados: 0, entregas: 1200 } } })
    const c = cuadreTurno(t)
    expect(c.cashEsperado).toBe(16300)
    expect(c.cash).toBe(16300)
    expect(c.diferencia).toBe(0)
    expect(estadoCuadre(c.diferencia)).toBe('cuadrado')
  })

  it('avisa si las entregas pasan el fondo más el cash cobrado', () => {
    const t = turno({ fondoInicial: 100, efectivoContado: 0.01, lineas: { ria: { recibos: 50, debitos: 0, cancelados: 0, entregas: 200 } } })
    expect(revisarCierre(t, COMPANIAS_INICIALES).avisos).toContain(
      'Las entregas son mayores que el fondo más el cash cobrado. ¿Están bien escritas?',
    )
  })
})

describe('revisarCierre', () => {
  const ria = (recibos: number, debitos = 0) => ({ ria: { recibos, debitos, cancelados: 0 } })

  it('no deja cerrar un turno vacío ni sin efectivo contado', () => {
    expect(revisarCierre(turno(), COMPANIAS_INICIALES).errores).toContain('No hay ningún total entrado en el turno.')
    const t = turno({ fondoInicial: 100, lineas: ria(105) })
    expect(revisarCierre(t, COMPANIAS_INICIALES).errores).toContain('Falta el efectivo contado al cierre.')
  })

  it('no deja cerrar si el cash de una compañía da negativo', () => {
    const t = turno({ efectivoContado: 50, lineas: ria(100, 150) })
    expect(revisarCierre(t, COMPANIAS_INICIALES).errores[0]).toMatch(/^En Ria el cash está en negativo \(-\d+\.00\)/)
  })

  it('un turno cuadrado no tiene avisos', () => {
    const t = turno({ fondoInicial: 100, efectivoContado: 105, lineas: ria(105) })
    expect(revisarCierre(t, COMPANIAS_INICIALES)).toEqual({ errores: [], avisos: [] })
  })

  it('avisa de diferencias grandes', () => {
    const t = turno({ fondoInicial: 100, efectivoContado: 50, lineas: ria(105) })
    const r = revisarCierre(t, COMPANIAS_INICIALES)
    expect(r.errores).toEqual([])
    expect(r.avisos.some((a) => a.startsWith('Faltante de 55.00'))).toBe(true)
  })
})

describe('columnasCuadre', () => {
  const base = { fecha: '2026-12-20', fondoInicial: 0, efectivoContado: 0, estado: 'cerrado' as const, notas: '', lineas: {} }
  const ops = [
    { id: 'y', nombre: 'Yanet' },
    { id: 'm', nombre: 'Maria' },
  ]
  it('una columna por turno; T1/T2 solo si la operadora hizo más de uno', () => {
    const cols = columnasCuadre(ops, [
      { ...base, id: 'mjb00002aaa', operadoraId: 'y', apertura: '02:00 p. m.', cierre: '08:00 p. m.' },
      { ...base, id: 'mjb00001aaa', operadoraId: 'y', apertura: '08:00 a. m.', cierre: '01:00 p. m.' },
      { ...base, id: 'mjb00003aaa', operadoraId: 'm', apertura: '09:00 a. m.' },
    ])
    expect(cols.map((c) => c.nombre)).toEqual(['Maria', 'Yanet T1', 'Yanet T2'])
    expect(cols[1].horario).toBe('08:00 a. m. – 01:00 p. m.')
    expect(cols[0].horario).toBe('09:00 a. m. – abierto')
  })
})

describe('cash de bolsas', () => {
  const turnoDeb = (debitos: number): Turno => ({
    id: 't' + debitos, operadoraId: 'o', fecha: '2026-12-20', apertura: '', fondoInicial: 0, efectivoContado: 0,
    estado: 'cerrado', notas: '', lineas: { intermex: { recibos: 3000, debitos, cancelados: 0 } },
  })
  const resumen: ResumenDia = { fecha: '2026-12-20', out: { intermex: 2500 }, deposito: 0, bolsas: [] }
  const bolsa = (x: Partial<Bolsa>): Bolsa => ({ id: 'b', companiaId: 'intermex', cash: 0, numero: '', contadoPor: '', verificado: false, notas: '', ...x })

  it('calcula OUT − débitos de todos los turnos', () => {
    expect(cashBolsaCalculado('intermex', [turnoDeb(300), turnoDeb(200)], resumen)).toBe(2000)
    expect(cashBolsa(bolsa({ cashManual: false }), [turnoDeb(300), turnoDeb(200)], resumen)).toBe(2000)
  })
  it('usa el débito que se ve en el turno; si da negativo no se resta', () => {
    const t = turnoDeb(0)
    t.lineas = { moneygram: { recibos: 414, debitos: 0, cancelados: 0, canceladosDebito: 63 }, ria: { recibos: 500, debitos: 63, cancelados: 0, canceladosDebito: 63 } }
    const r = { ...resumen, out: { moneygram: 340, ria: 63 } }
    expect(bolsasDelDia(COMPANIAS_INICIALES, [t], r).map((b) => [b.companiaId, cashBolsa(b, [t], r)])).toEqual([['moneygram', 340], ['ria', 63]])
  })
  it('respeta el cash escrito a mano y las bolsas viejas con monto', () => {
    expect(cashBolsa(bolsa({ cash: 1999, cashManual: true }), [turnoDeb(300)], resumen)).toBe(1999)
    expect(cashBolsa(bolsa({ cash: 1713.55 }), [turnoDeb(300)], resumen)).toBe(1713.55)
    expect(cashBolsa(bolsa({}), [turnoDeb(300)], resumen)).toBe(2200)
  })
})

describe('filas de bolsas', () => {
  const t: Turno = {
    id: 't', operadoraId: 'o', fecha: '2026-12-20', apertura: '', fondoInicial: 0, efectivoContado: 0, estado: 'cerrado', notas: '',
    lineas: { intermex: { recibos: 3000, debitos: 500, cancelados: 0 }, maxi: { recibos: 900, debitos: 0, cancelados: 0 } },
  }
  const cs = COMPANIAS_INICIALES
  it('pone sola una fila por compañía con OUT, y respeta las guardadas', () => {
    const guardada: Bolsa = { id: 'g', companiaId: 'maxi', cash: 870, cashManual: true, numero: 'M1', contadoPor: '', verificado: false, notas: '' }
    const r: ResumenDia = { fecha: '2026-12-20', out: { intermex: 2900, maxi: 880 }, deposito: 0, bolsas: [guardada] }
    const filas = bolsasDelDia(cs, [t], r)
    expect(filas.map((b) => b.companiaId)).toEqual(['intermex', 'maxi'])
    expect(cashBolsa(filas[0], [t], r)).toBe(2400)
    expect(filas[1]).toBe(guardada)
  })
})

describe('comprobación de bolsas', () => {
  const cs = [
    { id: 'intermex', nombre: 'Intermex', tipo: 'envio' as const, tieneDebitos: true, tieneCancelados: true, activa: true },
    { id: 'fax', nombre: 'Fax', tipo: 'servicio' as const, tieneDebitos: false, tieneCancelados: false, activa: true },
  ]
  // IN 1000 (200 débito), entregas 50, cancelados 30; fax 20 sin OUT. Cash = 1020 − 200 − 50 − 30 = 740.
  const turno = (efectivo: number, estado: 'abierto' | 'cerrado' = 'cerrado'): Turno => ({
    id: 't' + efectivo, operadoraId: 'o', fecha: '2026-12-20', apertura: '', fondoInicial: 0, efectivoContado: efectivo, estado, notas: '',
    lineas: { intermex: { recibos: 1000, debitos: 200, cancelados: 30, entregas: 50 }, fax: { recibos: 20, debitos: 0, cancelados: 0 } },
  })
  // OUT del portal ya rebajado: 1000 − 70 de fee − 50 − 30 = 850.
  const r: ResumenDia = { fecha: '2026-12-20', out: { intermex: 850 }, deposito: 0, bolsas: [] }
  const usd = (n: number) => n.toFixed(2)

  it('con entregas y cancelados cuadra y lo que queda es la ganancia', () => {
    const c = comprobarBolsas(cs, [turno(740)], r)
    expect(c.efectivo).toBe(740)
    expect(c.totalBolsas).toBe(650)
    expect(c.queda).toBe(90)
    expect(c.ganancia).toBe(90)
    expect(c.deberia).toBe(90)
    expect(c.diferencia).toBe(0)
    expect(explicarDiferencia(c, usd)).toEqual([])
  })
  it('los cancelados por débito bajan el IN y no descuadran las bolsas', () => {
    const t = turno(740)
    t.lineas.intermex.canceladosDebito = 63
    expect(filasDia(cs, [t], r)[0].in).toBe(857) // 1000 − 50 − 30 − 63
    const c = comprobarBolsas(cs, [t], r)
    expect(c.efectivo).toBe(740) // el cash contado, tal cual
    expect(c.totalBolsas).toBe(713) // 850 − (200 − 63)
    expect(c.diferencia).toBe(0)
  })
  it('con débito en negativo la bolsa es el OUT y la comprobación cuadra', () => {
    const t = turno(940)
    t.lineas.intermex = { recibos: 1000, debitos: 0, cancelados: 30, entregas: 50, canceladosDebito: 63 }
    const c = comprobarBolsas(cs, [t], r)
    expect(c).toMatchObject({ debitoNegativo: 63, efectivo: 877, totalBolsas: 850, queda: 27, deberia: 27, diferencia: 0 })
  })
  it('cuadra sin entregas ni cancelados', () => {
    const t = turno(820)
    t.lineas.intermex = { recibos: 1000, debitos: 200, cancelados: 0, entregas: 0 }
    const c = comprobarBolsas(cs, [t], { ...r, out: { intermex: 930 } })
    expect(c.queda).toBe(90)
    expect(c.deberia).toBe(90)
    expect(c.diferencia).toBe(0)
    expect(explicarDiferencia(c, usd)).toEqual([])
  })
  it('explica faltante del turno y bolsa cambiada a mano', () => {
    const b: Bolsa = { id: 'b', companiaId: 'intermex', cash: 640, cashManual: true, numero: '', contadoPor: '', verificado: false, notas: '' }
    const c = comprobarBolsas(cs, [turno(735)], { ...r, bolsas: [b] })
    expect(c.porTurnos).toBe(-5)
    expect(c.porBolsas).toBe(10)
    expect(c.diferencia).toBe(5)
    expect(c.resto).toBe(0)
    expect(explicarDiferencia(c, usd)).toHaveLength(2)
  })
  it('el débito de tienda no descuadra las bolsas', () => {
    const c = comprobarBolsas(cs, [{ ...turno(640), debitoTienda: 100 }], r)
    expect(c.totalBolsas).toBe(650)
    expect(c.debitoTienda).toBe(100)
    expect(c.diferencia).toBe(0)
  })
  it('marca incompleta si hay turnos abiertos', () => {
    expect(comprobarBolsas(cs, [turno(740), turno(10, 'abierto')], r).incompleta).toBe(true)
  })
})

describe('filasCuadreDiario', () => {
  const turnos = [
    turno({ lineas: { intermex: { recibos: 100, debitos: 40, cancelados: 0 } } }),
    turno({ id: 't2', lineas: { maxi: { recibos: 0, debitos: 0, cancelados: 25 }, ria: { recibos: 0, debitos: 0, cancelados: 0 } } }),
  ]
  it('deja fuera compañías sin operaciones y filas en cero', () => {
    const f = filasCuadreDiario(COMPANIAS_INICIALES, turnos)
    expect(f.companias.map((c) => c.id)).toEqual(['intermex', 'maxi'])
    expect(f.conDebitos.map((c) => c.id)).toEqual(['intermex'])
    expect(f.conCancelados.map((c) => c.id)).toEqual(['maxi'])
    expect(f.conEntregas).toEqual([])
    expect(f.ocultas).toBe(COMPANIAS_INICIALES.length - 2)
  })
  it('con "Mostrar todas" salen todas como antes', () => {
    const f = filasCuadreDiario(COMPANIAS_INICIALES, turnos, true)
    expect(f.companias.length).toBe(COMPANIAS_INICIALES.length)
    expect(f.conDebitos.length).toBe(COMPANIAS_INICIALES.filter((c) => c.tieneDebitos).length)
    expect(f.ocultas).toBe(0)
  })
})

describe('gananciaBodegon (Panel de hoy)', () => {
  it('es IN − OUT del día, igual que en DIA', () => {
    const t = turno({ fecha: '2026-12-21', lineas: { intermex: { recibos: 2907, debitos: 0, cancelados: 0 }, ria: { recibos: 1000, debitos: 0, cancelados: 0 } } })
    const r: ResumenDia = { fecha: '2026-12-21', out: { intermex: 2850, ria: 950 }, deposito: 0, bolsas: [] }
    expect(gananciaBodegon(COMPANIAS_INICIALES, [t], r)).toBe(107)
  })
})

describe('depósito del Bodegón (Valor Real)', () => {
  it('es la ganancia más el OUT de las compañías de Otros, sin importar lo escrito a mano', () => {
    const t = turno({ lineas: { intermex: { recibos: 1000, debitos: 0, cancelados: 0 }, boss: { recibos: 200, debitos: 0, cancelados: 0 } } })
    const r: ResumenDia = { fecha: t.fecha, out: { intermex: 950, boss: 180 }, deposito: 240, bolsas: [] }
    expect(depositoCalculado(COMPANIAS_INICIALES, [t], r)).toEqual({ ganancia: 70, outOtros: 180, total: 250 })
  })
})

describe('cash y débito por compañía', () => {
  it('el total es cash + débito, en cualquier orden', () => {
    const a = conCobro(conCobro(LINEA_VACIA, 'cash', 871.73), 'debito', 4460.61)
    const b = conCobro(conCobro(LINEA_VACIA, 'debito', 4460.61), 'cash', 871.73)
    expect(a).toEqual({ ...LINEA_VACIA, recibos: 5332.34, debitos: 4460.61 })
    expect(b).toEqual(a)
  })
  it('un turno ya guardado muestra cash = total − débito, y al corregir uno el otro no cambia', () => {
    const l = { recibos: 5332.34, debitos: 4460.61, cancelados: 5, entregas: 7 }
    expect(cashLinea(l)).toBe(871.73)
    const m = conCobro(l, 'debito', 4000)
    expect(m).toEqual({ recibos: 4871.73, debitos: 4000, cancelados: 5, entregas: 7 })
    expect(cashLinea(m)).toBe(871.73)
  })
})

it('los totales de cash y débito del turno salen rebajados y el cash que debe haber no cambia', () => {
  const t = turno({ debitoTienda: 100, lineas: { ria: { recibos: 1300, debitos: 300, cancelados: 50, canceladosDebito: 20, entregas: 80 } } })
  const c = cuadreTurno(t)
  expect([cashNetoLinea(t.lineas.ria), debitoNetoLinea(t.lineas.ria), netoLinea(t.lineas.ria)]).toEqual([870, 280, 1150])
  // MoneyGram del 29-dic: sin débito escrito y 63 cancelados por débito.
  expect(debitoNetoLinea({ recibos: 414, debitos: 0, cancelados: 0, canceladosDebito: 63 })).toBe(-63)
  // El IN de DIA es esa misma celda Total del turno.
  expect(filasDia(COMPANIAS_INICIALES, [t], undefined).find((f) => f.compania.id === 'ria')?.in).toBe(1150)
  expect(c).toMatchObject({ totalRecibos: 1300, totalCashNeto: 870, totalDebitoNeto: 280, totalNeto: 1150, cashEsperado: 770 })
})

describe('cancelados por débito', () => {
  // Turno real del 29-dic: MoneyGram 63 cancelados por débito.
  const base = (cash: number, debito?: number) =>
    turno({
      estado: 'cerrado',
      efectivoContado: 2603,
      debitoTienda: 1560.5,
      lineas: {
        moneygram: { recibos: 414, debitos: 0, cancelados: cash, canceladosDebito: debito },
        ria: { recibos: 8608.31, debitos: 4860.78, cancelados: 0 },
      },
    })

  it('en cash se resta; por débito no', () => {
    expect(cuadreTurno(base(63))).toMatchObject({ cashEsperado: 2538.03, diferencia: 64.97, canceladosCash: 63 })
    expect(cuadreTurno(base(0, 63))).toMatchObject({ cashEsperado: 2601.03, diferencia: 1.97, canceladosDebito: 63, totalCancelados: 63 })
    // De los dos tipos en la misma compañía: solo se restan los 20 en cash.
    expect(cuadreTurno(base(20, 43)).cashEsperado).toBe(2581.03)
  })

  it('sale en su propia fila del Cuadre diario', () => {
    const f = filasCuadreDiario(COMPANIAS_INICIALES, [base(0, 63)])
    expect(f.conCancelados).toEqual([])
    expect(f.conCanceladosDebito.map((c) => c.id)).toEqual(['moneygram'])
  })

  it('la comprobación de bolsas solo muestra la diferencia del turno', () => {
    const c = comprobarBolsas(COMPANIAS_INICIALES, [base(0, 63)], undefined)
    expect(c.porTurnos).toBe(1.97)
    expect(c.resto).toBe(0)
  })
})

describe('unirTurnos', () => {
  it('vale el turno más nuevo, agrega los que faltan y ordena por fecha', () => {
    const t = (id: string, fecha: string, notas = '') => ({ id, fecha, notas }) as unknown as Turno
    const r = unirTurnos([t('a', '2026-12-01'), t('b', '2026-12-29')], [t('a', '2026-12-01', 'corregido'), t('c', '2026-12-10')])
    expect(r.map((x) => x.id)).toEqual(['a', 'c', 'b'])
    expect(r[0].notas).toBe('corregido')
  })
})

describe('cerrar el día', () => {
  const cs = COMPANIAS_INICIALES
  const t = (o: Partial<Turno> = {}) =>
    turno({ estado: 'cerrado', efectivoContado: 100, lineas: { ria: { recibos: 100, debitos: 0, cancelados: 0 } }, ...o })
  const dolar = (n: number) => `$${n}`
  const base: ResumenDia = { fecha: '2026-12-29', out: {}, deposito: 0, bolsas: [] }
  const bolsa: Bolsa = { id: 'b', companiaId: 'ria', cash: 90, cashManual: true, numero: '1', contadoPor: '', verificado: true, notas: '', registrada: '7:00' }
  const completo: ResumenDia = { ...base, out: { ria: 90 }, deposito: 10, depositoRegistrado: '7:00', bolsas: [bolsa] }

  it('completo: no falta nada', () => {
    expect(pendientesDia(cs, [t()], completo, dolar)).toEqual({ errores: [], avisos: [] })
  })
  it('con un turno abierto no deja cerrar', () => {
    expect(pendientesDia(cs, [t({ estado: 'abierto' })], completo, dolar).errores).toHaveLength(1)
  })
  it('avisa de OUT, bolsas y depósito', () => {
    expect(pendientesDia(cs, [t()], base, dolar).avisos.join(' ')).toMatch(/Sin OUT: Ria.*Falta escribir el Depósito/)
    const r = pendientesDia(cs, [t()], { ...completo, bolsas: [], deposito: 12, depositoRegistrado: '' }, dolar).avisos.join(' ')
    expect(r).toMatch(/Bolsas sin registrar: Ria/)
    expect(r).toMatch(/\$12\) es distinto al Valor Real \(\$10/)
    expect(r).toMatch(/sin registrar\.$/)
  })
  it('detecta turnos nuevos después del cierre', () => {
    const cerrado = { ...completo, cerrado: { en: 1, recibos: 100 } }
    expect(cambioTrasCierre(cerrado, [t()])).toBe(false)
    expect(cambioTrasCierre(cerrado, [t(), t({ id: 'x' })])).toBe(true)
    expect(cambioTrasCierre(completo, [t(), t()])).toBe(false)
  })
})

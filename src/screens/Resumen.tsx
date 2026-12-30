import { useState, type ReactNode } from 'react'
import { sumaLinea, bolsaManual, comprobarBolsas, explicarDiferencia, bolsasDelDia, cashBolsa, cashBolsaCalculado, columnasCuadre, companiasVisibles, filasCuadreDiario, cuadreTurno, debitoTiendaDia, depositoCalculado, estadoCuadre, ETIQUETA_ESTADO, filasDia, totalesDia } from '../calc'
import type { CampoMonto, ComprobacionBolsas, FilaDia } from '../calc'
import { AVISO_MONTO_MAL, hayMontoMal, MoneyInput } from '../MoneyInput'
import { horaActual, hoy, nuevoId, r2, usd } from '../money'
import { descargarCierreExcel } from '../excel'
import { descargarCSV } from '../store'
import { CerrarDia } from './CerrarDia'
import { useDia } from '../useDia'
import type { Bolsa, Compania, Datos, ResumenDia, Turno } from '../types'

interface Props {
  datos: Datos
  actualizar: (fn: (d: Datos) => Datos) => void
  vista: 'cuadre' | 'dia'
  /** Día con el que abre (viene del Panel); si no, hoy. */
  fechaInicial?: string | null
  /** Días que ya están cargados. */
  dias: string[]
  verDia: (dia: string | null) => void
  /** Para ir a cerrar los turnos abiertos. */
  irAbiertos?: () => void
  guardarComprobado: (r: ResumenDia) => Promise<void>
  /** Al cerrar el día: volver al Panel de ese día. */
  onDiaCerrado: (fecha: string) => void
}

interface Columna {
  id: string
  nombre: string
  horario: string
  turnos: Turno[]
}

export function Resumen({ datos, actualizar, vista, fechaInicial, irAbiertos, dias, verDia, guardarComprobado, onDiaCerrado }: Props) {
  const [fecha, setFecha] = useState(fechaInicial ?? hoy())
  const listo = useDia(fecha, dias, verDia)
  const [exportando, setExportando] = useState(false)

  // Hasta que el día esté cargado no se muestra ni se deja escribir nada.
  const turnos = listo ? datos.turnos.filter((t) => t.fecha === fecha) : []
  const abiertos = turnos.filter((t) => t.estado === 'abierto')
  const resumen: ResumenDia = datos.resumenes[fecha] ?? { fecha, out: {}, deposito: 0, bolsas: [] }

  const guardarResumen = (cambio: Partial<ResumenDia>) =>
    actualizar((d) => ({ ...d, resumenes: { ...d.resumenes, [fecha]: { ...resumen, ...cambio } } }))

  return (
    <div className="card">
      <div className="turno-head no-print">
        <h2>{vista === 'cuadre' ? 'Cuadre diario' : 'Resumen DIA (IN / OUT / PROFIT)'}</h2>
        <label>
          Fecha <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        </label>
        <div className="acciones-head">
          <button
            className="primary"
            disabled={turnos.length === 0 || abiertos.length > 0 || exportando}
            title={abiertos.length > 0 ? 'Cierre primero los turnos abiertos' : undefined}
            onClick={async () => {
              setExportando(true)
              try {
                await descargarCierreExcel(datos, fecha)
              } catch (e) {
                window.alert(`No se pudo crear el Excel: ${e instanceof Error ? e.message : 'error'}`)
              } finally {
                setExportando(false)
              }
            }}
          >
            {exportando ? 'Creando Excel…' : 'Exportar Excel del cierre'}
          </button>
          <button onClick={() => window.print()}>Imprimir</button>
        </div>
      </div>

      {abiertos.length > 0 && vista === 'dia' && (
        <p className="aviso">
          Hay {abiertos.length} turno(s) abierto(s) este día. El resumen cambia hasta que se cierren.
        </p>
      )}
      {!listo && <p className="muted">Cargando el día {fecha}…</p>}
      {listo && turnos.length === 0 && <p className="muted">No hay turnos para {fecha}.</p>}

      {turnos.length > 0 && vista === 'cuadre' && <TurnosDelDia datos={datos} turnos={turnos} />}
      {abiertos.length > 0 && vista === 'cuadre' && (
        <div className="aviso bloqueo no-print">
          <p>
            <b>
              Hay {abiertos.length} turno(s) abierto(s) este día. Para hacer el cuadre diario hay que cerrar todos los
              turnos.
            </b>
          </p>
          {irAbiertos && (
            <button className="primary" onClick={irAbiertos}>
              Ir a cerrar los turnos abiertos
            </button>
          )}
        </div>
      )}
      {turnos.length > 0 && abiertos.length === 0 && vista === 'cuadre' && (
        <VistaCuadre datos={datos} fecha={fecha} turnos={turnos} />
      )}
      {turnos.length > 0 && vista === 'dia' && (
        <VistaDia key={fecha} datos={datos} fecha={fecha} turnos={turnos} resumen={resumen} guardar={guardarResumen}>
          <CerrarDia
            key={fecha}
            companias={companiasVisibles(datos.companias, turnos, resumen)}
            turnos={turnos}
            resumen={resumen}
            guardarComprobado={guardarComprobado}
            onCerrado={() => onDiaCerrado(fecha)}
          />
        </VistaDia>
      )}
    </div>
  )
}

/** Registrar deja el monto fijo: no se permite con un monto sin entender en la pantalla. */
const sinMontoMal = (f: () => void) => (hayMontoMal() ? window.alert(AVISO_MONTO_MAL) : f())

interface FilaCuadre {
  etiqueta: string
  vals: number[]
  total: number
}

function Fila({ f, clase }: { f: FilaCuadre; clase?: string }) {
  return (
    <tr className={clase}>
      <td>{f.etiqueta}</td>
      {f.vals.map((v, i) => (
        <td key={i} className="num">
          {v ? usd(v) : ''}
        </td>
      ))}
      <td className="num">{usd(f.total)}</td>
    </tr>
  )
}

interface TablaDiaProps {
  titulo: string
  filas: FilaDia[]
  t: ReturnType<typeof totalesDia>
  setOut: (id: string, v: number) => void
  setObservacion: (id: string, v: string) => void
}

function TablaDia({ titulo, filas, t, setOut, setObservacion }: TablaDiaProps) {
  return (
    <table className="grid reporte dia">
      <thead>
        <tr>
          <th>{titulo}</th>
          <th>IN</th>
          <th>OUT</th>
          <th>PROFIT</th>
          <th>Observaciones</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.compania.id}>
            <td>{f.compania.nombre}</td>
            <td className="num">{usd(f.in)}</td>
            <td>
              <MoneyInput label={`OUT ${f.compania.nombre}`} value={f.out} onChange={(v) => setOut(f.compania.id, v)} />
            </td>
            <td className="num">{usd(f.profit)}</td>
            <td className="obs">
              <input
                className="no-print"
                aria-label={`Observaciones ${f.compania.nombre}`}
                value={f.observacion}
                onChange={(e) => setObservacion(f.compania.id, e.target.value)}
              />
              {/* Al imprimir sale el texto completo, no cortado por la casilla. */}
              <span className="solo-print">{f.observacion}</span>
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th>TOTAL</th>
          <th className="num">{usd(t.in)}</th>
          <th className="num">{usd(t.out)}</th>
          <th className="num">{usd(t.profit)}</th>
          <th></th>
        </tr>
      </tfoot>
    </table>
  )
}

/** Una columna por turno (si una operadora hizo dos turnos, salen separados). */
function columnasPorTurno(datos: Datos, turnos: Turno[]): Columna[] {
  return columnasCuadre(datos.operadoras, turnos).map((c) => ({
    id: c.id,
    nombre: c.nombre,
    horario: c.horario,
    turnos: [c.turno],
  }))
}

/** Lista de los turnos del día: quién, horario, estado y resultado. */
function TurnosDelDia({ datos, turnos }: { datos: Datos; turnos: Turno[] }) {
  const cols = columnasCuadre(datos.operadoras, turnos)
  return (
    <table className="grid turnos-dia no-print">
      <thead>
        <tr>
          <th>Turno</th>
          <th>Horario</th>
          <th>Estado</th>
          <th>Resultado</th>
        </tr>
      </thead>
      <tbody>
        {cols.map((c) => {
          const abierto = c.turno.estado === 'abierto'
          const d = cuadreTurno(c.turno).diferencia
          const e = estadoCuadre(d)
          return (
            <tr key={c.id} className={abierto ? 'abierto' : undefined}>
              <td>{c.nombre}</td>
              <td>{c.horario}</td>
              <td>{abierto ? '🟡 Abierto' : '✅ Cerrado'}</td>
              <td className={abierto ? 'muted' : `num estado ${e}`}>
                {abierto ? 'Falta cerrar' : `${ETIQUETA_ESTADO[e]} ${usd(Math.abs(d))}`}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function VistaCuadre({ datos, fecha, turnos }: { datos: Datos; fecha: string; turnos: Turno[] }) {
  const cols = columnasPorTurno(datos, turnos)
  const [todas, setTodas] = useState(false)
  const { companias, conDebitos, conCancelados, conCanceladosDebito, conEntregas, ocultas } = filasCuadreDiario(datos.companias, turnos, todas)
  const completo = filasCuadreDiario(datos.companias, turnos, true)
  const hayCeros =
    ocultas > 0 || completo.conDebitos.length !== conDebitos.length || completo.conCancelados.length !== conCancelados.length

  const cuadres = cols.map((col) => {
    const cs = col.turnos.map(cuadreTurno)
    const s = (k: 'totalRecibos' | 'cash' | 'debitoTienda' | 'entregado' | 'diferencia') => r2(cs.reduce((a, c) => a + c[k], 0))
    return { recibos: s('totalRecibos'), cash: s('cash'), tienda: s('debitoTienda'), entregado: s('entregado'), diferencia: s('diferencia') }
  })
  const total = (k: keyof (typeof cuadres)[number]) => r2(cuadres.reduce((a, c) => a + c[k], 0))

  const filaCompania = (c: Compania, campo: CampoMonto, etiqueta: string) => {
    const vals = cols.map((col) => sumaLinea(col.turnos, c.id, campo))
    return { etiqueta, vals, total: r2(vals.reduce((a, b) => a + b, 0)) }
  }

  const recibos = companias.map((c) => filaCompania(c, 'recibos', c.nombre))
  const debitos = conDebitos.map((c) => filaCompania(c, 'debitos', `Débitos ${c.nombre}`))
  const hayTienda = todas || cuadres.some((c) => c.tienda !== 0)
  const tienda = hayTienda ? [{ etiqueta: 'Débito de tienda', vals: cuadres.map((c) => c.tienda), total: total('tienda') }] : []
  const cancelados = [
    ...conCancelados.map((c) => filaCompania(c, 'canceladosCash', `Cancelados ${c.nombre}`)),
    ...conCanceladosDebito.map((c) => filaCompania(c, 'canceladosDebito', `Cancelados ${c.nombre} (débito, no se resta)`)),
  ]
  const entregas = conEntregas.map((c) => filaCompania(c, 'entregas', `Entregas ${c.nombre}`))

  const exportar = () => {
    const head = ['Concepto', ...cols.map((c) => `${c.nombre} (${c.horario})`), 'Total']
    const fila = (f: { etiqueta: string; vals: number[]; total: number }) => [f.etiqueta, ...f.vals, f.total]
    descargarCSV(`cuadre-diario-${fecha}.csv`, [
      head,
      ...recibos.map(fila),
      ['TOTAL RECIBOS', ...cuadres.map((c) => c.recibos), total('recibos')],
      ['CASH', ...cuadres.map((c) => c.cash), total('cash')],
      ...debitos.map(fila),
      ...tienda.map(fila),
      ...cancelados.map(fila),
      ...entregas.map(fila),
      ['ENTREGADO', ...cuadres.map((c) => c.entregado), total('entregado')],
      ['DIFERENCIA (+ sobrante / − faltante)', ...cuadres.map((c) => c.diferencia), total('diferencia')],
    ])
  }

  return (
    <>
      <h3 className="print-title">CUADRE DIARIO · {fecha}</h3>
      {(hayCeros || todas) && (
        <p className="hint no-print">
          {todas
            ? 'Se ven todas las compañías y filas, también las que están en cero.'
            : `No se muestran las compañías sin operaciones ni las filas en cero${ocultas > 0 ? ` (${ocultas} compañía${ocultas === 1 ? '' : 's'} sin operaciones)` : ''}.`}{' '}
          <button className="link" onClick={() => setTodas(!todas)}>
            {todas ? 'Ocultar las que están en cero' : 'Mostrar todas'}
          </button>
        </p>
      )}
      <table className="grid reporte">
        <thead>
          <tr>
            <th>Compañía</th>
            {cols.map((c) => (
              <th key={c.id} title={c.horario}>
                {c.nombre}
                <small className="horario">{c.horario}</small>
              </th>
            ))}
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {recibos.map((f) => (
            <Fila key={f.etiqueta} f={f} />
          ))}
          <tr className="sub">
            <td>TOTAL RECIBOS</td>
            {cuadres.map((c, i) => (
              <td key={i} className="num">
                {usd(c.recibos)}
              </td>
            ))}
            <td className="num">{usd(total('recibos'))}</td>
          </tr>
          <tr className="sep">
            <td>CASH</td>
            {cuadres.map((c, i) => (
              <td key={i} className="num">
                {usd(c.cash)}
              </td>
            ))}
            <td className="num">{usd(total('cash'))}</td>
          </tr>
          {[...debitos, ...tienda].map((f) => (
            <Fila key={f.etiqueta} f={f} clase="deb" />
          ))}
          {cancelados.map((f) => (
            <Fila key={f.etiqueta} f={f} />
          ))}
          {entregas.map((f) => (
            <Fila key={f.etiqueta} f={f} />
          ))}
          <tr className="sub">
            <td>ENTREGADO</td>
            {cuadres.map((c, i) => (
              <td key={i} className="num">
                {usd(c.entregado)}
              </td>
            ))}
            <td className="num">{usd(total('entregado'))}</td>
          </tr>
          <tr className="sub">
            <td>SOBRANTE / FALTANTE</td>
            {cuadres.map((c, i) => {
              const e = estadoCuadre(c.diferencia)
              return (
                <td key={i} className={`num estado ${e}`}>
                  {ETIQUETA_ESTADO[e]} {usd(Math.abs(c.diferencia))}
                </td>
              )
            })}
            <td className={`num estado ${estadoCuadre(total('diferencia'))}`}>{usd(total('diferencia'))}</td>
          </tr>
        </tbody>
      </table>
      <div className="acciones no-print">
        <button onClick={exportar}>Exportar CSV</button>
      </div>
    </>
  )
}

interface VistaDiaProps {
  datos: Datos
  fecha: string
  turnos: Turno[]
  resumen: ResumenDia
  guardar: (c: Partial<ResumenDia>) => void
  /** Cierre del día, al lado de la comprobación. */
  children: ReactNode
}

function VistaDia({ datos, fecha, turnos, resumen, guardar, children }: VistaDiaProps) {
  const companias = companiasVisibles(datos.companias, turnos, resumen)
  const filas = filasDia(companias, turnos, resumen)
  const envios = filas.filter((f) => f.compania.tipo === 'envio')
  const otros = filas.filter((f) => f.compania.tipo === 'servicio')
  const tE = totalesDia(envios)
  const tO = totalesDia(otros)
  const ganancia = r2(tE.profit + tO.profit) // = gananciaBodegon(), la misma del Panel de hoy

  const depCalc = depositoCalculado(datos.companias, turnos, resumen)

  const setOut = (id: string, v: number) => guardar({ out: { ...resumen.out, [id]: v } })
  const setObservacion = (id: string, v: string) => guardar({ observaciones: { ...resumen.observaciones, [id]: v } })
  const bolsas = bolsasDelDia(companias, turnos, resumen)
  const esGuardada = (b: Bolsa) => resumen.bolsas.some((x) => x.id === b.id)
  const setBolsas = (lista: Bolsa[]) => guardar({ bolsas: lista })
  // Al tocar una fila puesta sola, se guarda como bolsa nueva.
  const cambiarBolsa = (id: string, cambio: Partial<Bolsa>) => {
    if (resumen.bolsas.some((b) => b.id === id))
      setBolsas(resumen.bolsas.map((b) => (b.id === id ? { ...b, ...cambio } : b)))
    else {
      const auto = bolsas.find((b) => b.id === id)
      if (auto) setBolsas([...resumen.bolsas, { ...auto, id: nuevoId(), ...cambio }])
    }
  }

  const comp = comprobarBolsas(companias, turnos, resumen)

  const exportar = () => {
    const fila = (f: FilaDia) => [f.compania.nombre, f.in, f.out, f.profit, f.observacion]
    descargarCSV(`dia-${fecha}.csv`, [
      ['Compañía', 'IN', 'OUT', 'PROFIT', 'Observaciones'],
      ...envios.map(fila),
      ['TOTAL ENVÍOS', tE.in, tE.out, tE.profit],
      ...otros.map(fila),
      ['TOTAL OTROS', tO.in, tO.out, tO.profit],
      ['GANANCIA BODEGÓN', '', '', ganancia],
      ['DEPÓSITO DEL BODEGÓN (VALOR REAL)', '', '', depCalc.total],
      ['DEPÓSITO DEL BODEGÓN', '', '', resumen.deposito, resumen.depositoNumero ?? '', resumen.depositoRegistrado ? `Registrado ${resumen.depositoRegistrado}` : 'Sin registrar', resumen.depositoNota ?? ''],
      ['DÉBITO DE TIENDA', '', '', debitoTiendaDia(turnos)],
      [],
      ['Bolsa: compañía', 'Cash', '# bolsa', 'Contó', 'Verificado', 'Notas', 'Registrada'],
      ...bolsas.map((b) => [
        datos.companias.find((c) => c.id === b.companiaId)?.nombre ?? '',
        cashBolsa(b, turnos, resumen),
        b.numero,
        b.contadoPor,
        b.verificado ? 'Sí' : 'No',
        b.notas,
        b.registrada ?? 'Sin registrar',
      ]),
      [],
      ['COMPROBACIÓN DE BOLSAS', ''],
      ['Efectivo del día (turnos cerrados)', comp.efectivo],
      ...(comp.debitoTienda ? [['  Incluye débito de tienda', comp.debitoTienda]] : []),
      ...(comp.debitoNegativo ? [['  Ya restado el débito en negativo', comp.debitoNegativo]] : []),
      ['Total bolsas', comp.totalBolsas],
      ['Queda después de las bolsas', comp.queda],
      ['Lo que debería quedar (Ganancia Bodegón)', comp.deberia],
      ['Diferencia', comp.diferencia],
      ...explicarDiferencia(comp, usd).map((f) => [f]),
    ])
  }

  return (
    <>
      <h3 className="print-title">DIA · {fecha}</h3>
      {resumen.cerrado && (
        <p className="aviso no-print">Este día está cerrado. Para corregir algo, pulse "Reabrir día" abajo.</p>
      )}
      <fieldset className="fijo" disabled={!!resumen.cerrado}>
        <p className="hint no-print">IN = Total (cash + débito) de cada compañía en los turnos. Escriba el OUT de cada portal; PROFIT = IN − OUT.</p>
        <TablaDia titulo="Compañía" filas={envios} t={tE} setOut={setOut} setObservacion={setObservacion} />
        <TablaDia titulo="Otros" filas={otros} t={tO} setOut={setOut} setObservacion={setObservacion} />

        <dl className="resultado">
          <div className="estado sobrante">
            <dt>Ganancia Bodegón</dt>
            <dd>{usd(ganancia)}</dd>
          </div>
          <div className="caja-deposito">
            <dt>
              Depósito del Bodegón
              <br />
              (Valor Real)
            </dt>
            <dd>{usd(depCalc.total)}</dd>
            <dd className="nota-deposito">
              Ganancia Bodegón {usd(depCalc.ganancia)} + OUT de Otros {usd(depCalc.outOtros)} = {usd(depCalc.total)}. El dinero
              de Otros no va en bolsas, por eso se deposita aquí. Es final cuando estén escritos todos los OUT.
            </dd>
          </div>
        </dl>
        <dl className="resultado">
          <div className={resumen.depositoRegistrado ? 'registrado' : undefined}>
            <dt>Depósito del Bodegón</dt>
            <dd className="deposito">
              <MoneyInput
                label="Depósito del Bodegón"
                value={resumen.deposito}
                disabled={!!resumen.depositoRegistrado}
                onChange={(v) => guardar({ deposito: v })}
              />
              <input
                className="recibo"
                placeholder="# recibo"
                aria-label="# recibo del depósito"
                value={resumen.depositoNumero ?? ''}
                disabled={!!resumen.depositoRegistrado}
                onChange={(e) => guardar({ depositoNumero: e.target.value })}
              />
              <input
                className="nota"
                placeholder="Nota"
                aria-label="Nota del depósito"
                value={resumen.depositoNota ?? ''}
                disabled={!!resumen.depositoRegistrado}
                onChange={(e) => guardar({ depositoNota: e.target.value })}
              />
            </dd>
            <dd className="no-print registro">
              {resumen.depositoRegistrado ? (
                <>
                  ✅ Registrado {resumen.depositoRegistrado}{' '}
                  <button className="link" onClick={() => guardar({ depositoRegistrado: '' })}>
                    Corregir
                  </button>
                </>
              ) : (
                <button className="primary" disabled={!resumen.deposito} onClick={() => sinMontoMal(() => guardar({ depositoRegistrado: horaActual() }))}>
                  Registrar depósito
                </button>
              )}
            </dd>
          </div>
        </dl>

        <h3>Bolsas de efectivo</h3>
        <p className="hint no-print">
          Cada compañía con OUT sale sola con su bolsa. El cash es OUT de la compañía − débito del día (el que se ve en el turno; si da negativo no se resta); si lo cambia a
          mano, se queda lo que escribió. Al cerrar cada bolsa, pulse "Registrar": queda guardada con la hora y no se puede cambiar (use "Corregir" si hubo un error). Use "Agregar bolsa" si una compañía lleva más de una bolsa.
        </p>
        <table className="grid reporte bolsas">
          <thead>
            <tr>
              <th>Compañía</th>
              <th>Cash</th>
              <th># bolsa</th>
              <th>Contó</th>
              <th>Verificado</th>
              <th>Notas</th>
              <th>Registro</th>
            </tr>
          </thead>
          <tbody>
            {bolsas.map((b) => (
              <tr key={b.id} className={b.registrada ? 'registrada' : undefined}>
                <td>
                  <select value={b.companiaId} disabled={!!b.registrada} onChange={(e) => cambiarBolsa(b.id, { companiaId: e.target.value })}>
                    {companias.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <MoneyInput
                    label={`Cash bolsa ${datos.companias.find((c) => c.id === b.companiaId)?.nombre ?? ''}`}
                    value={cashBolsa(b, turnos, resumen)}
                    disabled={!!b.registrada}
                    onChange={(v) => cambiarBolsa(b.id, { cash: v, cashManual: true })}
                  />
                  {(() => {
                    const calc = cashBolsaCalculado(b.companiaId, turnos, resumen)
                    if (b.registrada) return null
                    if (!bolsaManual(b)) return <small className="muted bolsa-calc">OUT − débitos</small>
                    if (b.cash === calc) return null
                    return (
                      <button
                        className="link bolsa-calc no-print"
                        title="Volver a usar OUT − débitos de la compañía"
                        onClick={() => cambiarBolsa(b.id, { cash: 0, cashManual: false })}
                      >
                        Usar calculado {usd(calc)}
                      </button>
                    )
                  })()}
                </td>
                <td>
                  <input value={b.numero} disabled={!!b.registrada} onChange={(e) => cambiarBolsa(b.id, { numero: e.target.value })} />
                </td>
                <td>
                  <input value={b.contadoPor} disabled={!!b.registrada} onChange={(e) => cambiarBolsa(b.id, { contadoPor: e.target.value })} />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={b.verificado}
                    disabled={!!b.registrada}
                    onChange={(e) => cambiarBolsa(b.id, { verificado: e.target.checked })}
                  />
                </td>
                <td>
                  <input value={b.notas} disabled={!!b.registrada} onChange={(e) => cambiarBolsa(b.id, { notas: e.target.value })} />
                </td>
                <td className="registro">
                  {b.registrada ? (
                    <>
                      ✅ {b.registrada}
                      <button className="link no-print" onClick={() => cambiarBolsa(b.id, { registrada: '' })}>
                        Corregir
                      </button>
                    </>
                  ) : (
                    <span className="no-print">
                      <button
                        className="primary"
                        disabled={!cashBolsa(b, turnos, resumen)}
                        title="Guarda la bolsa con la hora y la deja fija"
                        // Se guarda el cash que se ve, para que no cambie si después cambia el OUT.
                        onClick={() =>
                          sinMontoMal(() => cambiarBolsa(b.id, { cash: cashBolsa(b, turnos, resumen), cashManual: true, registrada: horaActual() }))
                        }
                      >
                        Registrar
                      </button>
                      {esGuardada(b) && (resumen.bolsas.filter((x) => x.companiaId === b.companiaId).length > 1 || cashBolsaCalculado(b.companiaId, turnos, resumen) === 0) && (
                        <button className="link" title="Quitar esta bolsa de más" onClick={() => setBolsas(resumen.bolsas.filter((x) => x.id !== b.id))}>
                          Quitar
                        </button>
                      )}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </fieldset>
      <div className="acciones no-print">
        <button
          disabled={!!resumen.cerrado}
          onClick={() =>
            setBolsas([
              ...resumen.bolsas,
              {
                id: nuevoId(),
                // La primera compañía que aún no tiene fila; si todas tienen, la primera.
                companiaId: companias.find((c) => !bolsas.some((x) => x.companiaId === c.id))?.id ?? companias[0]?.id ?? '',
                cash: 0,
                cashManual: false,
                numero: '', contadoPor: '', verificado: false, notas: '' },
            ])
          }
        >
          Agregar bolsa
        </button>
        <button onClick={exportar}>Exportar CSV</button>
      </div>

      <div className="pie-dia">
        <Comprobacion c={comp} />
        {children}
      </div>
    </>
  )
}

const claseDif = (d: number) => (Math.abs(d) < 0.005 ? 'cuadra' : 'no-cuadra')

function Comprobacion({ c }: { c: ComprobacionBolsas }) {
  const frases = explicarDiferencia(c, usd)
  return (
    <section className="comprobacion">
      <h3>Comprobación de las bolsas</h3>
      {c.incompleta && (
        <p className="aviso">Hay turnos abiertos. La comprobación usa solo los turnos cerrados y es final cuando se cierren todos.</p>
      )}
      <table className="grid reporte comprobacion-tabla">
        <tbody>
          <tr>
            <td>
              Efectivo del día (todos los turnos cerrados)
              {c.debitoTienda !== 0 && <small className="muted detalle">Incluye {usd(c.debitoTienda)} de débito de tienda</small>}
              {c.debitoNegativo !== 0 && <small className="muted detalle">Ya restados {usd(c.debitoNegativo)} de débito en negativo (cancelados)</small>}
            </td>
            <td className="num">{usd(c.efectivo)}</td>
          </tr>
          <tr>
            <td>− Total de las bolsas</td>
            <td className="num">{usd(c.totalBolsas)}</td>
          </tr>
          <tr className="sub">
            <td>Queda después de las bolsas</td>
            <td className="num">{usd(c.queda)}</td>
          </tr>
          <tr>
            <td>
              Lo que debería quedar
              <small className="muted detalle">Ganancia Bodegón (IN − OUT)</small>
            </td>
            <td className="num">{usd(c.deberia)}</td>
          </tr>
          <tr className={`sub ${claseDif(c.diferencia)}`}>
            <td>Diferencia</td>
            <td className="num">
              {Math.abs(c.diferencia) < 0.005 ? '✅ Cuadra' : `❌ ${c.diferencia > 0 ? 'Sobran' : 'Faltan'} ${usd(Math.abs(c.diferencia))}`}
            </td>
          </tr>
        </tbody>
      </table>
      {frases.length > 0 && (
        <ul className="explica">
          {frases.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

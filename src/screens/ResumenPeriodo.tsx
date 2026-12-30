import { useEffect, useMemo, useState } from 'react'
import { totalesDia, type FilaDia } from '../calc'
import { descargarPeriodoExcel } from '../excel'
import { hoy, usd } from '../money'
import {
  esAnio,
  esSemana,
  limitesPeriodo,
  lunesDe,
  MESES,
  nombreDia,
  nombrePeriodo,
  PRIMER_ANIO,
  resumenPeriodo,
  sumarDias,
  textoEstado,
  type DiaPeriodo,
  type MesPeriodo,
  type ResumenPeriodo as Resultado,
} from '../periodo'
import type { Datos } from '../types'

interface Props {
  /** Año, mes o semana que se ve (ver periodo.ts); de ahí sale qué resumen es. */
  periodo: string
  onPeriodo: (periodo: string) => void
  leerPeriodo: (desde: string, hasta: string) => Promise<Datos>
  irMes: (mes: string) => void
  irDia: (fecha: string) => void
}

/** Resumen de una semana, de un mes o de un año. Lee la nube al entrar, al cambiar de periodo y con "Actualizar"; no se refresca solo. */
export function ResumenPeriodo({ periodo, onPeriodo, leerPeriodo, irMes, irDia }: Props) {
  const [leido, setLeido] = useState<{ periodo: string; datos: Datos } | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  const [exportando, setExportando] = useState(false)

  useEffect(() => {
    let vivo = true
    const { desde, hasta } = limitesPeriodo(periodo)
    leerPeriodo(desde, hasta)
      .then((datos) => vivo && setLeido({ periodo, datos }))
      .catch(() => vivo && setError('No se pudo leer el resumen. Revise la conexión.'))
    return () => {
      vivo = false
    }
  }, [periodo, leerPeriodo, intento])

  const releer = () => {
    setLeido(null)
    setError('')
    setIntento((n) => n + 1)
  }
  const cambiar = (p: string) => {
    setError('')
    onPeriodo(p)
  }

  const r = useMemo(() => (leido?.periodo === periodo ? resumenPeriodo(leido.datos, periodo, hoy()) : null), [leido, periodo])
  const hayDatos = !!r && r.dias.some((d) => d.estado !== 'sin-turnos')

  return (
    <div className="card">
      <div className="turno-head no-print">
        <Selector periodo={periodo} onPeriodo={cambiar} />
        <div className="acciones-head">
          <button
            className="primary"
            disabled={!hayDatos || exportando}
            onClick={async () => {
              setExportando(true)
              try {
                await descargarPeriodoExcel(r!)
              } catch (e) {
                window.alert(`No se pudo crear el Excel: ${e instanceof Error ? e.message : 'error'}`)
              } finally {
                setExportando(false)
              }
            }}
          >
            {exportando ? 'Creando Excel…' : `Exportar Excel ${esSemana(periodo) ? 'de la semana' : esAnio(periodo) ? 'del año' : 'del mes'}`}
          </button>
          <button onClick={() => window.print()}>Imprimir</button>
          <button disabled={!r && !error} onClick={releer}>
            Actualizar
          </button>
        </div>
      </div>
      <h3 className="print-title">RESUMEN · {nombrePeriodo(periodo)}</h3>
      {error && <p className="error">{error}</p>}
      {!r && !error && <p className="muted">Cargando {nombrePeriodo(periodo)}…</p>}
      {r && !hayDatos && <p className="muted">No hay turnos en {esSemana(periodo) ? 'esta semana' : nombrePeriodo(periodo)}.</p>}
      {r && hayDatos && <Contenido r={r} irMes={irMes} irDia={irDia} />}
    </div>
  )
}

function Selector({ periodo, onPeriodo }: Pick<Props, 'periodo' | 'onPeriodo'>) {
  const semana = esSemana(periodo)
  const anual = esAnio(periodo)
  // Nunca se pasa del periodo actual ni del primer año.
  const actual = semana ? lunesDe(hoy()) : hoy().slice(0, periodo.length)
  const primero = semana ? lunesDe(`${PRIMER_ANIO}-01-01`) : `${PRIMER_ANIO}-01`.slice(0, periodo.length)
  const poner = (p: string) => onPeriodo(p > actual ? actual : p < primero ? primero : p)
  const anio = Number(periodo.slice(0, 4))
  const mes = Number(periodo.slice(5, 7))
  const texto = (y: number, n: number) => `${y}-${String(n).padStart(2, '0')}`
  const mover = (paso: 1 | -1) => {
    if (semana) poner(sumarDias(periodo, 7 * paso))
    else if (anual) poner(String(anio + paso))
    else poner(mes + paso < 1 ? texto(anio - 1, 12) : mes + paso > 12 ? texto(anio + 1, 1) : texto(anio, mes + paso))
  }
  const que = semana ? 'Semana' : anual ? 'Año' : 'Mes'
  const anios = Array.from({ length: Number(actual.slice(0, 4)) - PRIMER_ANIO + 1 }, (_, i) => PRIMER_ANIO + i)
  return (
    <div className="elegir-periodo">
      <button aria-label={`${que} anterior`} disabled={periodo <= primero} onClick={() => mover(-1)}>
        ◀
      </button>
      {semana && (
        <input
          type="date"
          aria-label="Un día de la semana"
          title="Escoja cualquier día: se muestra su semana, de lunes a domingo"
          value={periodo}
          min={primero}
          max={hoy()}
          // Solo con el calendario: al escribir, el primer número ya cambiaría la semana.
          onKeyDown={(e) => e.key !== 'Tab' && e.preventDefault()}
          onClick={(e) => e.currentTarget.showPicker()}
          onChange={(e) => e.target.value && poner(lunesDe(e.target.value))}
        />
      )}
      {!semana && !anual && (
        <select aria-label="Mes" value={mes} onChange={(e) => poner(texto(anio, Number(e.target.value)))}>
          {MESES.map((nombre, i) => (
            <option key={nombre} value={i + 1} disabled={texto(anio, i + 1) > actual}>
              {nombre}
            </option>
          ))}
        </select>
      )}
      {!semana && (
        <select aria-label="Año" value={anio} onChange={(e) => poner(anual ? e.target.value : texto(Number(e.target.value), mes))}>
          {anios.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      )}
      <button aria-label={`${que} siguiente`} disabled={periodo >= actual} onClick={() => mover(1)}>
        ▶
      </button>
      {semana && <strong>{nombrePeriodo(periodo)}</strong>}
    </div>
  )
}

function Contenido({ r, irMes, irDia }: { r: Resultado } & Pick<Props, 'irMes' | 'irDia'>) {
  const t = r.total
  const sinOut = r.pendientes.filter((d) => d.sinOut.length).length
  return (
    <>
      {r.pendientes.length > 0 && (
        <p className="aviso">
          Hay {r.pendientes.length} día(s) sin cerrar{sinOut > 0 && `, ${sinOut} de ellos con OUT sin escribir`}. La ganancia no es final hasta
          que se cierren.
        </p>
      )}
      <dl className="resultado">
        <div className="estado sobrante">
          <dt>Ganancia Bodegón</dt>
          <dd>{usd(t.profit)}</dd>
        </div>
        <div>
          <dt>Debía depositarse (Valor Real)</dt>
          <dd>{usd(t.valorReal)}</dd>
        </div>
        <div>
          <dt>Depositado</dt>
          <dd>{usd(t.deposito)}</dd>
          {t.sinRegistrar !== 0 && <small className="error">{usd(t.sinRegistrar)} sin registrar</small>}
        </div>
      </dl>
      <div className="dos-tablas">
        <TablaCompanias titulo="Compañía" filas={r.envios} />
        <TablaCompanias titulo="Otros" filas={r.otros} />
      </div>
      {esAnio(r.periodo) ? <TablaMeses r={r} irMes={irMes} /> : <TablaDias r={r} irDia={irDia} />}
    </>
  )
}

function Monto({ v }: { v: number }) {
  return <td className={`num ${v < 0 ? 'negativo' : ''}`}>{usd(v)}</td>
}

function TablaCompanias({ titulo, filas }: { titulo: string; filas: FilaDia[] }) {
  if (!filas.length) return null
  const t = totalesDia(filas)
  return (
    <table className="grid reporte periodo">
      <thead>
        <tr>
          <th>{titulo}</th>
          <th>IN</th>
          <th>OUT</th>
          <th>PROFIT</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.compania.id}>
            <td>{f.compania.nombre}</td>
            <Monto v={f.in} />
            <Monto v={f.out} />
            <Monto v={f.profit} />
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th>TOTAL</th>
          <th className="num">{usd(t.in)}</th>
          <th className="num">{usd(t.out)}</th>
          <th className="num">{usd(t.profit)}</th>
        </tr>
      </tfoot>
    </table>
  )
}

function Celdas({ x }: { x: DiaPeriodo | MesPeriodo }) {
  return (
    <>
      <Monto v={x.in} />
      <Monto v={x.out} />
      <Monto v={x.profit} />
      <Monto v={x.valorReal} />
      <td className="num">
        {x.sinRegistrar !== 0 && <small className="sin-reg">{x.sinRegistrar === x.deposito ? 'sin registrar' : `${usd(x.sinRegistrar)} sin registrar`} </small>}
        {usd(x.deposito)}
      </td>
    </>
  )
}

function Encabezado({ primero, ultimo }: { primero: string; ultimo: string }) {
  return (
    <thead>
      <tr>
        <th>{primero}</th>
        <th>IN</th>
        <th>OUT</th>
        <th>Ganancia</th>
        <th>Valor Real</th>
        <th>Depositado</th>
        <th className="izq">{ultimo}</th>
      </tr>
    </thead>
  )
}

function Totales({ t, ultimo }: { t: Resultado['total']; ultimo: string }) {
  return (
    <tfoot>
      <tr>
        <th>TOTAL</th>
        {[t.in, t.out, t.profit, t.valorReal, t.deposito].map((v, i) => (
          <th key={i} className="num">
            {usd(v)}
          </th>
        ))}
        <th>{ultimo}</th>
      </tr>
    </tfoot>
  )
}

const cerrados = (n: number, de: number) => `${n} de ${de} días cerrados`

function TablaDias({ r, irDia }: { r: Resultado; irDia: (fecha: string) => void }) {
  const conTurnos = r.dias.filter((d) => d.estado !== 'sin-turnos')
  return (
    <table className="grid reporte periodo">
      <Encabezado primero="Día" ultimo="Estado" />
      <tbody>
        {r.dias.map((d) =>
          d.estado === 'sin-turnos' ? (
            <tr key={d.fecha} className="sin-turnos">
              <td>{nombreDia(d.fecha, esSemana(r.periodo))}</td>
              <td colSpan={5} />
              <td>Sin turnos</td>
            </tr>
          ) : (
            <tr key={d.fecha}>
              <td>
                <button className="link" title="Ver este día en DIA" onClick={() => irDia(d.fecha)}>
                  {nombreDia(d.fecha, esSemana(r.periodo))}
                </button>
              </td>
              <Celdas x={d} />
              <td className={d.estado === 'cerrado' ? 'bien' : 'falta'}>{textoEstado(d)}</td>
            </tr>
          ),
        )}
      </tbody>
      <Totales t={r.total} ultimo={cerrados(conTurnos.length - r.pendientes.length, conTurnos.length)} />
    </table>
  )
}

function TablaMeses({ r, irMes }: { r: Resultado; irMes: (mes: string) => void }) {
  const suma = (k: 'dias' | 'cerrados') => r.meses.reduce((a, m) => a + m[k], 0)
  return (
    <table className="grid reporte periodo">
      <Encabezado primero="Mes" ultimo="Días cerrados" />
      <tbody>
        {r.meses.map((m) => {
          const nombre = MESES[Number(m.mes.slice(5)) - 1]
          return m.dias === 0 ? (
            <tr key={m.mes} className="sin-turnos">
              <td>{nombre}</td>
              <td colSpan={5} />
              <td>Sin turnos</td>
            </tr>
          ) : (
            <tr key={m.mes}>
              <td>
                <button className="link" title="Ver este mes" onClick={() => irMes(m.mes)}>
                  {nombre}
                </button>
              </td>
              <Celdas x={m} />
              <td className={m.cerrados === m.dias ? 'bien' : 'falta'}>{cerrados(m.cerrados, m.dias)}</td>
            </tr>
          )
        })}
      </tbody>
      <Totales t={r.total} ultimo={cerrados(suma('cerrados'), suma('dias'))} />
    </table>
  )
}

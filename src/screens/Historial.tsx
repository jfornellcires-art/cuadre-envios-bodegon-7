import { useState } from 'react'
import { cuadreTurno, estadoCuadre, ETIQUETA_ESTADO } from '../calc'
import { usd } from '../money'
import type { Datos } from '../types'
import { TurnoEditor } from './TurnoEditor'

interface Props {
  datos: Datos
  actualizar: (fn: (d: Datos) => Datos) => void
  soloAbiertos?: boolean
  /** false = la operadora viendo sus propios turnos. */
  esAdmin?: boolean
  /** Mostrar solo los turnos de esta operadora ("Mis turnos"). */
  soloDe?: string
  /** Abre filtrado en este día (viene del Panel de otro día). */
  fechaInicial?: string | null
}

export function Historial({ datos, actualizar, soloAbiertos, esAdmin = true, soloDe, fechaInicial }: Props) {
  const [operadora, setOperadora] = useState('')
  const [desde, setDesde] = useState(fechaInicial ?? '')
  const [hasta, setHasta] = useState(fechaInicial ?? '')
  const [abiertoId, setAbiertoId] = useState<string | null>(null)

  const lista = datos.turnos
    .filter((t) => !soloAbiertos || t.estado === 'abierto')
    .filter((t) => !soloDe || t.operadoraId === soloDe)
    .filter((t) => !operadora || t.operadoraId === operadora)
    .filter((t) => !desde || t.fecha >= desde)
    .filter((t) => !hasta || t.fecha <= hasta)
    .slice()
    .reverse()

  const seleccionado = datos.turnos.find((t) => t.id === abiertoId)
  if (seleccionado)
    return (
      <>
        <button className="no-print" onClick={() => setAbiertoId(null)}>
          ← Volver al historial
        </button>
        <TurnoEditor datos={datos} turno={seleccionado} esAdmin={esAdmin} actualizar={actualizar} />
      </>
    )

  return (
    <div className="card">
      <h2>{soloAbiertos ? 'Turnos abiertos ahora' : soloDe ? 'Mis turnos' : 'Historial de turnos'}</h2>
      <div className="filtros">
        {!soloDe && (
          <label>
            Operadora
            <select value={operadora} onChange={(e) => setOperadora(e.target.value)}>
              <option value="">Todas</option>
              {datos.operadoras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Desde <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label>
          Hasta <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </label>
      </div>
      <table className="grid">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Operadora</th>
            <th>Horario</th>
            <th>Recibos</th>
            <th>Resultado</th>
            <th>Estado</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lista.map((t) => {
            const c = cuadreTurno(t)
            const e = estadoCuadre(c.diferencia)
            return (
              <tr key={t.id}>
                <td>{t.fecha}</td>
                <td>{datos.operadoras.find((o) => o.id === t.operadoraId)?.nombre ?? '¿?'}</td>
                <td>
                  {t.apertura}
                  {t.cierre ? ` – ${t.cierre}` : ''}
                </td>
                <td className="num">{usd(c.totalRecibos)}</td>
                <td className={`num estado ${e}`}>
                  {ETIQUETA_ESTADO[e]} {usd(Math.abs(c.diferencia))}
                </td>
                <td>{t.estado === 'abierto' ? 'Abierto' : 'Cerrado'}</td>
                <td>
                  <button onClick={() => setAbiertoId(t.id)}>Ver</button>
                </td>
              </tr>
            )
          })}
          {lista.length === 0 && (
            <tr>
              <td colSpan={7} className="muted">
                No hay turnos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

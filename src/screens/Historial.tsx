import { useEffect, useState } from 'react'
import { cuadreTurno, estadoCuadre, ETIQUETA_ESTADO, unirTurnos } from '../calc'
import { usd } from '../money'
import type { Datos, Turno } from '../types'
import { useDia } from '../useDia'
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
  /** Días que ya están cargados. */
  dias: string[]
  verDia: (dia: string | null) => void
  leerTodo: () => Promise<Datos>
}

export function Historial({ datos, actualizar, soloAbiertos, esAdmin = true, soloDe, fechaInicial, dias, verDia, leerTodo }: Props) {
  const [operadora, setOperadora] = useState('')
  const [desde, setDesde] = useState(fechaInicial ?? '')
  const [hasta, setHasta] = useState(fechaInicial ?? '')
  const [abiertoId, setAbiertoId] = useState<string | null>(null)
  // `datos` solo trae el día que se ve: la lista completa se lee una vez, al entrar.
  // Los turnos abiertos sí están siempre en `datos`.
  const [todos, setTodos] = useState<Turno[] | null>(null)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  useEffect(() => {
    if (soloAbiertos) return
    let vivo = true
    leerTodo()
      .then((d) => vivo && setTodos(d.turnos))
      .catch(() => vivo && setError('No se pudo leer el historial. Revise la conexión.'))
    return () => {
      vivo = false
    }
  }, [soloAbiertos, leerTodo, intento])

  // Lo que está en `datos` es más nuevo que la lista leída al entrar.
  const turnos = soloAbiertos ? datos.turnos : unirTurnos(todos ?? [], datos.turnos)

  const lista = turnos
    .filter((t) => !soloAbiertos || t.estado === 'abierto')
    .filter((t) => !soloDe || t.operadoraId === soloDe)
    .filter((t) => !operadora || t.operadoraId === operadora)
    .filter((t) => !desde || t.fecha >= desde)
    .filter((t) => !hasta || t.fecha <= hasta)
    .slice()
    .reverse()

  const volver = () => {
    // La corrección queda en la lista aunque ese día deje de estar cargado.
    setTodos((l) => l && unirTurnos(l, datos.turnos))
    setAbiertoId(null)
  }

  const fechaSel = turnos.find((t) => t.id === abiertoId)?.fecha
  if (abiertoId && fechaSel)
    return (
      <>
        <button className="no-print" onClick={volver}>
          ← Volver al historial
        </button>
        <TurnoDelDia {...{ datos, esAdmin, actualizar, dias, verDia }} id={abiertoId} fecha={fechaSel} />
      </>
    )

  if (!soloAbiertos && !todos)
    return (
      <div className="card">
        {error ? (
          <>
            <p className="error">{error}</p>
            <button
              onClick={() => {
                setError('')
                setIntento((n) => n + 1)
              }}
            >
              Reintentar
            </button>
          </>
        ) : (
          <p>Cargando los turnos…</p>
        )}
      </div>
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

/** Un turno de cualquier día: primero carga ese día, para no corregir encima de datos viejos. */
function TurnoDelDia({
  datos,
  id,
  fecha,
  dias,
  verDia,
  esAdmin,
  actualizar,
}: Pick<Props, 'datos' | 'dias' | 'verDia' | 'actualizar'> & { id: string; fecha: string; esAdmin: boolean }) {
  const listo = useDia(fecha, dias, verDia)
  const turno = datos.turnos.find((t) => t.id === id)
  if (!listo || !turno) return <p className="card">Cargando el turno…</p>
  return <TurnoEditor datos={datos} turno={turno} esAdmin={esAdmin} actualizar={actualizar} />
}

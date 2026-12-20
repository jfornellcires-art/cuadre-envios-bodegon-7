import { useEffect, useState } from 'react'
import { generarCodigoEquipo, listarEquipos, quitarEquipo, type EquipoInfo } from '../store'

const fecha = (ms: number) =>
  new Date(ms).toLocaleString('es-US', { dateStyle: 'short', timeStyle: 'short' })

/** La encargada ve y quita los equipos autorizados, y genera códigos para autorizar otros. */
export function Equipos() {
  const [lista, setLista] = useState<EquipoInfo[] | null>(null)
  const [codigo, setCodigo] = useState<{ codigo: string; expira: number } | null>(null)
  const [error, setError] = useState('')

  const cargar = () =>
    listarEquipos()
      .then((r) => setLista(r.equipos))
      .catch((e) => setError(e instanceof Error ? e.message : 'Error'))

  useEffect(() => {
    void cargar()
  }, [])

  const quitar = async (e: EquipoInfo) => {
    const aviso = e.esEste ? '\n\nEs ESTE equipo: dejará de abrir la app hasta que lo autorice de nuevo.' : ''
    if (!window.confirm(`¿Quitar la autorización de "${e.nombre}"?${aviso}`)) return
    await quitarEquipo(e.id)
    await cargar()
  }

  const nuevoCodigo = async () => {
    try {
      setCodigo(await generarCodigoEquipo())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    }
  }

  return (
    <div className="card">
      <p className="hint">
        Solo los equipos de esta lista pueden abrir la app. Para autorizar otro equipo, ábralo y escriba el PIN de
        encargada, o genere aquí un código y escríbalo en ese equipo.
      </p>
      <div className="acciones">
        <button className="primary" onClick={() => void nuevoCodigo()}>
          Generar código para otro equipo
        </button>
      </div>
      {codigo && (
        <p className="codigo-equipo">
          Código: <strong>{codigo.codigo}</strong>{' '}
          <span className="muted">(vale hasta las {new Date(codigo.expira).toLocaleTimeString('es-US', { timeStyle: 'short' })}, una sola vez)</span>
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <table className="grid">
        <thead>
          <tr>
            <th>Equipo</th>
            <th>Autorizado</th>
            <th>Último uso</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {lista?.map((e) => (
            <tr key={e.id}>
              <td>
                {e.nombre}
                {e.esEste && <span className="muted"> (este equipo)</span>}
              </td>
              <td>{fecha(e.creado)}</td>
              <td>{fecha(e.ultimo)}</td>
              <td>
                <button onClick={() => void quitar(e)}>Quitar</button>
              </td>
            </tr>
          ))}
          {lista?.length === 0 && (
            <tr>
              <td colSpan={4} className="muted">
                No hay equipos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}

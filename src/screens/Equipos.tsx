import { useEffect, useState } from 'react'
import {
  DIAS_SIN_USO,
  generarCodigoEquipo,
  listarEquipos,
  quitarEquipo,
  renombrarEquipo,
  type EquipoInfo,
} from '../store'

const fecha = (ms: number) =>
  new Date(ms).toLocaleString('es-US', { dateStyle: 'short', timeStyle: 'short' })

const DIA_MS = 24 * 60 * 60 * 1000
/** Días completos desde el último uso. */
const diasSinUso = (e: EquipoInfo) => Math.floor((Date.now() - e.ultimo) / DIA_MS)

/** La encargada ve, renombra y quita los equipos autorizados, y genera códigos para autorizar otros. */
export function Equipos() {
  const [lista, setLista] = useState<EquipoInfo[] | null>(null)
  const [codigo, setCodigo] = useState<{ codigo: string; expira: number } | null>(null)
  const [error, setError] = useState('')
  // Equipo que se está renombrando y el nombre nuevo.
  const [editando, setEditando] = useState<{ id: string; nombre: string } | null>(null)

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

  const guardarNombre = async () => {
    if (!editando || !editando.nombre.trim()) return
    try {
      await renombrarEquipo(editando.id, editando.nombre)
      setEditando(null)
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    }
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
        Solo los equipos de esta lista pueden abrir la app (el desarrollador entra aparte, con su propio PIN). Para autorizar otro equipo, ábralo y escriba el PIN de
        encargada, o genere aquí un código y escríbalo en ese equipo. Los equipos que no se usan hace más de {DIAS_SIN_USO} días
        salen en gris: si ya no se usan, quítelos.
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
          {lista?.map((e) => {
            const dias = diasSinUso(e)
            const sinUso = dias >= DIAS_SIN_USO
            const esEditado = editando?.id === e.id
            return (
              <tr key={e.id} className={sinUso ? 'sin-uso' : ''}>
                <td>
                  {esEditado ? (
                    <form
                      className="renombrar"
                      onSubmit={(ev) => {
                        ev.preventDefault()
                        void guardarNombre()
                      }}
                    >
                      <input
                        autoFocus
                        value={editando.nombre}
                        maxLength={60}
                        onChange={(ev) => setEditando({ id: e.id, nombre: ev.target.value })}
                      />
                      <button className="primary" type="submit" disabled={!editando.nombre.trim()}>
                        Guardar
                      </button>
                      <button type="button" onClick={() => setEditando(null)}>
                        Cancelar
                      </button>
                    </form>
                  ) : (
                    <>
                      {e.nombre}
                      {e.esEste && <span className="muted"> (este equipo)</span>}
                    </>
                  )}
                </td>
                <td>{fecha(e.creado)}</td>
                <td>
                  {fecha(e.ultimo)}
                  {sinUso && <span className="etiqueta-sin-uso">Sin uso hace {dias} días</span>}
                </td>
                <td className="acciones-fila">
                  {!esEditado && (
                    <button onClick={() => setEditando({ id: e.id, nombre: e.nombre })}>Renombrar</button>
                  )}
                  <button onClick={() => void quitar(e)}>Quitar</button>
                </td>
              </tr>
            )
          })}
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

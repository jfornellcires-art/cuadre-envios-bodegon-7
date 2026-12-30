import { DIAS_GUARDADOS, puedeRespaldar, type RespaldoAuto } from '../respaldo'

/** Configuración › PIN y respaldo: carpeta de esta PC donde se guarda el respaldo solo. */
export function RespaldoPC({ respaldo }: { respaldo: RespaldoAuto }) {
  const { carpeta, ultimo, problema, elegirCarpeta, reactivar, quitar } = respaldo
  return (
    <div className="card">
      <h2>Respaldo automático en esta PC</h2>
      {!puedeRespaldar() ? (
        <p>Este navegador no puede guardar solo en una carpeta. Use Chrome o Edge en una PC.</p>
      ) : (
        <>
          <p>
            Estado:{' '}
            <strong>{carpeta ? `Activado · carpeta "${carpeta}"` : 'Apagado (sin carpeta)'}</strong>
            {carpeta && (
              <>
                <br />
                Último respaldo:{' '}
                {ultimo ? new Date(ultimo).toLocaleString('es-US', { dateStyle: 'medium', timeStyle: 'short' }) : 'ninguno todavía'}
              </>
            )}
          </p>
          <p className="hint">
            Escoja una carpeta una sola vez. La app guarda ahí un fichero por día con todos los turnos y lo renueva cada 2
            horas mientras esté abierta en esta PC con la sesión de encargada. Conserva los últimos {DIAS_GUARDADOS} días.
            Para recuperarlo use "Cargar respaldo".
          </p>
          {problema && <p className="error">{problema}</p>}
          <div className="acciones">
            {carpeta && (
              <button className="primary" onClick={() => void reactivar()}>
                Respaldar ahora
              </button>
            )}
            <button className={carpeta ? undefined : 'primary'} onClick={() => void elegirCarpeta()}>
              {carpeta ? 'Cambiar carpeta' : 'Escoger carpeta'}
            </button>
            {carpeta && <button onClick={() => void quitar()}>Apagar</button>}
          </div>
        </>
      )}
    </div>
  )
}

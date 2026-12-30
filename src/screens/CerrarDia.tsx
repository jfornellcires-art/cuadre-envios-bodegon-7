import { useState } from 'react'
import { cambioTrasCierre, cuadreTurno, pendientesDia, type PendientesDia } from '../calc'
import { AVISO_MONTO_MAL, hayMontoMal } from '../MoneyInput'
import { fechaHora, r2, usd } from '../money'
import type { Compania, ResumenDia, Turno } from '../types'

interface Props {
  companias: Compania[]
  turnos: Turno[]
  resumen: ResumenDia
  /** Guarda y comprueba en la nube; da error si no quedó guardado. */
  guardarComprobado: (r: ResumenDia) => Promise<void>
  /** Después de cerrar: vuelve al Panel. */
  onCerrado: () => void
}

/** Abajo a la derecha en DIA: revisa lo que falta, guarda todo y deja el día fijo. */
export function CerrarDia({ companias, turnos, resumen, guardarComprobado, onCerrado }: Props) {
  const [revision, setRevision] = useState<PendientesDia | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  const guardar = async (r: ResumenDia) => {
    setGuardando(true)
    setError('')
    try {
      await guardarComprobado(r)
      setRevision(null)
      return true
    } catch (e) {
      setError(`No se pudo guardar: ${e instanceof Error ? e.message : 'error'} Revise la conexión e intente otra vez.`)
      return false
    } finally {
      setGuardando(false)
    }
  }

  const cerrar = async () => {
    if (hayMontoMal()) {
      setError(AVISO_MONTO_MAL)
      return
    }
    const recibos = r2(turnos.reduce((a, t) => a + cuadreTurno(t).totalRecibos, 0))
    if (await guardar({ ...resumen, cerrado: { en: Date.now(), recibos } })) onCerrado()
  }

  if (resumen.cerrado)
    return (
      <section className="cerrar-dia cerrado">
        <h3>✅ Día cerrado</h3>
        <p>{fechaHora(resumen.cerrado.en)}</p>
        {cambioTrasCierre(resumen, turnos) && (
          <p className="error">Los turnos cambiaron después del cierre. Reabra el día, revíselo y ciérrelo otra vez.</p>
        )}
        {error && <p className="error">{error}</p>}
        <button className="no-print" disabled={guardando} onClick={() => void guardar({ ...resumen, cerrado: undefined })}>
          {guardando ? 'Guardando…' : 'Reabrir día'}
        </button>
      </section>
    )

  // Se recalcula en cada cambio, para que la lista se vaya vaciando mientras se corrige.
  const p = revision && pendientesDia(companias, turnos, resumen, usd)
  return (
    <section className="cerrar-dia no-print">
      <h3>Cierre del día</h3>
      {!p && <p className="muted">Revisa lo que falta, guarda todo en la base de datos y vuelve al Panel.</p>}
      {p && (
        <div role="alert">
          {p.errores.length > 0 && <strong>No se puede cerrar todavía:</strong>}
          {p.errores.length === 0 && p.avisos.length > 0 && <strong>Revise antes de cerrar:</strong>}
          {p.errores.length + p.avisos.length === 0 && <strong>Todo está completo.</strong>}
          <ul>
            {[...p.errores, ...p.avisos].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <div className="acciones">
        {!p ? (
          <button className="primary" onClick={() => {
              setError(hayMontoMal() ? AVISO_MONTO_MAL : '')
              setRevision(pendientesDia(companias, turnos, resumen, usd))
            }}>
            Cerrar día
          </button>
        ) : (
          <>
            {p.errores.length === 0 && (
              <button className="primary" disabled={guardando} onClick={() => void cerrar()}>
                {guardando ? 'Guardando…' : p.avisos.length ? 'Cerrar de todos modos' : 'Confirmar y cerrar el día'}
              </button>
            )}
            <button disabled={guardando} onClick={() => setRevision(null)}>
              Volver a corregir
            </button>
          </>
        )}
      </div>
    </section>
  )
}

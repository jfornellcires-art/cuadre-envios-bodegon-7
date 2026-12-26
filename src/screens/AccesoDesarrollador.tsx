import { useEffect, useState } from 'react'
import { estadoDev, ponerPinDev, quitarDev } from '../store'

const soloNumeros = (s: string) => s.replace(/\D/g, '').slice(0, 12)
const MIN_PIN = 8

interface Props {
  onEntrar: (pin: string) => Promise<void>
  onVolver: () => void
}

/** Entrada del desarrollador: solo su PIN, desde cualquier equipo. */
export function AccesoDesarrollador({ onEntrar, onVolver }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await onEntrar(pin)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar')
      setPin('')
      setEnviando(false)
    }
  }

  return (
    <form className="card login" onSubmit={enviar}>
      <h2>Acceso de desarrollador</h2>
      <p className="muted">Entra desde cualquier equipo, sin autorizarlo. La sesión dura 12 horas.</p>
      <label>
        PIN de desarrollador
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          autoFocus
          value={pin}
          onChange={(e) => setPin(soloNumeros(e.target.value))}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={pin.length < MIN_PIN || enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      <button type="button" className="enlace" onClick={onVolver}>
        Volver
      </button>
    </form>
  )
}

/** Configuración › PIN y respaldo: poner, cambiar o quitar el PIN de desarrollador. */
export function ConfigDesarrollador() {
  const [activo, setActivo] = useState<boolean | null>(null)
  const [pin, setPin] = useState('')
  const [repetir, setRepetir] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    estadoDev()
      .then((r) => setActivo(r.activo))
      .catch((e) => setError(e instanceof Error ? e.message : 'Error'))
  }, [])

  const hacer = async (accion: () => Promise<unknown>, quedaActivo: boolean, texto: string) => {
    setMsg('')
    setError('')
    try {
      await accion()
      setActivo(quedaActivo)
      setPin('')
      setRepetir('')
      setMsg(texto)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    }
  }

  const guardar = (e: React.FormEvent) => {
    e.preventDefault()
    if (pin !== repetir) {
      setError('Los dos PIN no son iguales.')
      return
    }
    void hacer(() => ponerPinDev(pin), true, 'PIN de desarrollador guardado.')
  }

  const quitar = () => {
    if (window.confirm('¿Quitar el acceso de desarrollador? Se cierran sus sesiones abiertas.'))
      void hacer(quitarDev, false, 'Acceso de desarrollador quitado.')
  }

  return (
    <form className="card" onSubmit={guardar}>
      <h2>Acceso de desarrollador</h2>
      {activo !== null && (
        <p>
          Estado: <strong>{activo ? 'Activado' : 'Apagado (sin PIN)'}</strong>
        </p>
      )}
      <p className="hint">
        Con este PIN el desarrollador entra desde cualquier equipo, sin autorizarlo, y ve lo mismo que la encargada.
        Use de 8 a 12 números, distintos al PIN de encargada y que no sean una fecha.
      </p>
      <div className="acciones">
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          aria-label="PIN nuevo de desarrollador"
          placeholder="PIN nuevo"
          value={pin}
          onChange={(e) => setPin(soloNumeros(e.target.value))}
        />
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          aria-label="Repetir PIN de desarrollador"
          placeholder="Repetir PIN"
          value={repetir}
          onChange={(e) => setRepetir(soloNumeros(e.target.value))}
        />
        <button className="primary" type="submit" disabled={pin.length < MIN_PIN || !repetir}>
          {activo ? 'Cambiar PIN' : 'Activar'}
        </button>
        {activo && (
          <button type="button" onClick={quitar}>
            Quitar acceso
          </button>
        )}
      </div>
      {msg && <p>{msg}</p>}
      {error && <p className="error">{error}</p>}
    </form>
  )
}

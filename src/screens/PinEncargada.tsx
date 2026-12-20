import { useState } from 'react'

interface Props {
  onDesbloquear: (pin: string) => Promise<void>
}

/** Pide el PIN de encargada para abrir sus secciones sin salir de la sesión de la operadora. */
export function PinEncargada({ onDesbloquear }: Props) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await onDesbloquear(pin)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PIN incorrecto')
      setPin('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="card login" onSubmit={enviar}>
      <h2>🔒 Sección de la encargada</h2>
      <p className="muted">Escriba el PIN de encargada para abrir el menú de encargada en este equipo.</p>
      <label>
        PIN de encargada
        <input
          type="password"
          inputMode="numeric"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={pin.length < 4 || enviando}>
        Desbloquear
      </button>
    </form>
  )
}

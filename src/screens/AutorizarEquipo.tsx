import { useState } from 'react'
import { autorizarEquipo } from '../store'

interface Props {
  onListo: () => void
  onDesarrollador: () => void
}

/** Pantalla para un equipo (PC) que todavía no está autorizado. */
export function AutorizarEquipo({ onListo, onDesarrollador }: Props) {
  const [nombre, setNombre] = useState('')
  const [modo, setModo] = useState<'pin' | 'codigo'>('pin')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await autorizarEquipo(nombre, modo === 'pin' ? { pin: clave } : { codigo: clave })
      onListo()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo autorizar')
      setClave('')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="card login" onSubmit={enviar}>
      <h2>🔒 Equipo no autorizado</h2>
      <p className="muted">
        Esta app es solo para los equipos del Bodegón. La encargada autoriza este equipo una sola vez y queda
        autorizado siempre (mientras no se borren los datos del navegador).
      </p>
      <label>
        Nombre de este equipo
        <input value={nombre} placeholder="Ej. PC caja 1, PC oficina" onChange={(e) => setNombre(e.target.value)} />
      </label>
      <div className="tabs">
        <button type="button" className={modo === 'pin' ? 'on' : ''} onClick={() => { setModo('pin'); setClave('') }}>
          PIN de encargada
        </button>
        <button type="button" className={modo === 'codigo' ? 'on' : ''} onClick={() => { setModo('codigo'); setClave('') }}>
          Código de 6 números
        </button>
      </div>
      <label>
        {modo === 'pin' ? 'PIN de encargada' : 'Código que le dio la encargada'}
        <input
          type={modo === 'pin' ? 'password' : 'text'}
          inputMode="numeric"
          value={clave}
          onChange={(e) => setClave(e.target.value.replace(/\D/g, ''))}
        />
      </label>
      {modo === 'codigo' && (
        <p className="hint">La encargada lo genera en Configuración › Equipos autorizados. Vale 15 minutos y una sola vez.</p>
      )}
      {error && <p className="error">{error}</p>}
      <button className="primary" type="submit" disabled={!nombre.trim() || clave.length < 4 || enviando}>
        Autorizar este equipo
      </button>
      <button type="button" className="enlace" onClick={onDesarrollador}>
        Soy el desarrollador
      </button>
    </form>
  )
}

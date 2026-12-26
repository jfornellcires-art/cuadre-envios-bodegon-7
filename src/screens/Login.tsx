import { useEffect, useState } from 'react'
import { api } from '../store'

interface Props {
  onEntrar: (quien: string, pin: string) => Promise<void>
  onDesarrollador: () => void
}

export function Login({ onEntrar, onDesarrollador }: Props) {
  const [operadoras, setOperadoras] = useState<{ id: string; nombre: string }[] | null>(null)
  const [quien, setQuien] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    api<{ operadoras: { id: string; nombre: string }[] }>('publico')
      .then((r) => {
        setOperadoras(r.operadoras)
        setQuien(r.operadoras[0]?.id ?? 'admin')
      })
      .catch(() => {
        setOperadoras([])
        setQuien('admin')
        setError('No hay conexión con el servidor.')
      })
  }, [])

  const entrar = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnviando(true)
    setError('')
    try {
      await onEntrar(quien, pin)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo entrar')
      setPin('')
    } finally {
      setEnviando(false)
    }
  }

  if (!operadoras) return <p className="card login">Cargando…</p>

  return (
    <form className="card login" onSubmit={entrar}>
      <h2>Entrar</h2>
      <label>
        ¿Quién es?
        <select value={quien} onChange={(e) => setQuien(e.target.value)}>
          {operadoras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
          <option value="admin">Encargada / Administración</option>
        </select>
      </label>
      <label>
        PIN
        <input
          type="password"
          inputMode="numeric"
          autoComplete="off"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button type="submit" className="primary" disabled={enviando}>
        {enviando ? 'Entrando…' : 'Entrar'}
      </button>
      {operadoras.length === 0 && (
        <p className="hint">
          Primera vez: entre como Encargada (PIN inicial 0000) y agregue las operadoras en Configuración.
        </p>
      )}
      <button type="button" className="enlace" onClick={onDesarrollador}>
        Soy el desarrollador
      </button>
    </form>
  )
}

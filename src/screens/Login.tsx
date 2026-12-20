import { useState } from 'react'
import type { Datos } from '../types'

export type Sesion = { tipo: 'operadora'; operadoraId: string } | { tipo: 'admin' }

export function Login({ datos, onEntrar }: { datos: Datos; onEntrar: (s: Sesion) => void }) {
  const activas = datos.operadoras.filter((o) => o.activa)
  const [quien, setQuien] = useState<string>(activas[0]?.id ?? 'admin')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  const entrar = (e: React.FormEvent) => {
    e.preventDefault()
    if (quien === 'admin') {
      if (pin === datos.pinAdmin) return onEntrar({ tipo: 'admin' })
    } else {
      const op = datos.operadoras.find((o) => o.id === quien)
      if (op && pin === op.pin) return onEntrar({ tipo: 'operadora', operadoraId: op.id })
    }
    setError('PIN incorrecto')
    setPin('')
  }

  return (
    <form className="card login" onSubmit={entrar}>
      <h2>Entrar</h2>
      <label>
        ¿Quién es?
        <select value={quien} onChange={(e) => setQuien(e.target.value)}>
          {activas.map((o) => (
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
      <button type="submit" className="primary">
        Entrar
      </button>
      {activas.length === 0 && (
        <p className="hint">
          Primera vez: entre como Encargada (PIN inicial 0000) y agregue las operadoras en
          Configuración.
        </p>
      )}
    </form>
  )
}

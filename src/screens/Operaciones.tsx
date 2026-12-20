import { useState } from 'react'
import { ETIQUETA_TIPO, totalOperacion } from '../calc'
import { horaActual, nuevoId, r2, usd } from '../money'
import type { Compania, Operacion, TipoOperacion } from '../types'

interface Props {
  compania: Compania
  /** Todas las operaciones del turno (para avisar de confirmaciones repetidas). */
  operaciones: Operacion[]
  editable: boolean
  onCambiar: (ops: Operacion[]) => void
}

const numero = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ''))
  return Number.isFinite(n) ? r2(n) : NaN
}

/** Lista de operaciones de una compañía y formulario para agregar una nueva. */
export function Operaciones({ compania, operaciones, editable, onCambiar }: Props) {
  const [tipo, setTipo] = useState<TipoOperacion>('cash')
  const [monto, setMonto] = useState('')
  const [fee, setFee] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [error, setError] = useState('')

  const propias = operaciones.filter((o) => o.companiaId === compania.id)

  const agregar = (e: React.FormEvent) => {
    e.preventDefault()
    const m = numero(monto)
    const f = tipo !== 'pago' && fee.trim() ? numero(fee) : 0
    if (!(m > 0)) return setError('Escriba el monto.')
    if (!(f >= 0)) return setError('El fee no es un número válido.')
    const conf = confirmacion.trim()
    if (!conf) return setError('Escriba el número de confirmación.')
    if (operaciones.some((o) => o.companiaId === compania.id && o.confirmacion === conf))
      return setError(`La confirmación ${conf} ya está entrada en ${compania.nombre}.`)
    const op: Operacion = {
      id: nuevoId(),
      companiaId: compania.id,
      tipo,
      monto: m,
      fee: f,
      confirmacion: conf,
      hora: horaActual(),
    }
    onCambiar([...operaciones, op])
    setMonto('')
    setFee('')
    setConfirmacion('')
    setError('')
  }

  const borrar = (op: Operacion) => {
    const msg = `¿Borrar la operación ${op.confirmacion} (${ETIQUETA_TIPO[op.tipo]} ${usd(totalOperacion(op))})?`
    if (window.confirm(msg)) onCambiar(operaciones.filter((o) => o.id !== op.id))
  }

  return (
    <div className="operaciones">
      {editable && (
        <form className="nueva-op" onSubmit={agregar}>
          <label>
            Tipo
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoOperacion)}>
              <option value="cash">{ETIQUETA_TIPO.cash}</option>
              <option value="debito">{ETIQUETA_TIPO.debito}</option>
              <option value="pago">{ETIQUETA_TIPO.pago}</option>
            </select>
          </label>
          <label>
            Monto
            <input className="num" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} />
          </label>
          <label>
            Fee
            <input
              className="num"
              inputMode="decimal"
              value={tipo === 'pago' ? '' : fee}
              placeholder={tipo === 'pago' ? '—' : '0'}
              disabled={tipo === 'pago'}
              onChange={(e) => setFee(e.target.value)}
            />
          </label>
          <label>
            # Confirmación
            <input value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} />
          </label>
          <button className="primary" type="submit">
            Agregar
          </button>
          {error && <p className="error">{error}</p>}
        </form>
      )}

      {propias.length === 0 ? (
        <p className="muted">Sin operaciones en {compania.nombre}.</p>
      ) : (
        <table className="grid ops">
          <thead>
            <tr>
              <th>Hora</th>
              <th>Tipo</th>
              <th># Confirmación</th>
              <th>Monto</th>
              <th>Fee</th>
              <th>Total</th>
              {editable && <th className="no-print"></th>}
            </tr>
          </thead>
          <tbody>
            {propias.map((o) => (
              <tr key={o.id} className={o.tipo}>
                <td>{o.hora}</td>
                <td>{ETIQUETA_TIPO[o.tipo]}</td>
                <td>{o.confirmacion}</td>
                <td className="num">{usd(o.monto)}</td>
                <td className="num">{o.tipo === 'pago' ? '—' : usd(o.fee)}</td>
                <td className="num">{usd(totalOperacion(o))}</td>
                {editable && (
                  <td className="no-print">
                    <button type="button" onClick={() => borrar(o)}>
                      Borrar
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

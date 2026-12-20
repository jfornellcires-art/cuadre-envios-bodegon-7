import { useRef, useState } from 'react'
import { nuevoId } from '../money'
import { descargarRespaldo } from '../store'
import type { Compania, Datos, Operadora } from '../types'

interface Props {
  datos: Datos
  actualizar: (fn: (d: Datos) => Datos) => void
  reemplazar: (d: Datos) => void
}

export function Configuracion({ datos, actualizar, reemplazar }: Props) {
  const [nuevaOp, setNuevaOp] = useState('')
  const [nuevaCo, setNuevaCo] = useState('')
  const archivo = useRef<HTMLInputElement>(null)

  const setOp = (id: string, cambio: Partial<Operadora>) =>
    actualizar((d) => ({ ...d, operadoras: d.operadoras.map((o) => (o.id === id ? { ...o, ...cambio } : o)) }))
  const setCo = (id: string, cambio: Partial<Compania>) =>
    actualizar((d) => ({ ...d, companias: d.companias.map((c) => (c.id === id ? { ...c, ...cambio } : c)) }))

  const agregarOp = () => {
    if (!nuevaOp.trim()) return
    actualizar((d) => ({
      ...d,
      operadoras: [...d.operadoras, { id: nuevoId(), nombre: nuevaOp.trim(), pin: '1234', activa: true }],
    }))
    setNuevaOp('')
  }
  const agregarCo = () => {
    if (!nuevaCo.trim()) return
    actualizar((d) => ({
      ...d,
      companias: [
        ...d.companias,
        { id: nuevoId(), nombre: nuevaCo.trim(), tipo: 'envio', tieneDebitos: false, tieneCancelados: false, activa: true },
      ],
    }))
    setNuevaCo('')
  }

  const cargarRespaldo = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as Datos
      if (d.version !== 1 || !Array.isArray(d.turnos)) throw new Error('formato')
      if (window.confirm('Esto reemplaza TODOS los datos actuales por los del respaldo. ¿Continuar?')) reemplazar(d)
    } catch {
      window.alert('El archivo no es un respaldo válido.')
    }
  }

  return (
    <>
      <div className="card">
        <h2>Operadoras</h2>
        <p className="hint">PIN inicial de cada operadora nueva: 1234. Cámbielo aquí.</p>
        <table className="grid">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>PIN</th>
              <th>Activa</th>
            </tr>
          </thead>
          <tbody>
            {datos.operadoras.map((o) => (
              <tr key={o.id}>
                <td>
                  <input value={o.nombre} onChange={(e) => setOp(o.id, { nombre: e.target.value })} />
                </td>
                <td>
                  <input
                    value={o.pin}
                    inputMode="numeric"
                    maxLength={8}
                    onChange={(e) => setOp(o.id, { pin: e.target.value.replace(/\D/g, '') })}
                  />
                </td>
                <td>
                  <input type="checkbox" checked={o.activa} onChange={(e) => setOp(o.id, { activa: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="acciones">
          <input placeholder="Nombre de la operadora" value={nuevaOp} onChange={(e) => setNuevaOp(e.target.value)} />
          <button onClick={agregarOp}>Agregar operadora</button>
        </div>
      </div>

      <div className="card">
        <h2>Compañías</h2>
        <table className="grid">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Débitos</th>
              <th>Cancelados</th>
              <th>Activa</th>
            </tr>
          </thead>
          <tbody>
            {datos.companias.map((c) => (
              <tr key={c.id}>
                <td>
                  <input value={c.nombre} onChange={(e) => setCo(c.id, { nombre: e.target.value })} />
                </td>
                <td>
                  <select value={c.tipo} onChange={(e) => setCo(c.id, { tipo: e.target.value as Compania['tipo'] })}>
                    <option value="envio">Envío</option>
                    <option value="servicio">Otro servicio</option>
                  </select>
                </td>
                <td>
                  <input type="checkbox" checked={c.tieneDebitos} onChange={(e) => setCo(c.id, { tieneDebitos: e.target.checked })} />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={c.tieneCancelados}
                    onChange={(e) => setCo(c.id, { tieneCancelados: e.target.checked })}
                  />
                </td>
                <td>
                  <input type="checkbox" checked={c.activa} onChange={(e) => setCo(c.id, { activa: e.target.checked })} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="acciones">
          <input placeholder="Nombre de la compañía" value={nuevaCo} onChange={(e) => setNuevaCo(e.target.value)} />
          <button onClick={agregarCo}>Agregar compañía</button>
        </div>
      </div>

      <div className="card">
        <h2>Encargada y respaldo</h2>
        <label>
          PIN de encargada
          <input
            value={datos.pinAdmin}
            inputMode="numeric"
            maxLength={8}
            onChange={(e) => actualizar((d) => ({ ...d, pinAdmin: e.target.value.replace(/\D/g, '') }))}
          />
        </label>
        <p className="hint">
          Los datos se guardan en este navegador. Descargue un respaldo al final de cada día y guárdelo en otro lugar.
        </p>
        <div className="acciones">
          <button onClick={() => descargarRespaldo(datos)}>Descargar respaldo</button>
          <button onClick={() => archivo.current?.click()}>Cargar respaldo</button>
          <input
            ref={archivo}
            type="file"
            accept="application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) cargarRespaldo(f)
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </>
  )
}

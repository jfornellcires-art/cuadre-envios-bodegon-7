import { useState } from 'react'
import { MoneyInput } from '../MoneyInput'
import { hoy, horaActual, nuevoId } from '../money'
import type { Datos } from '../types'
import { TurnoEditor } from './TurnoEditor'

interface Props {
  datos: Datos
  operadoraId: string
  actualizar: (fn: (d: Datos) => Datos) => void
  /** true cuando la encargada trabaja el turno de una operadora. */
  esAdmin?: boolean
}

export function MiTurno({ datos, operadoraId, actualizar, esAdmin = false }: Props) {
  const [fondo, setFondo] = useState(0)
  const abierto = datos.turnos.find((t) => t.operadoraId === operadoraId && t.estado === 'abierto')
  const ultimoCerrado = [...datos.turnos]
    .reverse()
    .find((t) => t.operadoraId === operadoraId && t.estado === 'cerrado' && t.fecha === hoy())

  if (abierto) return <TurnoEditor datos={datos} turno={abierto} esAdmin={esAdmin} actualizar={actualizar} />

  const abrir = () =>
    actualizar((d) => ({
      ...d,
      turnos: [
        ...d.turnos,
        {
          id: nuevoId(),
          operadoraId,
          fecha: hoy(),
          apertura: horaActual(),
          fondoInicial: fondo,
          efectivoContado: 0,
          estado: 'abierto',
          notas: '',
          lineas: {},
        },
      ],
    }))

  return (
    <>
      <div className="card abrir">
        <h2>{esAdmin ? 'Esta operadora no tiene un turno abierto' : 'No tiene un turno abierto'}</h2>
        <label>
          Fondo inicial de caja (solo dato; al cierre se cuenta sin el fondo)
          <MoneyInput value={fondo} onChange={setFondo} />
        </label>
        <button className="primary" onClick={abrir}>
          Abrir turno
        </button>
      </div>
      {ultimoCerrado && (
        <TurnoEditor datos={datos} turno={ultimoCerrado} esAdmin={esAdmin} actualizar={actualizar} />
      )}
    </>
  )
}

/** La encargada escoge una operadora y abre o cuadra su turno desde la misma página. */
export function CuadrarTurno({ datos, actualizar }: { datos: Datos; actualizar: Props['actualizar'] }) {
  const activas = datos.operadoras.filter((o) => o.activa)
  const [operadoraId, setOperadoraId] = useState(activas[0]?.id ?? '')
  if (!activas.length) return <p className="card">Primero agregue operadoras en Configuración › Operadoras.</p>
  return (
    <>
      <div className="card filtros no-print">
        <label>
          Operadora
          <select value={operadoraId} onChange={(e) => setOperadoraId(e.target.value)}>
            {activas.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MiTurno key={operadoraId} datos={datos} operadoraId={operadoraId} actualizar={actualizar} esAdmin />
    </>
  )
}

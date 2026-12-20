import { useState } from 'react'
import { MoneyInput } from '../MoneyInput'
import { hoy, horaActual, nuevoId } from '../money'
import type { Datos } from '../types'
import { TurnoEditor } from './TurnoEditor'

interface Props {
  datos: Datos
  operadoraId: string
  actualizar: (fn: (d: Datos) => Datos) => void
}

export function MiTurno({ datos, operadoraId, actualizar }: Props) {
  const [fondo, setFondo] = useState(0)
  const abierto = datos.turnos.find((t) => t.operadoraId === operadoraId && t.estado === 'abierto')
  const ultimoCerrado = [...datos.turnos]
    .reverse()
    .find((t) => t.operadoraId === operadoraId && t.estado === 'cerrado' && t.fecha === hoy())

  if (abierto) return <TurnoEditor datos={datos} turno={abierto} esAdmin={false} actualizar={actualizar} />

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
        <h2>No tiene un turno abierto</h2>
        <label>
          Fondo inicial de caja (si no usa fondo, deje 0)
          <MoneyInput value={fondo} onChange={setFondo} />
        </label>
        <button className="primary" onClick={abrir}>
          Abrir turno
        </button>
      </div>
      {ultimoCerrado && (
        <TurnoEditor datos={datos} turno={ultimoCerrado} esAdmin={false} actualizar={actualizar} />
      )}
    </>
  )
}

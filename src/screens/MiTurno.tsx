import { useState } from 'react'
import { hayMontoMal, MoneyInput } from '../MoneyInput'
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
  const [falta, setFalta] = useState(false)
  const abierto = datos.turnos.find((t) => t.operadoraId === operadoraId && t.estado === 'abierto')
  const ultimoCerrado = [...datos.turnos]
    .reverse()
    .find((t) => t.operadoraId === operadoraId && t.estado === 'cerrado' && t.fecha === hoy())

  if (abierto) return <TurnoEditor datos={datos} turno={abierto} esAdmin={esAdmin} actualizar={actualizar} />

  const abrir = () => {
    if (hayMontoMal()) return // la casilla ya dice qué pasa
    if (!(fondo > 0)) {
      setFalta(true)
      return
    }
    setFalta(false)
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
  }

  return (
    <>
      <div className="card abrir">
        <h2>{esAdmin ? 'Esta operadora no tiene un turno abierto' : 'No tiene un turno abierto'}</h2>
        <label>
          Fondo inicial de caja
          <MoneyInput value={fondo} onChange={setFondo} label="Fondo inicial de caja" />
        </label>
        <p className="muted">
          Para abrir el turno solo se escribe el fondo. Queda fijo en el turno (solo dato; al cierre el efectivo se
          cuenta sin el fondo).
        </p>
        {falta && <p className="error">Escriba el fondo inicial de caja. Sin el fondo no se puede abrir el turno.</p>}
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

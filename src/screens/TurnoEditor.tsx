import { Fragment, useState } from 'react'
import {
  ETIQUETA_ESTADO,
  LINEA_VACIA,
  companiasVisibles,
  conOperaciones,
  cuadreTurno,
  estadoCuadre,
  revisarCierre,
  type Revision,
} from '../calc'
import { MoneyInput } from '../MoneyInput'
import { horaActual, usd } from '../money'
import type { Datos, LineaTurno, Operacion, Turno } from '../types'
import { Operaciones } from './Operaciones'

interface Props {
  datos: Datos
  turno: Turno
  esAdmin: boolean
  actualizar: (fn: (d: Datos) => Datos) => void
}

export function TurnoEditor({ datos, turno, esAdmin, actualizar }: Props) {
  const editable = turno.estado === 'abierto'
  const operadora = datos.operadoras.find((o) => o.id === turno.operadoraId)
  const companias = companiasVisibles(datos.companias, [turno])
  const c = cuadreTurno(turno)
  const estado = estadoCuadre(c.diferencia)
  const operaciones = turno.operaciones ?? []
  const [abierta, setAbierta] = useState<string | null>(null)
  const [revision, setRevision] = useState<Revision | null>(null)

  const cambiarTurno = (cambio: Partial<Turno>) =>
    actualizar((d) => ({
      ...d,
      turnos: d.turnos.map((t) => (t.id === turno.id ? { ...t, ...cambio } : t)),
    }))

  const cambiarLinea = (companiaId: string, campo: keyof LineaTurno, valor: number) =>
    actualizar((d) => ({
      ...d,
      turnos: d.turnos.map((t) =>
        t.id === turno.id
          ? {
              ...t,
              lineas: {
                ...t.lineas,
                [companiaId]: { ...(t.lineas[companiaId] ?? LINEA_VACIA), [campo]: valor },
              },
            }
          : t,
      ),
    }))

  const cambiarOperaciones = (companiaId: string, ops: Operacion[]) =>
    actualizar((d) => ({
      ...d,
      turnos: d.turnos.map((t) => (t.id === turno.id ? conOperaciones(t, companiaId, ops) : t)),
    }))

  const cerrarYa = () => {
    setRevision(null)
    cambiarTurno({ estado: 'cerrado', cierre: horaActual() })
  }

  const cerrar = () => {
    const r = revisarCierre(turno, datos.companias)
    if (r.errores.length || r.avisos.length) {
      setRevision(r)
      return
    }
    const msg =
      `¿Cerrar el turno?\n\nRecibos: ${usd(c.totalRecibos)}\nEntregado: ${usd(c.entregado)}\n` +
      `${ETIQUETA_ESTADO[estado]}: ${usd(Math.abs(c.diferencia))}`
    if (window.confirm(msg)) cerrarYa()
  }

  return (
    <div className="card">
      <div className="turno-head">
        <h2>
          Turno de {operadora?.nombre ?? '¿?'} · {turno.fecha}
        </h2>
        <span className={`badge ${turno.estado}`}>
          {turno.estado === 'abierto' ? 'Abierto' : 'Cerrado'} · {turno.apertura}
          {turno.cierre ? ` – ${turno.cierre}` : ''}
        </span>
      </div>

      <p className="hint no-print">
        Toque una compañía para entrar sus operaciones una por una. Los totales se calculan solos.
      </p>
      <table className="grid turno">
        <thead>
          <tr>
            <th>Compañía</th>
            <th>Cash</th>
            <th>Débito / tarjeta</th>
            <th>Recibos</th>
            <th># envíos</th>
            <th>Pagos en cash</th>
            <th>Cancelados</th>
          </tr>
        </thead>
        <tbody>
          {companias.map((co) => {
            const l = turno.lineas[co.id] ?? LINEA_VACIA
            const n = operaciones.filter((o) => o.companiaId === co.id).length
            const esta = abierta === co.id
            return (
              <Fragment key={co.id}>
                <tr className={esta ? 'abierta' : undefined}>
                  <td>
                    <button
                      type="button"
                      className="link"
                      aria-expanded={esta}
                      onClick={() => setAbierta(esta ? null : co.id)}
                    >
                      {esta ? '▾' : '▸'} {co.nombre}
                      {n > 0 && <span className="muted"> ({n})</span>}
                    </button>
                  </td>
                  <td className="num">{usd(l.recibos - l.debitos)}</td>
                  <td className="num">{usd(l.debitos)}</td>
                  <td className="num">{usd(l.recibos)}</td>
                  <td className="num">{l.envios || ''}</td>
                  <td className="num">{usd(l.pagos ?? 0)}</td>
                  <td>
                    {co.tieneCancelados ? (
                      <MoneyInput
                        label={`Cancelados ${co.nombre}`}
                        value={l.cancelados}
                        disabled={!editable}
                        onChange={(v) => cambiarLinea(co.id, 'cancelados', v)}
                      />
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
                {esta && (
                  <tr className="detalle">
                    <td colSpan={7}>
                      <Operaciones
                        compania={co}
                        operaciones={operaciones}
                        editable={editable}
                        onCambiar={(ops) => cambiarOperaciones(co.id, ops)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th>Totales</th>
            <th className="num">{usd(c.totalRecibos - c.totalDebitos)}</th>
            <th className="num">{usd(c.totalDebitos)}</th>
            <th className="num">{usd(c.totalRecibos)}</th>
            <th className="num">{c.totalEnvios}</th>
            <th className="num">{usd(c.totalPagos)}</th>
            <th className="num">{usd(c.totalCancelados)}</th>
          </tr>
        </tfoot>
      </table>

      <div className="cierre">
        <label>
          Fondo inicial de caja
          <MoneyInput
            value={turno.fondoInicial}
            disabled={!editable}
            onChange={(v) => cambiarTurno({ fondoInicial: v })}
          />
        </label>
        <label>
          Efectivo contado al cierre
          <MoneyInput
            value={turno.efectivoContado}
            disabled={!editable}
            onChange={(v) => cambiarTurno({ efectivoContado: v })}
          />
        </label>
        <label className="notas">
          Notas
          <input
            value={turno.notas}
            disabled={!editable}
            onChange={(e) => cambiarTurno({ notas: e.target.value })}
          />
        </label>
      </div>

      <dl className="resultado">
        <div>
          <dt>Cash (contado − fondo)</dt>
          <dd>{usd(c.cash)}</dd>
        </div>
        <div>
          <dt>Entregado (cash + débitos + cancelados + pagos)</dt>
          <dd>{usd(c.entregado)}</dd>
        </div>
        <div>
          <dt>Total recibos</dt>
          <dd>{usd(c.totalRecibos)}</dd>
        </div>
        <div className={`estado ${estado}`}>
          <dt>{ETIQUETA_ESTADO[estado]}</dt>
          <dd>{usd(Math.abs(c.diferencia))}</dd>
        </div>
      </dl>

      {editable && revision && (
        <div className={`revision no-print ${revision.errores.length ? 'mal' : 'dudosa'}`} role="alert">
          {revision.errores.length > 0 && (
            <>
              <strong>No se puede cerrar el turno todavía:</strong>
              <ul>
                {revision.errores.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </>
          )}
          {revision.avisos.length > 0 && (
            <>
              <strong>Revise antes de cerrar:</strong>
              <ul>
                {revision.avisos.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </>
          )}
          <div className="acciones">
            {revision.errores.length === 0 && (
              <button className="primary" onClick={cerrarYa}>
                Está bien, cerrar el turno
              </button>
            )}
            <button onClick={() => setRevision(null)}>Volver a corregir</button>
          </div>
        </div>
      )}

      <div className="acciones no-print">
        {editable && (
          <button className="primary" onClick={cerrar}>
            Cerrar turno
          </button>
        )}
        {!editable && esAdmin && (
          <button onClick={() => cambiarTurno({ estado: 'abierto', cierre: undefined })}>
            Reabrir turno
          </button>
        )}
        <button onClick={() => window.print()}>Imprimir</button>
      </div>
    </div>
  )
}

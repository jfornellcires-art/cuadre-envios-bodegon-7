import { ETIQUETA_ESTADO, LINEA_VACIA, companiasVisibles, cuadreTurno, estadoCuadre } from '../calc'
import { MoneyInput } from '../MoneyInput'
import { horaActual, usd } from '../money'
import type { Datos, LineaTurno, Turno } from '../types'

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

  const cerrar = () => {
    const msg =
      `¿Cerrar el turno?\n\nRecibos: ${usd(c.totalRecibos)}\nEntregado: ${usd(c.entregado)}\n` +
      `${ETIQUETA_ESTADO[estado]}: ${usd(Math.abs(c.diferencia))}`
    if (window.confirm(msg)) cambiarTurno({ estado: 'cerrado', cierre: horaActual() })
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

      <table className="grid">
        <thead>
          <tr>
            <th>Compañía</th>
            <th>Recibos</th>
            <th># envíos</th>
            <th>Débitos</th>
            <th>Cancelados</th>
          </tr>
        </thead>
        <tbody>
          {companias.map((co) => {
            const l = turno.lineas[co.id] ?? LINEA_VACIA
            return (
              <tr key={co.id}>
                <td>{co.nombre}</td>
                <td>
                  <MoneyInput
                    label={`Recibos ${co.nombre}`}
                    value={l.recibos}
                    disabled={!editable}
                    onChange={(v) => cambiarLinea(co.id, 'recibos', v)}
                  />
                </td>
                <td>
                  <MoneyInput
                    entero
                    label={`Envíos ${co.nombre}`}
                    value={l.envios}
                    disabled={!editable}
                    onChange={(v) => cambiarLinea(co.id, 'envios', v)}
                  />
                </td>
                <td>
                  {co.tieneDebitos ? (
                    <MoneyInput
                      label={`Débitos ${co.nombre}`}
                      value={l.debitos}
                      disabled={!editable}
                      onChange={(v) => cambiarLinea(co.id, 'debitos', v)}
                    />
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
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
            )
          })}
        </tbody>
        <tfoot>
          <tr>
            <th>Totales</th>
            <th className="num">{usd(c.totalRecibos)}</th>
            <th className="num">{c.totalEnvios}</th>
            <th className="num">{usd(c.totalDebitos)}</th>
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
          <dt>Entregado (cash + débitos + cancelados)</dt>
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

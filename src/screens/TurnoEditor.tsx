import { useState } from 'react'
import {
  ETIQUETA_ESTADO,
  LINEA_VACIA,
  cashLinea,
  cashNetoLinea,
  debitoNetoLinea,
  companiasVisibles,
  conCobro,
  cuadreTurno,
  estadoCuadre,
  revisarCierre,
  type Revision,
} from '../calc'
import { AVISO_MONTO_MAL, hayMontoMal, MoneyInput } from '../MoneyInput'
import { horaActual, hoy, usd } from '../money'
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
  const diaCerrado = !!datos.resumenes[turno.fecha]?.cerrado
  const estado = estadoCuadre(c.diferencia)
  const [revision, setRevision] = useState<Revision | null>(null)

  const cambiarTurno = (cambio: Partial<Turno>) =>
    actualizar((d) => ({
      ...d,
      turnos: d.turnos.map((t) => (t.id === turno.id ? { ...t, ...cambio } : t)),
    }))

  const editarLinea = (companiaId: string, fn: (l: LineaTurno) => LineaTurno) =>
    actualizar((d) => ({
      ...d,
      turnos: d.turnos.map((t) =>
        t.id === turno.id
          ? {
              ...t,
              lineas: {
                ...t.lineas,
                [companiaId]: fn(t.lineas[companiaId] ?? LINEA_VACIA),
              },
            }
          : t,
      ),
    }))

  const cambiarLinea = (companiaId: string, campo: keyof LineaTurno, valor: number) =>
    editarLinea(companiaId, (l) => ({ ...l, [campo]: valor }))

  const cerrarYa = () => {
    if (hayMontoMal()) {
      setRevision({ errores: [AVISO_MONTO_MAL], avisos: [] })
      return
    }
    setRevision(null)
    cambiarTurno({ estado: 'cerrado', cierre: horaActual() })
  }

  const cerrar = () => {
    const r = revisarCierre(turno, datos.companias)
    if (hayMontoMal()) r.errores.unshift(AVISO_MONTO_MAL)
    if (r.errores.length || r.avisos.length) {
      setRevision(r)
      return
    }
    const msg =
      `¿Cerrar el turno?\n\nCash que debe haber: ${usd(c.cashEsperado)}\nCash contado: ${usd(c.cash)}\n` +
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

      {editable && turno.fecha !== hoy() && (
        <p className="aviso turno-viejo" role="alert">
          ⚠️ <strong>Este turno es del {turno.fecha}, no de hoy.</strong> Quedó abierto. Ciérrelo antes de empezar el de hoy:
          lo que escriba aquí cuenta para el {turno.fecha}.
        </p>
      )}

      <p className="hint no-print">
        Por cada compañía escriba lo cobrado en cash y con débito / tarjeta (con fee), las entregas y los
        cancelados. Al salir del cuadro, el cash y el débito se ven ya con esas restas; al tocarlo se ve lo
        que se escribió. El Total de cada compañía va sin restar, igual al IN de DIA.
      </p>
      <table className="grid turno">
        <thead>
          <tr>
            <th>Compañía</th>
            <th>Total (cash + débito)</th>
            <th>Cash / débito</th>
            <th>Entregas</th>
            <th>Cancelados</th>
          </tr>
        </thead>
        <tbody>
          {companias.map((co) => {
            const l = turno.lineas[co.id] ?? LINEA_VACIA
            const mal = cashLinea(l) < -0.005
            return (
              <tr key={co.id} className={mal ? 'mal' : undefined}>
                <td>{co.nombre}</td>
                <td className={`num total${l.recibos < 0 ? ' negativo' : ''}`}>{usd(l.recibos || 0)}</td>
                <td>
                  <div className={co.tieneDebitos ? 'partido' : 'partido solo-cash'}>
                    <div>
                      <small>cash</small>
                      <MoneyInput
                        label={`Cash ${co.nombre}`}
                        value={cashLinea(l)}
                        mostrar={cashNetoLinea(l)}
                        disabled={!editable}
                        onChange={(v) => editarLinea(co.id, (x) => conCobro(x, 'cash', v))}
                      />
                    </div>
                    {co.tieneDebitos && (
                      <div>
                        <small>débito</small>
                        <MoneyInput
                          label={`Débito ${co.nombre}`}
                          value={l.debitos}
                          mostrar={debitoNetoLinea(l)}
                          disabled={!editable}
                          onChange={(v) => editarLinea(co.id, (x) => conCobro(x, 'debito', v))}
                        />
                      </div>
                    )}
                  </div>
                  {mal && <div className="error-linea">Cash en negativo</div>}
                </td>
                <td>
                  {co.tipo === 'envio' ? (
                    <MoneyInput
                      label={`Entregas ${co.nombre}`}
                      value={l.entregas ?? 0}
                      disabled={!editable}
                      onChange={(v) => cambiarLinea(co.id, 'entregas', v)}
                    />
                  ) : (
                    <span className="muted">—</span>
                  )}
                </td>
                <td>
                  {co.tieneCancelados ? (
                    <div className="partido">
                      <div>
                        <small>cash</small>
                        <MoneyInput
                          label={`Cancelados cash ${co.nombre}`}
                          value={l.cancelados}
                          disabled={!editable}
                          onChange={(v) => cambiarLinea(co.id, 'cancelados', v)}
                        />
                      </div>
                      <div>
                        <small>débito</small>
                        <MoneyInput
                          label={`Cancelados débito ${co.nombre}`}
                          value={l.canceladosDebito ?? 0}
                          disabled={!editable}
                          onChange={(v) => cambiarLinea(co.id, 'canceladosDebito', v)}
                        />
                      </div>
                    </div>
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
            <th className="num">{usd(c.totalNeto)}</th>
            <th className="num">
              <div className="partido">
                <span className={c.totalCashNeto < 0 ? 'negativo' : undefined}>{usd(c.totalCashNeto)}</span>
                <span className={c.totalDebitoNeto < 0 ? 'negativo' : undefined}>{usd(c.totalDebitoNeto)}</span>
              </div>
            </th>
            <th className="num">{usd(c.totalEntregas)}</th>
            <th className="num">
              <div className="partido">
                <span>{usd(c.canceladosCash)}</span>
                <span>{usd(c.canceladosDebito)}</span>
              </div>
            </th>
          </tr>
        </tfoot>
      </table>

      <div className="cierre">
        {esAdmin && editable ? (
          <label>
            Fondo inicial (de la apertura; la encargada puede corregirlo)
            <MoneyInput value={turno.fondoInicial} onChange={(v) => cambiarTurno({ fondoInicial: v })} />
          </label>
        ) : (
          <div className="fondo-fijo">
            <span>Fondo inicial (de la apertura)</span>
            <strong>{usd(turno.fondoInicial || 0)}</strong>
          </div>
        )}
        <label>
          Débito de tienda
          <MoneyInput
            value={turno.debitoTienda ?? 0}
            disabled={!editable}
            onChange={(v) => cambiarTurno({ debitoTienda: v })}
          />
        </label>
        <label>
          Efectivo contado al cierre (sin el fondo)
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
          <dt>Cash que debe haber (total de cash − débito de tienda)</dt>
          <dd>{usd(c.cashEsperado)}</dd>
        </div>
        <div className={`estado ${estado}`}>
          <dt>Diferencia · {ETIQUETA_ESTADO[estado]}</dt>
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
        {!editable && esAdmin && diaCerrado && (
          <span className="muted">El día está cerrado. Para reabrir este turno, primero reabra el día en DIA.</span>
        )}
        {!editable && esAdmin && !diaCerrado && (
          <button onClick={() => cambiarTurno({ estado: 'abierto', cierre: undefined })}>
            Reabrir turno
          </button>
        )}
        <button onClick={() => window.print()}>Imprimir</button>
      </div>
    </div>
  )
}

import { cuadreTurno, estadoCuadre, ETIQUETA_ESTADO } from '../calc'
import { hoy, r2, usd } from '../money'
import type { Datos } from '../types'
import type { Seccion } from '../Menu'

interface Props {
  datos: Datos
  ir: (s: Seccion) => void
}

/** Panel de la encargada: cómo va el día de hoy, de un vistazo. */
export function Inicio({ datos, ir }: Props) {
  const fecha = hoy()
  const turnos = datos.turnos.filter((t) => t.fecha === fecha)
  const abiertos = turnos.filter((t) => t.estado === 'abierto')
  const cuadres = turnos.map((t) => ({ t, c: cuadreTurno(t) }))
  const recibos = r2(cuadres.reduce((a, x) => a + x.c.totalRecibos, 0))
  const diferencia = r2(cuadres.reduce((a, x) => a + x.c.diferencia, 0))
  const estado = estadoCuadre(diferencia)
  const nombre = (id: string) => datos.operadoras.find((o) => o.id === id)?.nombre ?? '¿?'

  return (
    <>
      <div className="tarjetas">
        <button className="tarjeta" onClick={() => ir('turnos/abiertos')}>
          <span>Turnos abiertos</span>
          <strong>{abiertos.length}</strong>
        </button>
        <button className="tarjeta" onClick={() => ir('resumen/cuadre')}>
          <span>Recibos de hoy</span>
          <strong>{usd(recibos)}</strong>
        </button>
        <button className={`tarjeta estado ${estado}`} onClick={() => ir('resumen/cuadre')}>
          <span>{ETIQUETA_ESTADO[estado]} del día</span>
          <strong>{usd(Math.abs(diferencia))}</strong>
        </button>
        <button className="tarjeta" onClick={() => ir('turnos/historial')}>
          <span>Turnos de hoy</span>
          <strong>{turnos.length}</strong>
        </button>
      </div>

      <div className="card">
        <h2>Hoy, {fecha}</h2>
        {turnos.length === 0 ? (
          <p className="muted">Todavía no hay turnos hoy.</p>
        ) : (
          <table className="grid">
            <thead>
              <tr>
                <th>Operadora</th>
                <th>Horario</th>
                <th>Recibos</th>
                <th>Resultado</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {cuadres.map(({ t, c }) => {
                const e = estadoCuadre(c.diferencia)
                return (
                  <tr key={t.id}>
                    <td>{nombre(t.operadoraId)}</td>
                    <td>
                      {t.apertura}
                      {t.cierre ? ` – ${t.cierre}` : ''}
                    </td>
                    <td className="num">{usd(c.totalRecibos)}</td>
                    <td className={`num estado ${e}`}>
                      {ETIQUETA_ESTADO[e]} {usd(Math.abs(c.diferencia))}
                    </td>
                    <td>{t.estado === 'abierto' ? 'Abierto' : 'Cerrado'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </>
  )
}

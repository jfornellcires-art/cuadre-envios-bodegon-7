import { useEffect, useState } from 'react'
import { cambioTrasCierre, cuadreTurno, depositoCalculado, estadoCuadre, ETIQUETA_ESTADO, gananciaBodegon } from '../calc'
import { fechaHora, hoy, r2, usd } from '../money'
import type { Datos } from '../types'
import {
  espacioCasiLleno,
  HORAS_EQUIPO_NUEVO,
  leerEspacio,
  listarEquipos,
  textoEspacio,
  type EquipoInfo,
  type Espacio,
} from '../store'
import { useDia } from '../useDia'
import type { Seccion } from '../Menu'

interface Props {
  datos: Datos
  ir: (s: Seccion) => void
  /** Día que se está viendo; null = hoy (y sigue siendo hoy al pasar la medianoche). */
  dia: string | null
  onDia: (dia: string | null) => void
  /** Días que ya están cargados. */
  dias: string[]
  verDia: (dia: string | null) => void
}

/** Panel de la encargada: cómo va el día de hoy (o cómo quedó otro día), de un vistazo. */
export function Inicio({ datos, ir, dia, onDia, dias, verDia }: Props) {
  const fecha = dia ?? hoy()
  const esHoy = fecha === hoy()
  const listo = useDia(fecha, dias, verDia)
  // Equipos autorizados hace poco, para que la encargada se entere.
  const [nuevos, setNuevos] = useState<EquipoInfo[]>([])
  useEffect(() => {
    const desde = Date.now() - HORAS_EQUIPO_NUEVO * 60 * 60 * 1000
    listarEquipos()
      .then((r) => setNuevos(r.equipos.filter((e) => e.creado >= desde)))
      .catch(() => setNuevos([]))
  }, [])
  // Espacio de la base de datos, para avisar antes de que se llene.
  const [espacio, setEspacio] = useState<Espacio | null>(null)
  useEffect(() => {
    leerEspacio()
      .then(setEspacio)
      .catch(() => setEspacio(null))
  }, [])
  const turnos = datos.turnos.filter((t) => t.fecha === fecha)
  const abiertos = turnos.filter((t) => t.estado === 'abierto')
  // De días anteriores al de hoy: siempre están en `datos`, sin importar el día que se vea.
  const olvidados = datos.turnos.filter((t) => t.estado === 'abierto' && t.fecha < hoy())
  const cuadres = turnos.map((t) => ({ t, c: cuadreTurno(t) }))
  const recibos = r2(cuadres.reduce((a, x) => a + x.c.totalRecibos, 0))
  const diferencia = r2(cuadres.reduce((a, x) => a + x.c.diferencia, 0))
  const estado = estadoCuadre(diferencia)
  // Depósito del Bodegón del día (se escribe y se registra en DIA).
  const resumen = datos.resumenes[fecha]
  const deposito = resumen?.deposito ?? 0
  const valorReal = depositoCalculado(datos.companias, turnos, resumen).total
  const ganancia = gananciaBodegon(datos.companias, turnos, resumen)
  const nombre = (id: string) => datos.operadoras.find((o) => o.id === id)?.nombre ?? '¿?'
  // Sobrante o faltante del día por operadora (suma de sus turnos).
  const porOperadora = [...new Set(turnos.map((t) => t.operadoraId))].map((id) => {
    const suyos = cuadres.filter((x) => x.t.operadoraId === id)
    return {
      id,
      diferencia: r2(suyos.reduce((a, x) => a + x.c.diferencia, 0)),
      abierto: suyos.some((x) => x.t.estado === 'abierto'),
      turnos: suyos.length,
    }
  })

  return (
    <>
      <div className="filtros no-print">
        <label>
          Fecha{' '}
          <input
            type="date"
            value={fecha}
            max={hoy()}
            onChange={(e) => onDia(e.target.value && e.target.value !== hoy() ? e.target.value : null)}
          />
        </label>
        {!esHoy && <button onClick={() => onDia(null)}>Volver a hoy</button>}
      </div>
      {olvidados.length > 0 && (
        <div className="aviso-equipo" role="alert">
          <span>
            ⚠️ <strong>{olvidados.length === 1 ? 'Quedó un turno abierto' : `Quedaron ${olvidados.length} turnos abiertos`} de otro día:</strong>{' '}
            {olvidados.map((t) => `${nombre(t.operadoraId)} (${t.fecha})`).join(', ')}.
          </span>
          <button onClick={() => ir('turnos/abiertos')}>Ver turnos abiertos</button>
        </div>
      )}
      {esHoy && espacio && espacioCasiLleno(espacio) && (
        <div className="aviso-equipo aviso-espacio" role="alert">
          <span>
            ⚠️ <strong>Queda poco espacio para guardar datos:</strong> {textoEspacio(espacio)}. Si se llena, la app no
            podrá guardar turnos nuevos. Avise al desarrollador.
          </span>
          <button onClick={() => ir('config/cuenta')}>Ver espacio</button>
        </div>
      )}
      {/* El aviso de equipos es de ahora mismo: no va en el panel de otro día. */}
      {esHoy && nuevos.map((e) => (
        <div key={e.id} className="aviso-equipo">
          <span>
            🔔 Equipo nuevo autorizado: <strong>{e.nombre}</strong>
            {e.esEste && ' (este equipo)'} el{' '}
            {new Date(e.creado).toLocaleString('es-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })}
            {' '}Si no lo reconoce, quítelo.
          </span>
          <button onClick={() => ir('config/equipos')}>Ver equipos</button>
        </div>
      ))}
      {listo && resumen?.cerrado && (
        <p className={cambioTrasCierre(resumen, turnos) ? 'aviso' : 'dia-cerrado'}>
          ✅ Día cerrado el {fechaHora(resumen.cerrado.en)}.
          {cambioTrasCierre(resumen, turnos) && ' ⚠️ Los turnos cambiaron después del cierre: revíselo en DIA.'}
        </p>
      )}
      {!listo ? (
        <p className="card">Cargando el día {fecha}…</p>
      ) : (
        <>
          <div className="tarjetas">
            <button className="tarjeta" onClick={() => ir('turnos/abiertos')}>
              <span>Turnos abiertos</span>
              <strong>{abiertos.length}</strong>
            </button>
            <button className="tarjeta" onClick={() => ir('resumen/cuadre')}>
              <span>{esHoy ? 'Recibos de hoy' : 'Recibos del día'}</span>
              <strong>{usd(recibos)}</strong>
            </button>
            <button className={`tarjeta estado ${estado}`} onClick={() => ir('resumen/cuadre')}>
              <span>{ETIQUETA_ESTADO[estado]} del día</span>
              <strong>{usd(Math.abs(diferencia))}</strong>
            </button>
            <button className="tarjeta" onClick={() => ir('turnos/historial')}>
              <span>{esHoy ? 'Turnos de hoy' : 'Turnos del día'}</span>
              <strong>{turnos.length}</strong>
            </button>
          </div>

          <div className="tarjetas">
            <button
              className={`tarjeta deposito ${resumen?.depositoRegistrado ? 'registrado' : esHoy || turnos.length > 0 ? 'pendiente' : ''}`}
              onClick={() => ir('resumen/dia')}
            >
              <span>Depósito del Bodegón</span>
              <strong>{deposito ? usd(deposito) : '—'}</strong>
              <small>
                {resumen?.depositoNumero ? `# ${resumen.depositoNumero} · ` : ''}
                {resumen?.depositoRegistrado
                  ? `✅ Registrado ${resumen.depositoRegistrado}`
                  : !esHoy && turnos.length === 0
                    ? 'Sin turnos ese día'
                    : 'Pendiente · registrarlo en DIA'}
              </small>
            </button>
            <button className="tarjeta" onClick={() => ir('resumen/dia')}>
              <span>Depósito del Bodegón (Valor Real)</span>
              <strong>{usd(valorReal)}</strong>
              <small>Ganancia + OUT de Otros</small>
            </button>
            <button className="tarjeta" onClick={() => ir('resumen/dia')}>
              <span>Ganancia Bodegón (IN − OUT)</span>
              <strong>{usd(ganancia)}</strong>
              <small>Ver DIA</small>
            </button>
          </div>

          {porOperadora.length > 0 && (
            <>
              <h3>Sobrante / faltante por operadora</h3>
              <div className="por-operadora">
                {porOperadora.map((p) => {
                  const e = estadoCuadre(p.diferencia)
                  return (
                    <button key={p.id} className={`tarjeta estado ${e}`} onClick={() => ir('turnos/historial')}>
                      <span>{nombre(p.id)}</span>
                      <strong>
                        {ETIQUETA_ESTADO[e]} {usd(Math.abs(p.diferencia))}
                      </strong>
                      <small>
                        {p.turnos} turno{p.turnos > 1 ? 's' : ''} · {p.abierto ? 'abierto (puede cambiar)' : 'cerrado'}
                      </small>
                    </button>
                  )
                })}
              </div>
        </>
      )}

      <div className="card">
        <h2>{esHoy ? 'Hoy' : 'Día'}, {fecha}</h2>
        {turnos.length === 0 ? (
          <p className="muted">{esHoy ? 'Todavía no hay turnos hoy.' : `No hay turnos para ${fecha}.`}</p>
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
      )}
    </>
  )
}

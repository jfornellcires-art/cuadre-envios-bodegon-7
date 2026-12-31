import { useEffect, useState } from 'react'
import { Menu, esDeEncargada, seccionPermitida, tituloDe, type Seccion, type VistaMenu } from './Menu'
import { DESARROLLADOR, EVENTO_EQUIPO_NO, estadoEquipo, useNube } from './store'
import { hoy } from './money'
import { lunesDe } from './periodo'
import { useRespaldoAuto } from './respaldo'
import { useActualizacion } from './version'
import { Configuracion } from './screens/Configuracion'
import { Historial } from './screens/Historial'
import { Inicio } from './screens/Inicio'
import { Login } from './screens/Login'
import { CuadrarTurno, MiTurno } from './screens/MiTurno'
import { Resumen } from './screens/Resumen'
import { ResumenPeriodo } from './screens/ResumenPeriodo'
import { CambiarPin } from './screens/Configuracion'
import { PinEncargada } from './screens/PinEncargada'
import { AccesoDesarrollador } from './screens/AccesoDesarrollador'
import { AutorizarEquipo } from './screens/AutorizarEquipo'
import { Equipos } from './screens/Equipos'

/** Sección de la dirección (#...); null si no hay ninguna. */
const leerSeccion = (): Seccion | null => (window.location.hash.slice(1) as Seccion) || null

export default function App() {
  const {
    datos,
    dias,
    sesion,
    operadoraBase,
    cargando,
    aviso,
    estadoCola,
    rechazos,
    olvidarRechazos,
    actualizar,
    recargar,
    verDia,
    leerTodo,
    leerPeriodo,
    esperarGuardado,
    guardarComprobado,
    iniciar,
    salir,
    desbloquear,
    bloquear,
  } = useNube()
  const [seccion, setSeccion] = useState<Seccion | null>(leerSeccion)
  const [menuAbierto, setMenuAbierto] = useState(false)
  // Día que se ve en el Panel; null = hoy. Vive aquí para que el botón Atrás vuelva al mismo día.
  const [diaPanel, setDiaPanel] = useState<string | null>(null)
  // Mes que se ve en los resúmenes del mes y anual (AAAA-MM).
  const [mes, setMes] = useState(() => hoy().slice(0, 7))
  // Semana que se ve en su resumen (la fecha de su lunes).
  const [semana, setSemana] = useState(() => lunesDe(hoy()))
  // ¿Este equipo está autorizado? null = verificando.
  const [equipoOk, setEquipoOk] = useState<boolean | null>(null)
  // Se abrió la entrada del desarrollador (con su PIN, desde cualquier equipo).
  const [entradaDev, setEntradaDev] = useState(false)

  useEffect(() => {
    estadoEquipo()
      .then((r) => setEquipoOk(r.autorizado))
      .catch(() => setEquipoOk(true)) // sin conexión: se muestra el aviso normal
    const no = () => setEquipoOk(false)
    window.addEventListener(EVENTO_EQUIPO_NO, no)
    return () => window.removeEventListener(EVENTO_EQUIPO_NO, no)
  }, [])

  // La sección queda en la dirección (#...), así funcionan los botones Atrás/Adelante.
  useEffect(() => {
    const onHash = () => setSeccion(leerSeccion())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const ir = (s: Seccion) => {
    window.location.hash = s
    setSeccion(s)
    setMenuAbierto(false)
  }

  /** Desde el menú siempre se empieza en hoy; desde el Panel se conserva el día que se está viendo. */
  const irDesdeMenu = (s: Seccion) => {
    setDiaPanel(null)
    setMes(hoy().slice(0, 7))
    setSemana(lunesDe(hoy()))
    ir(s)
  }

  const cierre = {
    guardarComprobado,
    onDiaCerrado: (fecha: string) => {
      setDiaPanel(fecha === hoy() ? null : fecha)
      ir('inicio')
    },
  }

  const esAdmin = sesion?.tipo === 'admin' && !!datos
  const respaldo = useRespaldoAuto(esAdmin, leerTodo)
  const esDev = sesion?.tipo === 'admin' && !!sesion.dev
  // Operadora de este equipo: la que entró, o la que desbloqueó el menú de encargada.
  const base = sesion?.tipo === 'operadora' ? sesion.operadoraId : operadoraBase
  const vista: VistaMenu = base ? 'ambos' : 'admin'
  // Sin sección en la dirección: la operadora empieza en su turno; la encargada en el panel.
  const actual = seccionPermitida(vista, seccion ?? (sesion?.tipo === 'operadora' ? 'turno/mio' : 'inicio'))
  const pidePin = !esAdmin && esDeEncargada(actual)
  const nombreDe = (id: string | null) => datos?.operadoras.find((o) => o.id === id)?.nombre
  const nombre = !sesion
    ? null
    : base
      ? `${nombreDe(base) ?? ''}${esAdmin ? ' · Encargada' : ''}`
      : esDev
        ? 'Desarrollador'
        : 'Encargada'

  // Se actualiza sola solo si no se pierde nada: viendo hoy, sin avisos de guardado y sin operadora escogida a mano.
  const enHoy = dias.every((d) => d === hoy())
  const actualizacion = useActualizacion(enHoy && !aviso && !estadoCola.falla && rechazos.length === 0 && actual !== 'turnos/cuadrar', esperarGuardado)

  return (
    <div className={`app ${sesion && datos ? 'con-menu' : ''}`}>
      <header className="no-print">
        {sesion && datos && (
          <button className="hamburguesa" aria-label="Abrir menú" onClick={() => setMenuAbierto((v) => !v)}>
            ☰
          </button>
        )}
        <div className="marca">
          <div className="logo" aria-hidden="true">
            <small>SUPERMERCADOS</small>
            <b>EL BODEGÓN</b>
          </div>
          <h1>Cuadre de envíos · #7</h1>
        </div>
        {sesion && (
          <div className="usuario">
            <span>{nombre}</span>
            {esAdmin && operadoraBase && (
              <button onClick={() => void bloquear()} title="Volver a bloquear el menú de encargada">
                🔒 Bloquear encargada
              </button>
            )}
            <button onClick={() => void salir()}>Salir</button>
          </div>
        )}
      </header>

      {actualizacion.hay && (
        <div className="aviso-version no-print" role="status">
          <span>
            <strong>Hay una versión nueva de la app.</strong> Se actualiza sola cuando nadie esté escribiendo.
          </span>
          <button onClick={() => void actualizacion.ahora()}>⟳ Actualizar ahora</button>
        </div>
      )}

      {esAdmin && respaldo.carpeta && respaldo.problema && (
        <div className="aviso-equipo no-print" role="alert">
          <span>
            ⚠️ <strong>El respaldo automático de esta PC está detenido.</strong> {respaldo.problema}
          </span>
          <button onClick={() => void respaldo.reactivar()}>Reactivar</button>
        </div>
      )}

      {equipoOk === null && <p className="card">Cargando…</p>}

      {entradaDev && equipoOk !== null && (
        <AccesoDesarrollador
          onEntrar={async (pin) => {
            await iniciar(DESARROLLADOR, pin)
            setEquipoOk(true)
            setEntradaDev(false)
          }}
          onVolver={() => setEntradaDev(false)}
        />
      )}

      {equipoOk === false && !entradaDev && (
        <AutorizarEquipo
          onDesarrollador={() => setEntradaDev(true)}
          onListo={() => {
            setEquipoOk(true)
            void recargar()
          }}
        />
      )}

      {rechazos.length > 0 && (
        <div className="aviso-equipo aviso-espacio no-print" role="alert">
          <span>
            {rechazos.map((r, i) => (
              <div key={i}>⚠️ {r}</div>
            ))}
          </span>
          <button onClick={olvidarRechazos}>Entendido</button>
        </div>
      )}

      {sesion && estadoCola.falla && (
        <div className="aviso-equipo no-print" role="alert">
          <span>
            ⚠️ <strong>Lo escrito todavía no llega a la nube.</strong> Está guardado en esta PC y se envía solo en cuanto haya
            conexión. Puede seguir trabajando.
          </span>
        </div>
      )}

      {!(sesion && estadoCola.falla) && equipoOk && !cargando && (sesion ? estadoCola.ajenos : estadoCola.total) > 0 && (
        <p className="aviso no-print">
          En esta PC hay cambios que todavía no llegan a la nube. Se envían cuando entre aquí quien los escribió o la
          encargada.
        </p>
      )}

      {equipoOk && aviso && !estadoCola.falla && <p className="aviso no-print">{aviso}</p>}

      {equipoOk && cargando && <p className="card">Cargando…</p>}

      {equipoOk && !cargando && (!sesion || !datos) && !entradaDev && (
        <Login onEntrar={iniciar} onDesarrollador={() => setEntradaDev(true)} />
      )}

      {equipoOk && !cargando && datos && sesion && (
        <div className="cuerpo">
          <Menu hayVersionNueva={actualizacion.hay} vista={vista} encargadaAbierta={esAdmin} actual={actual} abierto={menuAbierto} onIr={irDesdeMenu} onCerrar={() => setMenuAbierto(false)} />
          <main>
            <h2 className="titulo-seccion no-print">{actual === 'inicio' && diaPanel ? 'Panel del día' : tituloDe(actual)}</h2>
            {pidePin && <PinEncargada onDesbloquear={desbloquear} />}
            {base && actual === 'turno/mio' && (
              <MiTurno datos={datos} operadoraId={base} actualizar={actualizar} esAdmin={esAdmin} />
            )}
            {base && actual === 'turno/mios' && (
              <Historial {...{ dias, verDia, leerTodo }} key="mios" datos={datos} actualizar={actualizar} esAdmin={esAdmin} soloDe={base} />
            )}
            {base && actual === 'turno/pin' && (
              <div className="card">
                <p>Escriba su PIN nuevo (4 a 8 números).</p>
                <CambiarPin id={base} />
              </div>
            )}
            {esAdmin && actual === 'turnos/cuadrar' && <CuadrarTurno datos={datos} actualizar={actualizar} />}
            {esAdmin && actual === 'inicio' && <Inicio datos={datos} ir={ir} dia={diaPanel} onDia={setDiaPanel} dias={dias} verDia={verDia} />}
            {esAdmin && actual === 'resumen/cuadre' && (
              <Resumen
                datos={datos}
                actualizar={actualizar}
                vista="cuadre"
                fechaInicial={diaPanel}
                dias={dias}
                verDia={verDia}
                {...cierre}
                irAbiertos={() => ir('turnos/abiertos')}
              />
            )}
            {esAdmin && actual === 'resumen/dia' && (
              <Resumen datos={datos} actualizar={actualizar} vista="dia" fechaInicial={diaPanel} dias={dias} verDia={verDia} {...cierre} />
            )}
            {esAdmin && (actual === 'resumen/semana' || actual === 'resumen/mes' || actual === 'resumen/anual') && (
              <ResumenPeriodo
                key={actual}
                periodo={actual === 'resumen/semana' ? semana : actual === 'resumen/mes' ? mes : mes.slice(0, 4)}
                onPeriodo={(p) => (actual === 'resumen/semana' ? setSemana(p) : actual === 'resumen/mes' ? setMes(p) : setMes(p + mes.slice(4)))}
                leerPeriodo={leerPeriodo}
                irMes={(m) => {
                  setMes(m)
                  ir('resumen/mes')
                }}
                irDia={(fecha) => {
                  setDiaPanel(fecha === hoy() ? null : fecha)
                  ir('resumen/dia')
                }}
              />
            )}
            {esAdmin && actual === 'turnos/abiertos' && (
              <Historial {...{ dias, verDia, leerTodo }} key="abiertos" datos={datos} actualizar={actualizar} soloAbiertos />
            )}
            {esAdmin && actual === 'turnos/historial' && (
              <Historial {...{ dias, verDia, leerTodo }} key="historial" datos={datos} actualizar={actualizar} fechaInicial={diaPanel} />
            )}
            {esAdmin && actual === 'config/operadoras' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} leerTodo={leerTodo} respaldo={respaldo} parte="operadoras" />
            )}
            {esAdmin && actual === 'config/companias' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} leerTodo={leerTodo} respaldo={respaldo} parte="companias" />
            )}
            {esAdmin && actual === 'config/equipos' && <Equipos />}
            {esAdmin && actual === 'config/cuenta' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} leerTodo={leerTodo} respaldo={respaldo} parte="cuenta" />
            )}
          </main>
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { Menu, seccionPermitida, tituloDe, type Seccion } from './Menu'
import { useNube } from './store'
import { Configuracion } from './screens/Configuracion'
import { Historial } from './screens/Historial'
import { Inicio } from './screens/Inicio'
import { Login } from './screens/Login'
import { CuadrarTurno, MiTurno } from './screens/MiTurno'
import { Resumen } from './screens/Resumen'
import { CambiarPin } from './screens/Configuracion'

const leerSeccion = (): Seccion => (window.location.hash.slice(1) as Seccion) || 'inicio'

export default function App() {
  const { datos, sesion, cargando, aviso, actualizar, recargar, iniciar, salir } = useNube()
  const [seccion, setSeccion] = useState<Seccion>(leerSeccion)
  const [menuAbierto, setMenuAbierto] = useState(false)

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

  const esAdmin = sesion?.tipo === 'admin' && !!datos
  const rol = sesion?.tipo === 'admin' ? 'admin' : 'operadora'
  // La operadora no ve las secciones de la encargada: se le muestra su turno.
  const actual = seccionPermitida(rol, seccion)
  const nombre =
    sesion?.tipo === 'operadora'
      ? datos?.operadoras.find((o) => o.id === sesion.operadoraId)?.nombre
      : sesion?.tipo === 'admin'
        ? 'Encargada'
        : null

  return (
    <div className={`app ${sesion && datos ? 'con-menu' : ''}`}>
      <header className="no-print">
        {sesion && datos && (
          <button className="hamburguesa" aria-label="Abrir menú" onClick={() => setMenuAbierto((v) => !v)}>
            ☰
          </button>
        )}
        <h1>Cuadre de envíos · Bodegón #7</h1>
        {sesion && (
          <div className="usuario">
            <span>{nombre}</span>
            <button onClick={() => void salir()}>Salir</button>
          </div>
        )}
      </header>

      {aviso && <p className="aviso no-print">{aviso}</p>}

      {cargando && <p className="card">Cargando…</p>}

      {!cargando && (!sesion || !datos) && <Login onEntrar={iniciar} />}

      {!cargando && datos && sesion && (
        <div className="cuerpo">
          <Menu rol={rol} actual={actual} abierto={menuAbierto} onIr={ir} onCerrar={() => setMenuAbierto(false)} />
          <main>
            <h2 className="titulo-seccion no-print">{tituloDe(actual)}</h2>
            {sesion.tipo === 'operadora' && actual === 'turno/mio' && (
              <MiTurno datos={datos} operadoraId={sesion.operadoraId} actualizar={actualizar} />
            )}
            {sesion.tipo === 'operadora' && actual === 'turno/mios' && (
              <Historial key="mios" datos={datos} actualizar={actualizar} esAdmin={false} />
            )}
            {sesion.tipo === 'operadora' && actual === 'turno/pin' && (
              <div className="card">
                <p>Escriba su PIN nuevo (4 a 8 números).</p>
                <CambiarPin id={sesion.operadoraId} />
              </div>
            )}
            {esAdmin && actual === 'turnos/cuadrar' && <CuadrarTurno datos={datos} actualizar={actualizar} />}
            {esAdmin && actual === 'inicio' && <Inicio datos={datos} ir={ir} />}
            {esAdmin && actual === 'resumen/cuadre' && <Resumen datos={datos} actualizar={actualizar} vista="cuadre" />}
            {esAdmin && actual === 'resumen/dia' && <Resumen datos={datos} actualizar={actualizar} vista="dia" />}
            {esAdmin && actual === 'turnos/abiertos' && (
              <Historial key="abiertos" datos={datos} actualizar={actualizar} soloAbiertos />
            )}
            {esAdmin && actual === 'turnos/historial' && <Historial key="historial" datos={datos} actualizar={actualizar} />}
            {esAdmin && actual === 'config/operadoras' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="operadoras" />
            )}
            {esAdmin && actual === 'config/companias' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="companias" />
            )}
            {esAdmin && actual === 'config/cuenta' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="cuenta" />
            )}
          </main>
        </div>
      )}
    </div>
  )
}

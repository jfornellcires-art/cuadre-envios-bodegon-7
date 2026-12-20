import { useEffect, useState } from 'react'
import { Menu, tituloDe, type Seccion } from './Menu'
import { useNube } from './store'
import { Configuracion } from './screens/Configuracion'
import { Historial } from './screens/Historial'
import { Inicio } from './screens/Inicio'
import { Login } from './screens/Login'
import { MiTurno } from './screens/MiTurno'
import { Resumen } from './screens/Resumen'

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
  const nombre =
    sesion?.tipo === 'operadora'
      ? datos?.operadoras.find((o) => o.id === sesion.operadoraId)?.nombre
      : sesion?.tipo === 'admin'
        ? 'Encargada'
        : null

  return (
    <div className={`app ${esAdmin ? 'con-menu' : ''}`}>
      <header className="no-print">
        {esAdmin && (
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

      {!cargando && datos && sesion?.tipo === 'operadora' && (
        <MiTurno datos={datos} operadoraId={sesion.operadoraId} actualizar={actualizar} />
      )}

      {!cargando && esAdmin && datos && (
        <div className="cuerpo">
          <Menu actual={seccion} abierto={menuAbierto} onIr={ir} onCerrar={() => setMenuAbierto(false)} />
          <main>
            <h2 className="titulo-seccion no-print">{tituloDe(seccion)}</h2>
            {seccion === 'inicio' && <Inicio datos={datos} ir={ir} />}
            {seccion === 'resumen/cuadre' && <Resumen datos={datos} actualizar={actualizar} vista="cuadre" />}
            {seccion === 'resumen/dia' && <Resumen datos={datos} actualizar={actualizar} vista="dia" />}
            {seccion === 'turnos/abiertos' && (
              <Historial key="abiertos" datos={datos} actualizar={actualizar} soloAbiertos />
            )}
            {seccion === 'turnos/historial' && <Historial key="historial" datos={datos} actualizar={actualizar} />}
            {seccion === 'config/operadoras' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="operadoras" />
            )}
            {seccion === 'config/companias' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="companias" />
            )}
            {seccion === 'config/cuenta' && (
              <Configuracion datos={datos} actualizar={actualizar} recargar={recargar} parte="cuenta" />
            )}
          </main>
        </div>
      )}
    </div>
  )
}

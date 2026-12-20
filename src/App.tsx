import { useState } from 'react'
import { useDatos } from './store'
import { Configuracion } from './screens/Configuracion'
import { Historial } from './screens/Historial'
import { Login, type Sesion } from './screens/Login'
import { MiTurno } from './screens/MiTurno'
import { Resumen } from './screens/Resumen'

type Pantalla = 'resumen' | 'historial' | 'config'

export default function App() {
  const { datos, actualizar, reemplazar } = useDatos()
  const [sesion, setSesion] = useState<Sesion | null>(null)
  const [pantalla, setPantalla] = useState<Pantalla>('resumen')

  const nombre =
    sesion?.tipo === 'operadora'
      ? datos.operadoras.find((o) => o.id === sesion.operadoraId)?.nombre
      : sesion?.tipo === 'admin'
        ? 'Encargada'
        : null

  return (
    <div className="app">
      <header className="no-print">
        <h1>Cuadre de envíos · Bodegón #7</h1>
        {sesion && (
          <div className="usuario">
            <span>{nombre}</span>
            <button onClick={() => setSesion(null)}>Salir</button>
          </div>
        )}
      </header>

      {!sesion && <Login datos={datos} onEntrar={setSesion} />}

      {sesion?.tipo === 'operadora' && (
        <MiTurno datos={datos} operadoraId={sesion.operadoraId} actualizar={actualizar} />
      )}

      {sesion?.tipo === 'admin' && (
        <>
          <nav className="tabs no-print">
            <button className={pantalla === 'resumen' ? 'on' : ''} onClick={() => setPantalla('resumen')}>
              Resumen del día
            </button>
            <button className={pantalla === 'historial' ? 'on' : ''} onClick={() => setPantalla('historial')}>
              Historial
            </button>
            <button className={pantalla === 'config' ? 'on' : ''} onClick={() => setPantalla('config')}>
              Configuración
            </button>
          </nav>
          {pantalla === 'resumen' && <Resumen datos={datos} actualizar={actualizar} />}
          {pantalla === 'historial' && <Historial datos={datos} actualizar={actualizar} />}
          {pantalla === 'config' && <Configuracion datos={datos} actualizar={actualizar} reemplazar={reemplazar} />}
        </>
      )}
    </div>
  )
}

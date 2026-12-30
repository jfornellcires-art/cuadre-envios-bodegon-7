import { useInstalar } from './instalar'
import { VERSION_ACTUAL, fechaVersion, nombreVersion } from './version'

export type Seccion =
  | 'inicio'
  | 'turno/mio'
  | 'turno/mios'
  | 'turno/pin'
  | 'turnos/cuadrar'
  | 'resumen/cuadre'
  | 'resumen/dia'
  | 'resumen/semana'
  | 'resumen/mes'
  | 'resumen/anual'
  | 'turnos/abiertos'
  | 'turnos/historial'
  | 'config/operadoras'
  | 'config/companias'
  | 'config/cuenta'
  | 'config/equipos'

export type Rol = 'admin' | 'operadora'

interface Grupo {
  titulo: string
  /** Quién ve este grupo. */
  roles: Rol[]
  items: { id: Seccion; texto: string }[]
}

export const MENU: Grupo[] = [
  {
    titulo: 'Mi turno',
    roles: ['operadora'],
    items: [
      { id: 'turno/mio', texto: 'Turno de hoy' },
      { id: 'turno/mios', texto: 'Mis turnos' },
      { id: 'turno/pin', texto: 'Cambiar mi PIN' },
    ],
  },
  { titulo: 'Inicio', roles: ['admin'], items: [{ id: 'inicio', texto: 'Panel de hoy' }] },
  {
    titulo: 'Resumen del día',
    roles: ['admin'],
    items: [
      { id: 'resumen/cuadre', texto: 'Cuadre diario' },
      { id: 'resumen/dia', texto: 'DIA (IN / OUT / PROFIT)' },
    ],
  },
  {
    titulo: 'Turnos',
    roles: ['admin'],
    items: [
      { id: 'turnos/cuadrar', texto: 'Cuadrar turno de una operadora' },
      { id: 'turnos/abiertos', texto: 'Abiertos ahora' },
      { id: 'turnos/historial', texto: 'Historial' },
    ],
  },
  {
    titulo: 'Semana, mes y año',
    roles: ['admin'],
    items: [
      { id: 'resumen/semana', texto: 'Resumen de la semana' },
      { id: 'resumen/mes', texto: 'Resumen del mes' },
      { id: 'resumen/anual', texto: 'Resumen anual' },
    ],
  },
  {
    titulo: 'Configuración',
    roles: ['admin'],
    items: [
      { id: 'config/operadoras', texto: 'Operadoras' },
      { id: 'config/companias', texto: 'Compañías' },
      { id: 'config/cuenta', texto: 'PIN y respaldo' },
      { id: 'config/equipos', texto: 'Equipos autorizados' },
    ],
  },
]

/**
 * 'operadora' = operadora sola; 'ambos' = operadora con el menú de encargada (bloqueado o no);
 * 'admin' = encargada que entró directo.
 */
export type VistaMenu = Rol | 'ambos'

export const menuDe = (v: VistaMenu) => MENU.filter((g) => v === 'ambos' || g.roles.includes(v))

export const esDeEncargada = (s: Seccion) => MENU.some((g) => !g.roles.includes('operadora') && g.items.some((i) => i.id === s))

/** La sección pedida si está en este menú; si no, la primera. */
export const seccionPermitida = (v: VistaMenu, s: Seccion): Seccion => {
  const todas = menuDe(v).flatMap((g) => g.items.map((i) => i.id))
  return todas.includes(s) ? s : todas[0]
}

export const tituloDe = (s: Seccion) => {
  for (const g of MENU) {
    const it = g.items.find((i) => i.id === s)
    if (it) return g.titulo === it.texto || g.items.length === 1 ? it.texto : `${g.titulo} › ${it.texto}`
  }
  return ''
}

interface Props {
  vista: VistaMenu
  /** false = las secciones de encargada se muestran con candado. */
  encargadaAbierta: boolean
  actual: Seccion
  /** El aviso y el botón de actualizar salen arriba de la página. */
  hayVersionNueva: boolean
  abierto: boolean
  onIr: (s: Seccion) => void
  onCerrar: () => void
}

/** Menú lateral con submenús. En el celular se abre con el botón ☰. */
export function Menu({ vista, encargadaAbierta, actual, hayVersionNueva, abierto, onIr, onCerrar }: Props) {
  return (
    <>
      {abierto && <div className="velo no-print" onClick={onCerrar} />}
      <nav className={`menu no-print ${abierto ? 'abierto' : ''}`} aria-label="Menú principal">
        {menuDe(vista).map((g) => (
          <div key={g.titulo} className="grupo">
            <div className="grupo-titulo">{g.titulo}</div>
            {g.items.map((it) => (
              <button
                key={it.id}
                className={actual === it.id ? 'on' : ''}
                aria-current={actual === it.id ? 'page' : undefined}
                onClick={() => onIr(it.id)}
              >
                {it.texto}
                {!encargadaAbierta && esDeEncargada(it.id) && (
                  <span className="candado" aria-hidden="true" title="Pide PIN de encargada">
                    {' '}
                    🔒
                  </span>
                )}
              </button>
            ))}
          </div>
        ))}
        <PieVersion nueva={hayVersionNueva} />
      </nav>
    </>
  )
}

/** Abajo del menú: qué versión tiene cargada este equipo y aviso si ya hay una más nueva. */
function PieVersion({ nueva }: { nueva: boolean }) {
  const instalar = useInstalar()
  const v = VERSION_ACTUAL
  return (
    <div className="pie-version" title={v.commit ? `Código ${v.commit}` : undefined}>
      <div className="pv-nombre">{nombreVersion(v)}</div>
      <div className="pv-fecha">Publicada {fechaVersion(v.fecha)}</div>
      {nueva ? (
        <div>Hay una versión nueva</div>
      ) : (
        <div className="pv-ok">✓ Al día</div>
      )}
      {instalar && (
        <button className="pv-instalar" onClick={instalar} title="Queda con su icono en el escritorio y abre en ventana propia">
          ⬇ Instalar en este equipo
        </button>
      )}
    </div>
  )
}

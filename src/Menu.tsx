export type Seccion =
  | 'inicio'
  | 'turno/mio'
  | 'turno/mios'
  | 'turno/pin'
  | 'turnos/cuadrar'
  | 'resumen/cuadre'
  | 'resumen/dia'
  | 'turnos/abiertos'
  | 'turnos/historial'
  | 'config/operadoras'
  | 'config/companias'
  | 'config/cuenta'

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
    titulo: 'Configuración',
    roles: ['admin'],
    items: [
      { id: 'config/operadoras', texto: 'Operadoras' },
      { id: 'config/companias', texto: 'Compañías' },
      { id: 'config/cuenta', texto: 'PIN y respaldo' },
    ],
  },
]

export const menuDe = (rol: Rol) => MENU.filter((g) => g.roles.includes(rol))

/** La sección pedida si este rol la puede ver; si no, su página de inicio. */
export const seccionPermitida = (rol: Rol, s: Seccion): Seccion => {
  const todas = menuDe(rol).flatMap((g) => g.items.map((i) => i.id))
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
  rol: Rol
  actual: Seccion
  abierto: boolean
  onIr: (s: Seccion) => void
  onCerrar: () => void
}

/** Menú lateral con submenús. En el celular se abre con el botón ☰. */
export function Menu({ rol, actual, abierto, onIr, onCerrar }: Props) {
  return (
    <>
      {abierto && <div className="velo no-print" onClick={onCerrar} />}
      <nav className={`menu no-print ${abierto ? 'abierto' : ''}`} aria-label="Menú principal">
        {menuDe(rol).map((g) => (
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
              </button>
            ))}
          </div>
        ))}
      </nav>
    </>
  )
}

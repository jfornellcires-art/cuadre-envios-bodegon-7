export type Seccion =
  | 'inicio'
  | 'resumen/cuadre'
  | 'resumen/dia'
  | 'turnos/abiertos'
  | 'turnos/historial'
  | 'config/operadoras'
  | 'config/companias'
  | 'config/cuenta'

interface Grupo {
  titulo: string
  items: { id: Seccion; texto: string }[]
}

export const MENU: Grupo[] = [
  { titulo: 'Inicio', items: [{ id: 'inicio', texto: 'Panel de hoy' }] },
  {
    titulo: 'Resumen del día',
    items: [
      { id: 'resumen/cuadre', texto: 'Cuadre diario' },
      { id: 'resumen/dia', texto: 'DIA (IN / OUT / PROFIT)' },
    ],
  },
  {
    titulo: 'Turnos',
    items: [
      { id: 'turnos/abiertos', texto: 'Abiertos ahora' },
      { id: 'turnos/historial', texto: 'Historial' },
    ],
  },
  {
    titulo: 'Configuración',
    items: [
      { id: 'config/operadoras', texto: 'Operadoras' },
      { id: 'config/companias', texto: 'Compañías' },
      { id: 'config/cuenta', texto: 'PIN y respaldo' },
    ],
  },
]

export const tituloDe = (s: Seccion) => {
  for (const g of MENU) {
    const it = g.items.find((i) => i.id === s)
    if (it) return g.titulo === it.texto || g.items.length === 1 ? it.texto : `${g.titulo} › ${it.texto}`
  }
  return ''
}

interface Props {
  actual: Seccion
  abierto: boolean
  onIr: (s: Seccion) => void
  onCerrar: () => void
}

/** Menú lateral con submenús. En el celular se abre con el botón ☰. */
export function Menu({ actual, abierto, onIr, onCerrar }: Props) {
  return (
    <>
      {abierto && <div className="velo no-print" onClick={onCerrar} />}
      <nav className={`menu no-print ${abierto ? 'abierto' : ''}`} aria-label="Menú principal">
        {MENU.map((g) => (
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

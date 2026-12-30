const fmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const usd = (n: number) => fmt.format(n || 0)

/** Redondea a centavos para evitar errores de punto flotante. */
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export function hoy(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function horaActual(): string {
  return new Date().toLocaleTimeString('es-US', { hour: '2-digit', minute: '2-digit' })
}

export const nuevoId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

/** "29 dic 2026, 7:45 p. m." */
export const fechaHora = (ms: number) => new Date(ms).toLocaleString('es-US', { dateStyle: 'medium', timeStyle: 'short' })

/**
 * Lee un monto escrito a mano. Devuelve null si no se entiende (para no guardar un número equivocado).
 * - Punto: siempre decimal (12.50).
 * - Coma con 1 o 2 números después: decimal (12,5 = 12.50).
 * - Coma con grupos de 3 números: miles (1,250 y 1,250.75).
 * Vacío = 0.
 */
export function leerMonto(texto: string): number | null {
  const t = texto.replace(/[$\s]/g, '')
  if (t === '') return 0
  const signo = t.startsWith('-') ? -1 : 1
  const n = signo < 0 ? t.slice(1) : t
  let limpio: string
  if (/^(\d+\.?\d*|\.\d+)$/.test(n)) limpio = n
  else if (/^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(n)) limpio = n.replaceAll(',', '')
  else if (/^(\d+,\d{0,2}|,\d{1,2})$/.test(n)) limpio = n.replace(',', '.')
  else return null
  return signo * r2(Number(limpio)) || 0
}

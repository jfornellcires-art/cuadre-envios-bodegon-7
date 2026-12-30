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

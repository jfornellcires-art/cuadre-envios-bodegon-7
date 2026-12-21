import { useEffect, useState } from 'react'

export interface InfoVersion {
  /** Cantidad de cambios publicados (0 si no se pudo contar). */
  numero: number
  /** Momento de la construcción, ISO. */
  fecha: string
  /** Código corto del cambio. */
  commit: string
}

declare const __VERSION__: InfoVersion

/** Versión que tiene cargada este navegador (puesta al construir la app). */
export const VERSION_ACTUAL: InfoVersion = __VERSION__

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

/** "20-dic-2026 7:45 PM" en hora de Florida. */
export function fechaVersion(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  )
  return `${p.day}-${MESES[Number(p.month) - 1]}-${p.year} ${p.hour}:${p.minute} ${p.dayPeriod}`
}

/** Texto principal: "Versión 85" o, si no hay número, "Versión" a secas. */
export const nombreVersion = (v: InfoVersion) => (v.numero > 0 ? `Versión ${v.numero}` : 'Versión')

const CADA_MS = 5 * 60 * 1000

/**
 * true cuando el servidor ya tiene una versión distinta a la cargada.
 * Revisa al abrir, cada 5 minutos y al volver a la pestaña.
 */
export function useHayVersionNueva(): boolean {
  const [nueva, setNueva] = useState(false)
  useEffect(() => {
    if (import.meta.env.DEV) return
    let vivo = true
    const revisar = async () => {
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return
        const v = (await r.json()) as InfoVersion
        if (vivo && v.fecha && v.fecha !== VERSION_ACTUAL.fecha) setNueva(true)
      } catch {
        /* sin conexión: se vuelve a intentar luego */
      }
    }
    revisar()
    const id = setInterval(revisar, CADA_MS)
    const alVolver = () => document.visibilityState === 'visible' && revisar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      vivo = false
      clearInterval(id)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [])
  return nueva
}

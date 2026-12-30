import { useCallback, useEffect, useRef, useState } from 'react'

export interface InfoVersion {
  /** Número del PR publicado (0 si no se supo). */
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

const CADA_MS = 60 * 1000

/**
 * Fecha de la versión publicada si es distinta a la cargada; null si está al día.
 * Revisa al abrir, cada minuto y al volver a la pestaña.
 */
function useVersionNueva(): string | null {
  const [nueva, setNueva] = useState<string | null>(null)
  useEffect(() => {
    if (import.meta.env.DEV) return
    let vivo = true
    const revisar = async () => {
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
        if (!r.ok) return
        const v = (await r.json()) as InfoVersion
        if (vivo && v.fecha && v.fecha !== VERSION_ACTUAL.fecha) setNueva(v.fecha)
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

/** Tiempo sin tocar el teclado, el ratón ni la pantalla para actualizar sola. */
export const QUIETO_MS = 2 * 60 * 1000
/** Versión que ya se intentó cargar sola, para no recargar una y otra vez. */
const CLAVE_INTENTO = 'cuadre-envios-bodegon-7:version-intentada'

/** ¿Hay algo a medio escribir? El cursor en una casilla, o un formulario con texto sin enviar. */
function aMedias(): boolean {
  if (document.activeElement?.matches('input, select, textarea') || document.querySelector('.monto-mal')) return true
  return [...document.querySelectorAll<HTMLInputElement>('form input, .abrir input, .pin input, .acciones input')].some(
    (i) => i.value !== '',
  )
}

/**
 * Aviso de versión nueva. Si `puedeSola`, la carga cuando pasan 2 minutos sin que nadie toque el equipo
 * y no hay nada a medio escribir. Antes de recargar espera a que termine de guardar.
 */
export function useActualizacion(puedeSola: boolean, esperarGuardado: () => Promise<void>) {
  const nueva = useVersionNueva()
  const ultimo = useRef(0)

  useEffect(() => {
    const tocar = () => {
      ultimo.current = Date.now()
    }
    tocar()
    const eventos = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    for (const e of eventos) window.addEventListener(e, tocar, { passive: true, capture: true })
    return () => {
      for (const e of eventos) window.removeEventListener(e, tocar, { capture: true })
    }
  }, [])

  const ahora = useCallback(async () => {
    await esperarGuardado()
    location.reload()
  }, [esperarGuardado])

  useEffect(() => {
    if (!nueva || !puedeSola) return
    const id = window.setInterval(() => {
      if (Date.now() - ultimo.current < QUIETO_MS || aMedias()) return
      if (sessionStorage.getItem(CLAVE_INTENTO) === nueva) return
      sessionStorage.setItem(CLAVE_INTENTO, nueva)
      void ahora()
    }, 5000)
    return () => window.clearInterval(id)
  }, [nueva, puedeSola, ahora])

  return { hay: nueva !== null, ahora }
}

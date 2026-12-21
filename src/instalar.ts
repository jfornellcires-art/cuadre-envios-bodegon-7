import { useEffect, useState } from 'react'

/** Aviso de Chrome/Edge de que la app se puede instalar (no está en los tipos de TypeScript). */
interface AvisoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// El navegador avisa una sola vez y muy temprano; se guarda aquí para usarlo cuando se pida.
let aviso: AvisoInstalar | null = null
const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((f) => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    aviso = e as AvisoInstalar
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    aviso = null
    avisar()
  })
}

/** true si ya está abierta como app instalada (ventana propia). */
export const abiertaComoApp = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches

/**
 * Botón "Instalar en este equipo": devuelve la función para instalar, o null si el navegador
 * no lo ofrece (ya instalada, abierta como app, o navegador sin esa opción).
 */
export function useInstalar(): (() => Promise<void>) | null {
  const [, refrescar] = useState(0)
  useEffect(() => {
    const f = () => refrescar((n) => n + 1)
    oyentes.add(f)
    return () => {
      oyentes.delete(f)
    }
  }, [])
  if (!aviso || abiertaComoApp()) return null
  return async () => {
    const a = aviso
    if (!a) return
    await a.prompt()
    await a.userChoice
    aviso = null
    avisar()
  }
}

import { useEffect } from 'react'

/**
 * Pide a la nube el día que se ve en la pantalla. Devuelve true cuando ya está cargado.
 * Mientras sea false NO se debe dejar escribir: guardar encima borraría lo que ya hay ese día.
 */
export function useDia(fecha: string, dias: string[], verDia: (dia: string | null) => void): boolean {
  useEffect(() => {
    verDia(fecha)
    return () => verDia(null)
  }, [fecha, verDia])
  return dias.includes(fecha)
}

import { useCallback, useEffect, useState } from 'react'
import { datosIniciales } from './defaults'
import type { Datos } from './types'

/**
 * Capa de datos. En v1 guarda todo en el navegador (localStorage).
 * En v2 se cambia esta capa por una base de datos en la nube sin tocar las pantallas.
 */
const CLAVE = 'cuadre-envios-bodegon-7:datos'

export function cargar(): Datos {
  try {
    const raw = localStorage.getItem(CLAVE)
    if (!raw) return datosIniciales()
    const d = JSON.parse(raw) as Datos
    if (d.version !== 1) return datosIniciales()
    return d
  } catch {
    return datosIniciales()
  }
}

export function guardar(d: Datos) {
  localStorage.setItem(CLAVE, JSON.stringify(d))
}

export function useDatos() {
  const [datos, setDatos] = useState<Datos>(cargar)

  useEffect(() => {
    guardar(datos)
  }, [datos])

  // Mantiene varias pestañas del navegador sincronizadas.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === CLAVE) setDatos(cargar())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const actualizar = useCallback((fn: (d: Datos) => Datos) => setDatos((d) => fn(d)), [])

  return { datos, actualizar, reemplazar: setDatos }
}

export function descargarRespaldo(d: Datos) {
  const blob = new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `respaldo-cuadre-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export function descargarCSV(nombre: string, filas: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = filas.map((f) => f.map(esc).join(',')).join('\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  a.click()
  URL.revokeObjectURL(a.href)
}

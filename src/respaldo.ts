import { useCallback, useEffect, useState } from 'react'
import { hoy } from './money'
import type { Datos } from './types'

/**
 * Respaldo automático en una carpeta de esta PC (Chrome y Edge de escritorio).
 * Se escoge la carpeta una vez; la app escribe ahí un fichero por día, el mismo que lee "Cargar respaldo".
 */

/** Cada cuánto se vuelve a escribir el fichero del día mientras la app está abierta. */
const CADA_MS = 2 * 60 * 60 * 1000
/** Ficheros automáticos que se conservan; los más viejos se borran. */
export const DIAS_GUARDADOS = 60
const CLAVE_ULTIMO = 'cuadre-envios-bodegon-7:respaldo-auto'

type Permiso = 'granted' | 'denied' | 'prompt'
/** Partes de la API de archivos de Chrome que no están en los tipos de TypeScript. */
interface Carpeta extends FileSystemDirectoryHandle {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<Permiso>
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<Permiso>
  keys: () => AsyncIterableIterator<string>
}
type Elegir = (o: { id: string; mode: 'readwrite' }) => Promise<Carpeta>
const elegir = () => (window as unknown as { showDirectoryPicker?: Elegir }).showDirectoryPicker

/** ¿Este navegador puede escribir en una carpeta? */
export const puedeRespaldar = () => !!elegir()

// La carpeta escogida solo se puede guardar en IndexedDB.
function almacen<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, mal) => {
    const abrir = indexedDB.open('cuadre-respaldo', 1)
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('carpeta')
    abrir.onerror = () => mal(abrir.error)
    abrir.onsuccess = () => {
      const db = abrir.result
      const tx = db.transaction('carpeta', modo)
      const r = f(tx.objectStore('carpeta'))
      tx.oncomplete = () => {
        db.close()
        ok(r.result)
      }
      tx.onabort = () => {
        db.close()
        mal(tx.error)
      }
    }
  })
}
const leerCarpeta = () => almacen<Carpeta | undefined>('readonly', (s) => s.get('actual') as IDBRequest<Carpeta | undefined>)

const PATRON = /^respaldo-auto-\d{4}-\d{2}-\d{2}\.json$/
export const nombreFichero = (fecha: string) => `respaldo-auto-${fecha}.json`
/** Ficheros automáticos que sobran. Nunca toca otros ficheros de la carpeta. */
export const sobrantes = (nombres: string[]) =>
  nombres
    .filter((n) => PATRON.test(n))
    .sort()
    .slice(0, -DIAS_GUARDADOS)

async function escribir(carpeta: Carpeta, datos: Datos) {
  const fichero = await carpeta.getFileHandle(nombreFichero(hoy()), { create: true })
  // El fichero anterior solo se reemplaza al cerrar: si algo falla a la mitad, no se daña.
  const w = await fichero.createWritable()
  await w.write(JSON.stringify(datos, null, 2))
  await w.close()
  const nombres: string[] = []
  for await (const n of carpeta.keys()) nombres.push(n)
  for (const n of sobrantes(nombres)) await carpeta.removeEntry(n).catch(() => {})
}

export interface RespaldoAuto {
  /** Nombre de la carpeta escogida en esta PC; null = sin activar. */
  carpeta: string | null
  /** Último respaldo escrito en esta PC (ms), o 0. */
  ultimo: number
  /** Qué falta para que funcione; '' = todo bien. */
  problema: string
  elegirCarpeta: () => Promise<void>
  /** Pide el permiso otra vez (tiene que venir de un clic) y respalda. */
  reactivar: () => Promise<void>
  quitar: () => Promise<void>
}

/** `activo`: solo con la sesión de encargada, porque la operadora no puede leer los turnos de las demás. */
export function useRespaldoAuto(activo: boolean, leerTodo: () => Promise<Datos>): RespaldoAuto {
  const [carpeta, setCarpeta] = useState<Carpeta | null>(null)
  const [ultimo, setUltimo] = useState(() => Number(localStorage.getItem(CLAVE_ULTIMO)) || 0)
  const [problema, setProblema] = useState('')

  useEffect(() => {
    if (!puedeRespaldar()) return
    leerCarpeta()
      .then((c) => setCarpeta(c ?? null))
      .catch(() => {})
  }, [])

  const respaldar = useCallback(
    async (c: Carpeta) => {
      if (c.queryPermission && (await c.queryPermission({ mode: 'readwrite' })) !== 'granted') {
        setProblema('Chrome pide permiso otra vez para escribir en la carpeta.')
        return
      }
      let datos: Datos
      try {
        datos = await leerTodo()
      } catch {
        return // sin conexión: se intenta de nuevo en un minuto
      }
      try {
        await escribir(c, datos)
        const ahora = Date.now()
        localStorage.setItem(CLAVE_ULTIMO, String(ahora))
        setUltimo(ahora)
        setProblema('')
      } catch {
        setProblema(`No se pudo escribir en la carpeta "${c.name}". Revise que exista y que haya espacio.`)
      }
    },
    [leerTodo],
  )

  useEffect(() => {
    if (!activo || !carpeta) return
    const revisar = () => {
      // Se lee de localStorage por si otra ventana de esta PC ya lo hizo.
      const hecho = Number(localStorage.getItem(CLAVE_ULTIMO)) || 0
      if (Date.now() - hecho >= CADA_MS || new Date(hecho).toDateString() !== new Date().toDateString()) void respaldar(carpeta)
    }
    revisar()
    const id = window.setInterval(revisar, 60_000)
    return () => window.clearInterval(id)
  }, [activo, carpeta, respaldar])

  const elegirCarpeta = async () => {
    let c: Carpeta
    try {
      c = await elegir()!({ id: 'respaldo-cuadre', mode: 'readwrite' })
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setProblema('No se pudo usar esa carpeta. Escoja otra.')
      return // canceló
    }
    await almacen('readwrite', (s) => s.put(c, 'actual'))
    setCarpeta(c)
    await respaldar(c)
  }

  const reactivar = async () => {
    if (!carpeta) return
    if (carpeta.requestPermission) await carpeta.requestPermission({ mode: 'readwrite' })
    await respaldar(carpeta)
  }

  const quitar = async () => {
    await almacen('readwrite', (s) => s.delete('actual'))
    localStorage.removeItem(CLAVE_ULTIMO)
    setCarpeta(null)
    setUltimo(0)
    setProblema('')
  }

  return { carpeta: carpeta ? carpeta.name || 'escogida' : null, ultimo, problema, elegirCarpeta, reactivar, quitar }
}

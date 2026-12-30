import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { leerMonto, usd } from './money'

interface Props {
  /** Monto escrito y guardado. */
  value: number
  /** Monto a mostrar cuando no se está escribiendo (p. ej. ya rebajado). Al entrar se ve lo escrito. */
  mostrar?: number
  onChange: (n: number) => void
  disabled?: boolean
  label?: string
}

/** ¿Queda en la pantalla algún monto que no se entendió (y por eso no se guardó)? */
export const hayMontoMal = () => document.querySelector('input.monto-mal') !== null
export const AVISO_MONTO_MAL = 'Hay un monto en rojo que no se entiende y no se guardó. Corríjalo primero.'

/**
 * Campo de dinero. Deja escribir libremente y al salir guarda el número y lo muestra ordenado ($1,250.00).
 * Si no se entiende lo escrito, queda en rojo y no se guarda.
 */
export function MoneyInput({ value, mostrar = value, onChange, disabled, label }: Props) {
  /** Lo que se está escribiendo; null = se muestra el monto guardado. */
  const [texto, setTexto] = useState<string | null>(null)
  const [mal, setMal] = useState(false)
  const editado = useRef(false)

  // Al quedar fijo (turno cerrado, bolsa registrada) solo vale lo guardado.
  if (disabled && (texto !== null || mal)) {
    setTexto(null)
    setMal(false)
  }

  const confirmar = () => {
    // Si solo pasó por la casilla no se guarda nada: otro equipo pudo haber cambiado el monto.
    if (!editado.current && !mal) {
      setTexto(null)
      return
    }
    editado.current = false
    const n = leerMonto(texto ?? '')
    setMal(n === null)
    if (n === null) return
    setTexto(null)
    if (n !== value) onChange(n)
  }

  return (
    <>
      <input
        className={mal ? 'num monto-mal' : texto === null && mostrar < 0 ? 'num negativo' : 'num'}
        inputMode="decimal"
        aria-label={label}
        aria-invalid={mal}
        value={texto ?? (mostrar ? usd(mostrar) : '')}
        disabled={disabled}
        title={mostrar !== value ? `Escrito: ${usd(value)}` : undefined}
        placeholder="0"
        onFocus={(e) => {
          if (mal) return
          // Primero se pinta el número simple y luego se marca entero: así lo que se escriba lo reemplaza, no se le pega detrás.
          flushSync(() => setTexto(value ? String(value) : ''))
          e.target.select()
        }}
        onChange={(e) => {
          editado.current = true
          setTexto(e.target.value)
        }}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
      />
      {mal && (
        <small className="error-monto" role="alert">
          No se entiende y no se guardó. Ej.: 1250.50
        </small>
      )}
    </>
  )
}

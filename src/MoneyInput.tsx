import { useState } from 'react'

interface Props {
  value: number
  onChange: (n: number) => void
  disabled?: boolean
  entero?: boolean
  label?: string
}

/** Campo numérico que deja escribir libremente y guarda el número al salir. */
export function MoneyInput({ value, onChange, disabled, entero, label }: Props) {
  const [texto, setTexto] = useState(value ? String(value) : '')
  const [previo, setPrevio] = useState(value)

  // Si el valor cambia desde afuera, mostrar el nuevo valor.
  if (value !== previo) {
    setPrevio(value)
    setTexto(value ? String(value) : '')
  }

  const confirmar = () => {
    const n = Number(texto.replace(/[$,\s]/g, ''))
    const limpio = Number.isFinite(n) ? (entero ? Math.round(n) : Math.round(n * 100) / 100) : 0
    if (limpio !== value) onChange(limpio)
    setTexto(limpio ? String(limpio) : '')
  }

  return (
    <input
      className="num"
      inputMode="decimal"
      aria-label={label}
      value={texto}
      disabled={disabled}
      placeholder="0"
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
      }}
    />
  )
}

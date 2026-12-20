# Diseño: app de cuadre de envíos (Bodegón #7)

## Objetivo y alcance v1
Cada operadora abre su turno, entra a mano sus operaciones por compañía y al cerrar ve si le sobra o le falta
dinero. La encargada ve el resumen del día con el formato de las pestañas CUADRE DIARIO y DIA de la hoja actual.

- Turno = desde que la operadora lo abre hasta que lo cierra (no hay horario fijo).
- Varias operadoras y varios turnos por día; el día junta todos los turnos.
- Montos escritos a mano (sin importar archivos de los portales por ahora).

## Tecnología y datos
React + TypeScript + Vite. v1 guarda en el navegador (localStorage) con respaldo descargable.
v2: base de datos en la nube (por ejemplo Supabase) y usuario por operadora. Toda la persistencia está en
`src/store.ts` para poder cambiarla sin tocar las pantallas.

## Datos (USD)
| Registro | Campos |
| --- | --- |
| Compañía | nombre, tipo (envío/servicio), tiene débitos, tiene cancelados, activa |
| Operadora | nombre, PIN, activa |
| Turno | operadora, fecha, apertura, cierre, fondo inicial, efectivo contado, estado, notas |
| Línea del turno | compañía, recibos, # envíos, débitos, cancelados |
| Resumen del día | OUT por compañía, depósito, bolsas (compañía, cash, # bolsa, contó, verificado, notas) |

## Cálculo del cuadre
- Cash = efectivo contado − fondo inicial
- Entregado = cash + débitos + cancelados
- Diferencia = entregado − total recibos → Sobrante (+), Faltante (−), Cuadrado (0)
- DIA: IN = recibos del día; OUT lo escribe la encargada; PROFIT = IN − OUT.

## Pantallas
1. Entrar (operadora + PIN, o encargada).
2. Mi turno (operadora).
3. Resumen del día: CUADRE DIARIO y DIA (encargada), imprimir y CSV.
4. Historial de turnos (encargada puede reabrir).
5. Configuración: operadoras, compañías, PIN, respaldo.

## Supuestos
- El "CASH" de la hoja es el efectivo del turno sin el fondo inicial.
- MoneyGram giros y pagos se entran como una sola compañía en v1.

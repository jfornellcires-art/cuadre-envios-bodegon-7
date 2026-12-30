# Diseño: app de cuadre de envíos (Bodegón #7)

## Objetivo y alcance v1
Cada operadora abre su turno, entra a mano el cash y el débito de cada compañía (el total se suma solo) y al cerrar ve si le sobra o le falta
dinero. La encargada ve el resumen del día con el formato de las pestañas CUADRE DIARIO y DIA de la hoja actual.

- Turno = desde que la operadora lo abre hasta que lo cierra (no hay horario fijo).
- Varias operadoras y varios turnos por día; el día junta todos los turnos.
- Montos escritos a mano (sin importar archivos de los portales por ahora).

## Tecnología y datos
React + TypeScript + Vite, publicada como Cloudflare Worker con archivos estáticos.
- v1: guardaba en el navegador (localStorage).
- v2: API en el mismo Worker (`worker/api.ts`) y base de datos Cloudflare D1. Los PIN se guardan
  con hash; cada sesión dura 30 días; 5 PIN errados seguidos bloquean ese usuario 5 minutos.
  Una operadora solo ve y cambia sus propios turnos y no puede cambiar un turno cerrado.
  La encargada ve todo, cambia la configuración y los PIN, y puede reabrir turnos.
  Las pantallas se refrescan cada 30 segundos (solo hoy, el día que se ve y los turnos abiertos).

## Datos (USD)
| Registro | Campos |
| --- | --- |
| Compañía | nombre, tipo (envío/servicio), tiene débitos, tiene cancelados, activa |
| Operadora | nombre, PIN, activa |
| Turno | operadora, fecha, apertura, cierre, fondo inicial, efectivo contado, estado, notas |
| Línea del turno | compañía, cash y débito (a mano; se guarda total = cash + débito, con fee, y débito), entregas (pagos en cash) y cancelados, a mano |
| Resumen del día | OUT por compañía, depósito, bolsas (compañía, cash, # bolsa, contó, verificado, notas) |

## Cálculo del cuadre
- Cash = efectivo contado − fondo inicial
- Recibos = total entrado por compañía; cash cobrado = total − débito
- Cash que debe haber = total − débitos − entregas − cancelados en cash (los cancelados por débito van en la otra mitad del cuadro y son solo dato: no se restan); cash contado = efectivo contado, sin el fondo
- Diferencia = cash contado − cash que debe haber (en los reportes: entregado = cash + débitos + entregas, comparado con el total)
- Diferencia = entregado − total recibos → Sobrante (+), Faltante (−), Cuadrado (0)
- DIA: IN = Total de la compañía en los turnos del día, ya rebajado (cash − cancelados cash − entregas + débito − cancelados débito); OUT lo escribe la encargada; PROFIT = IN − OUT.

## Pantallas
1. Entrar (operadora + PIN, o encargada).
2. Mi turno (operadora).
3. Resumen del día: CUADRE DIARIO y DIA (encargada), imprimir y CSV.
4. Historial de turnos (encargada puede reabrir).
5. Configuración: operadoras, compañías, PIN, respaldo.

## Supuestos
- El "CASH" de la hoja es el efectivo del turno sin el fondo inicial.
- MoneyGram giros y pagos se entran como una sola compañía en v1.

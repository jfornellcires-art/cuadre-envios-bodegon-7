# Cuadre de envíos · Bodegón #7

App web para el balance y cuadre por operadora y por turno de la oficina de envíos de dinero.
Reemplaza la hoja de Google "CUADRE DIARIO". Diseño: [docs/DISENO.md](docs/DISENO.md).

## Cómo se usa

0. **Equipos autorizados:** la app solo abre en los equipos (PC o celular) que autorizó la encargada. Un equipo nuevo pide un nombre y el PIN de encargada, o un código de 6 números que la encargada genera en *Configuración › Equipos autorizados* (vale 15 minutos y una vez). Queda autorizado siempre, mientras no se borren los datos del navegador. Desde esa pantalla también se quitan equipos.
   **Desarrollador:** entra desde cualquier equipo, sin autorizarlo, con *Soy el desarrollador* y su propio PIN (8 a 12 números). Ve lo mismo que la encargada; su sesión dura 12 horas y 5 PIN errados bloquean esa entrada 24 horas. El PIN se pone, se cambia o se quita en *Configuración › PIN y respaldo*; mientras no tenga PIN, esa entrada está apagada.
1. **Primera vez:** entrar como *Encargada / Administración* con PIN `0000`.
   En **Configuración** agregar las operadoras (PIN inicial `1234`) y cambiar el PIN de encargada.
2. **Operadora:** entra con su nombre y PIN a la misma página con menú (*Mi turno › Turno de hoy*, *Mis turnos*, *Cambiar mi PIN*). En la misma página ve el menú de encargada con 🔒: al tocarlo pide el PIN de encargada y así puede hacer el cierre del día sin salir de su sesión (botón *Bloquear encargada* para cerrarlo), abre su turno (fondo inicial de caja), y en cada compañía escribe
   lo cobrado en **cash** y con **débito / tarjeta** (con fee) y las **entregas** (pagos en cash a clientes); el **total** se calcula solo (cash + débito).
   Los cancelados se escriben aparte. Al final escribe el efectivo contado. Ve en vivo si tiene
   Sobrante, Faltante o está Cuadrada. Cierra el turno.
3. **Encargada:** trabaja en una sola página con menú lateral (en el celular se abre con ☰):
   - *Inicio › Panel de hoy*: turnos abiertos, recibos y sobrante/faltante del día. Con *Fecha* se ve el panel de un día anterior; las tarjetas abren ese mismo día.
   - *Resumen del día › Cuadre diario* y *DIA (IN / OUT / PROFIT)* (con una casilla de observaciones por compañía): imprimir, exportar CSV y
     **Exportar Excel del cierre** (.xlsx con las pestañas CUADRE DIARIO y DIA, con el formato de la hoja de antes).
   - *DIA › Cerrar día* (abajo a la derecha): muestra lo que falta (OUT, bolsas, depósito, comprobación), guarda, comprueba en la nube que quedó
     guardado y vuelve al Panel. El día queda fijo; *Reabrir día* permite corregirlo. Con turnos abiertos no se puede cerrar.
   - *Semana, mes y año › Resumen de la semana* (lunes a domingo), *Resumen del mes* y *Resumen anual*: IN, OUT y PROFIT por compañía, una fila por día (o por mes) con ganancia, Valor Real,
     depositado y si el día quedó cerrado, y su Excel. Suma los mismos números de DIA, sin fórmulas propias. Al tocar un día abre DIA.
     Lee la nube solo al entrar, al cambiar de periodo o con *Actualizar*.
   - *Turnos › Abiertos ahora* e *Historial* (ver, corregir, cerrar o reabrir el turno de cualquiera; abrirlo solo puede cada operadora con su PIN).
   - *Configuración › Operadoras*, *Compañías* y *PIN y respaldo*.
   - *Espacio en la nube:* *PIN y respaldo* muestra cuánto ocupa la base de datos y el Panel de hoy avisa al llegar al 90% de 500 MB (el máximo por base en el plan gratis de Cloudflare; los 5 GB son el total de la cuenta).

### Cómo se escriben los montos

El punto es decimal (`12.50`). La coma con 1 o 2 números después también (`12,50`); con 3 números separa miles (`1,250.75`).
Al salir de la casilla el monto queda ordenado (`$1,250.75`). Lo que no se entiende (`12a`) queda en rojo, no se guarda y no deja
cerrar el turno ni el día.

### Si falla el internet

Cada cambio queda primero en la PC y se borra de ahí cuando la nube confirma. Si no llega, un aviso lo dice y la app reintenta sola,
aunque se cierre la ventana. Al reintentar solo se imponen los campos que se tocaron en esa PC. Si mientras tanto el turno o el día
se cerró en otro equipo, no se guarda y la app muestra los montos que se habían escrito. Sin internet la página no se puede abrir de cero.

### Fórmula del cuadre

- Cash = efectivo contado − fondo inicial
- Recibos de una compañía = total entrado (cash + débito, con fee); cash cobrado = total − débito
- Débito de tienda = un solo monto por turno, sin compañía; también se resta del cash que debe haber y sale como fila aparte en el Cuadre diario. En el Excel sale siempre (aunque sea 0): por turno en CUADRE DIARIO y el total del día en DIA (fila TOTAL, columna OBSERVACIONES). No cambia el cash de las bolsas (OUT − débitos de la compañía)
- En la fila Totales del turno: cash = cash − cancelados en cash − entregas; débito = débito − cancelados por débito ; la columna Total sale rebajada igual, por compañía y abajo (los cuadros de cash y débito también se ven rebajados; al entrar en el cuadro sale lo escrito; el Cuadre diario usa cash + débito sin restar). Cash que debe haber = ese total de cash − débito de tienda
- Cash que debe haber = total − débitos − débito de tienda − entregas − cancelados en cash (los cancelados por débito van en la otra mitad del cuadro y son solo dato: no se restan); cash contado = efectivo contado, sin el fondo
- IN de DIA = columna Total del turno por compañía (ya rebajada), sumada en los turnos del día; de ahí salen PROFIT, Ganancia, Valor Real y los resúmenes de mes y año. Cash de cada bolsa = OUT − débito del turno ya rebajado (débito − cancelados por débito); si da negativo no se resta
- Depósito del Bodegón (Valor Real) = Ganancia Bodegón (IN − OUT) + OUT de las compañías de OTROS (ese dinero no va en bolsas); solo se ve. Debajo, el Depósito del Bodegón se escribe a mano con # de recibo y nota, y es el que se registra
- Diferencia = cash contado − cash que debe haber (en los reportes: entregado = cash + débitos + entregas, comparado con el total)
- Diferencia = entregado − total recibos (positivo = sobrante, negativo = faltante)
- Dicho de otra forma: la caja debe tener fondo + (total − débito) − entregas.

Desde la v2 los datos se guardan en la nube (Cloudflare D1), así que la PC y el celular ven lo mismo.
Cada 30 segundos (y al volver a la pestaña) la app lee solo hoy, el día que se está viendo y los turnos abiertos; los demás
días se leen al pedirlos, para no gastar el límite diario de lecturas de Cloudflare. El historial, el respaldo y eliminar una
compañía u operadora leen todo una vez.
En *Configuración › PIN y respaldo* se puede escoger una carpeta de la PC (Chrome o Edge) para el respaldo automático: un
fichero por día, `respaldo-auto-AAAA-MM-DD.json`, renovado cada 2 horas con la sesión de encargada abierta.
Cuando se publica una versión nueva sale un aviso arriba y la app se actualiza sola a los 2 minutos sin uso, si no hay nada
a medio escribir. Si este navegador tiene datos de la v1, la encargada los puede
subir en *Configuración → Subir a la nube*.

## Para desarrollo

Requiere Node.js 20 o más nuevo.

```bash
npm install
npm run api      # Worker local con la API y una base D1 local (puerto 8788)
npm run dev      # en otra terminal: la app en http://localhost:5173 (usa la API local)
npm test         # pruebas del cálculo del cuadre
npm run typecheck
npm run build    # genera la versión final en dist/
```

La API está en `worker/api.ts` y el punto de entrada en `worker/index.ts` (Cloudflare Worker con archivos estáticos). Las tablas se crean solas la
primera vez. La base de producción se configura en `wrangler.toml`.

## Publicar en Cloudflare (Workers)

El proyecto en Cloudflare es un Worker conectado a este repo (Workers Builds):

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- `wrangler.toml` define la app (`dist/`), la API (`worker/index.ts`) y la base D1 `cuadre-bodegon` como `DB`.
- Versión de Node: la toma de `.nvmrc` (22)

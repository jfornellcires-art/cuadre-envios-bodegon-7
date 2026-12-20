# Cuadre de envíos · Bodegón #7

App web para el balance y cuadre por operadora y por turno de la oficina de envíos de dinero.
Reemplaza la hoja de Google "CUADRE DIARIO". Diseño: [docs/DISENO.md](docs/DISENO.md).

## Cómo se usa

1. **Primera vez:** entrar como *Encargada / Administración* con PIN `0000`.
   En **Configuración** agregar las operadoras (PIN inicial `1234`) y cambiar el PIN de encargada.
2. **Operadora:** entra con su nombre y PIN, abre su turno (fondo inicial de caja), escribe por compañía
   recibos, # envíos, débitos y cancelados, y al final el efectivo contado. Ve en vivo si tiene
   Sobrante, Faltante o está Cuadrada. Cierra el turno.
3. **Encargada:** en **Resumen del día** ve las pestañas *CUADRE DIARIO* (compañías × operadoras) y *DIA*
   (IN / OUT / PROFIT, ganancia, depósito, bolsas). Puede imprimir y exportar CSV.

### Fórmula del cuadre

- Cash = efectivo contado − fondo inicial
- Entregado = cash + débitos + cancelados
- Diferencia = entregado − total recibos (positivo = sobrante, negativo = faltante)

> **Importante (v1):** los datos se guardan en el navegador de la PC donde se usa la app.
> Descargue un respaldo cada día en *Configuración → Descargar respaldo*.

## Para desarrollo

Requiere Node.js 20 o más nuevo.

```bash
npm install
npm run dev      # abre la app en http://localhost:5173
npm test         # pruebas del cálculo del cuadre
npm run build    # genera la versión final en dist/
```

## Publicar en Cloudflare Pages

- Framework preset: **React (Vite)**
- Build command: `npm run build`
- Build output directory: `dist`
- Versión de Node: la toma de `.nvmrc` (22)

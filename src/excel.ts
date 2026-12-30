import type { CellObject, Row, Sheet } from "write-excel-file/browser";
import {
  sumaLinea,
  bolsasDelDia,
  cashBolsa,
  comprobarBolsas,
  explicarDiferencia,
  columnasCuadre,
  companiasVisibles,
  filasCuadreDiario,
  cuadreTurno,
  debitoTiendaDia,
  depositoCalculado,
  estadoCuadre,
  ETIQUETA_ESTADO,
  filasDia,
  totalesDia,
} from "./calc";
import type { FilaDia } from "./calc";
import { r2 } from "./money";
import { esAnio, esSemana, MESES as MESES_ES, nombreDia, nombrePeriodo, textoEstado } from "./periodo";
import type { ResumenPeriodo } from "./periodo";
import type { Datos, ResumenDia, Turno } from "./types";

/**
 * Cierre del día en Excel, con el mismo orden y colores de la hoja "CUADRE DIARIO" que usaba la oficina:
 * una pestaña CUADRE DIARIO (compañías × operadoras) y una pestaña DIA (IN / OUT / PROFIT).
 */

const VERDE = "#C4D79B"; // encabezados y nombres de compañías
const LILA = "#CCC0DA"; // columnas de operadoras
const AMARILLO = "#FFFF99"; // totales
const AZUL = "#B7DEE8"; // ganancia y depósito
const ROJO = "#C00000";
const MONEDA = "#,##0.00";
const AMARILLO_NEGRITA = {
  backgroundColor: AMARILLO,
  fontWeight: "bold",
} as const;
const BORDE = { borderStyle: "thin", borderColor: "#808080" };

const DIAS = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];
const MESES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function tituloFecha(fecha: string) {
  const [y, m, d] = fecha.split("-").map(Number);
  const dia = new Date(y, m - 1, d).getDay();
  return { dia: DIAS[dia], fecha: `${MESES[m - 1]} ${d} ${y}` };
}

type Estilo = Record<string, unknown>;
const txt = (value: string, estilo: Estilo = {}) =>
  ({ value, type: String, ...BORDE, ...estilo }) as CellObject;
const num = (value: number, estilo: Estilo = {}) =>
  ({
    value: r2(value),
    type: Number,
    format: MONEDA,
    ...BORDE,
    ...estilo,
  }) as CellObject;
const vacio = (estilo: Estilo = {}) =>
  ({ value: null, ...BORDE, ...estilo }) as unknown as CellObject;
const enc = (value: string, extra: Estilo = {}) =>
  txt(value, {
    fontWeight: "bold",
    backgroundColor: VERDE,
    align: "center",
    ...extra,
  });

export function hojaCuadre(
  datos: Datos,
  fecha: string,
  turnos: Turno[],
): Sheet<never> {
  // Una columna por turno: si una operadora hizo dos turnos, salen separados (YANET T1, YANET T2).
  const cols = columnasCuadre(datos.operadoras, turnos).map((c) => ({
    nombre: c.nombre.toUpperCase(),
    turnos: [c.turno],
  }));
  // Sin compañías sin operaciones ni filas en cero (igual que la pantalla).
  const filas = filasCuadreDiario(datos.companias, turnos);
  const companias = filas.companias;
  const n = cols.length;
  const t = tituloFecha(fecha);

  const fila = (
    etiqueta: CellObject,
    vals: number[],
    estiloNum: Estilo = {},
  ): Row => [
    etiqueta,
    ...vals.map((v) => num(v, { backgroundColor: LILA, ...estiloNum })),
    num(r2(vals.reduce((a, b) => a + b, 0)), {
      backgroundColor: VERDE,
      fontWeight: "bold",
    }),
  ];
  const nombreCo = (s: string, extra: Estilo = {}) =>
    txt(s.toUpperCase(), {
      fontWeight: "bold",
      backgroundColor: VERDE,
      ...extra,
    });

  const cuadres = cols.map((c) => {
    const cs = c.turnos.map(cuadreTurno);
    const s = (
      k:
        | "totalRecibos"
        | "cash"
        | "totalDebitos"
        | "debitoTienda"
        | "totalEntregas"
        | "canceladosCash"
        | "entregado"
        | "diferencia",
    ) => r2(cs.reduce((a, x) => a + x[k], 0));
    return {
      recibos: s("totalRecibos"),
      cash: s("cash"),
      debitos: s("totalDebitos"),
      tienda: s("debitoTienda"),
      entregas: s("totalEntregas"),
      cancelados: s("canceladosCash"),
      entregado: s("entregado"),
      diferencia: s("diferencia"),
    };
  });
  const totalDif = r2(cuadres.reduce((a, c) => a + c.diferencia, 0));
  const { conDebitos, conCancelados, conCanceladosDebito, conEntregas } = filas;
  const segundo = cuadres.map((c) => r2(c.entregas + c.cancelados));
  const haySegundo = segundo.some((v) => v !== 0);

  const data: Row[] = [
    [
      txt(t.dia, { fontWeight: "bold", fontSize: 14 }),
      txt(t.fecha, {
        fontWeight: "bold",
        fontSize: 14,
        align: "center",
        columnSpan: n + 1,
      }),
      ...Array(n).fill(null),
    ],
    [
      enc("COMPANY"),
      ...cols.map((c) => enc(c.nombre, { backgroundColor: LILA })),
      enc("SUBTOTAL"),
    ],
    ...companias.map((co) =>
      fila(
        nombreCo(co.nombre),
        cols.map((c) => sumaLinea(c.turnos, co.id, "recibos")),
      ),
    ),
    fila(
      nombreCo("TOTAL RECIBOS", { backgroundColor: AMARILLO }),
      cuadres.map((c) => c.recibos),
      AMARILLO_NEGRITA,
    ),
    [],
    fila(
      nombreCo("CASH"),
      cuadres.map((c) => c.cash),
    ),
    ...conDebitos.map((co) =>
      fila(
        nombreCo(`DEBITOS ${co.nombre}`, { textColor: ROJO }),
        cols.map((c) => sumaLinea(c.turnos, co.id, "debitos")),
      ),
    ),
    // Sale siempre, aunque esté en cero.
    fila(
      nombreCo("DEBITO DE TIENDA", { textColor: ROJO }),
      cuadres.map((c) => c.tienda),
    ),
    fila(
      nombreCo("SUBTOTAL", { backgroundColor: AMARILLO }),
      cuadres.map((c) => r2(c.cash + c.debitos + c.tienda)),
      AMARILLO_NEGRITA,
    ),
    [],
    ...conCancelados.map((co) =>
      fila(
        nombreCo(`CANCELADOS ${co.nombre}`),
        cols.map((c) => sumaLinea(c.turnos, co.id, "canceladosCash")),
      ),
    ),
    // Solo dato: lo cancelado por débito no sale de la caja ni entra en el TOTAL.
    ...conCanceladosDebito.map((co) =>
      fila(
        nombreCo(`CANCELADOS ${co.nombre} (DEBITO, NO SE RESTA)`, {
          wrap: true,
        }),
        cols.map((c) => sumaLinea(c.turnos, co.id, "canceladosDebito")),
      ),
    ),
    ...conEntregas.map((co) =>
      fila(
        nombreCo(`ENTREGAS ${co.nombre}`),
        cols.map((c) => sumaLinea(c.turnos, co.id, "entregas")),
      ),
    ),
    // Los dos SUBTOTAL suman el TOTAL; el segundo no sale si está en cero.
    ...(haySegundo
      ? [
          fila(
            nombreCo("SUBTOTAL (ENTREGAS + CANCELADOS CASH)", {
              backgroundColor: AMARILLO,
              wrap: true,
            }),
            segundo,
            AMARILLO_NEGRITA,
          ),
        ]
      : []),
    ...(haySegundo || conCanceladosDebito.length ? [[]] : []),
    fila(
      nombreCo("TOTAL", { backgroundColor: AMARILLO }),
      cuadres.map((c) => c.entregado),
      AMARILLO_NEGRITA,
    ),
    [
      txt("SOBRANTE / FALTANTE", {
        fontWeight: "bold",
        backgroundColor: "#00B050",
        textColor: "#FFFFFF",
      }),
      ...cuadres.map((c) =>
        num(c.diferencia, {
          fontWeight: "bold",
          backgroundColor: LILA,
          textColor:
            estadoCuadre(c.diferencia) === "faltante" ? ROJO : "#006100",
        }),
      ),
      num(totalDif, {
        fontWeight: "bold",
        backgroundColor: "#00B050",
        textColor: "#FFFFFF",
      }),
    ],
    [
      txt("RESULTADO", { fontWeight: "bold" }),
      ...cuadres.map((c) =>
        txt(ETIQUETA_ESTADO[estadoCuadre(c.diferencia)], { align: "center" }),
      ),
      txt(ETIQUETA_ESTADO[estadoCuadre(totalDif)], {
        align: "center",
        fontWeight: "bold",
      }),
    ],
  ];

  return {
    sheet: `CUADRE DIARIO ${Number(fecha.slice(8))}`,
    data,
    columns: [{ width: 26 }, ...cols.map(() => ({ width: 14 })), { width: 14 }],
    stickyRowsCount: 2,
  };
}

export function hojaDia(
  datos: Datos,
  fecha: string,
  turnos: Turno[],
  resumen: ResumenDia | undefined,
): Sheet<never> {
  const companias = companiasVisibles(datos.companias, turnos, resumen);
  const filas = filasDia(companias, turnos, resumen);
  const envios = filas.filter((f) => f.compania.tipo === "envio");
  const otros = filas.filter((f) => f.compania.tipo === "servicio");
  const tE = totalesDia(envios);
  const tO = totalesDia(otros);
  const ganancia = r2(tE.profit + tO.profit);
  const t = tituloFecha(fecha);
  // OBSERVACIONES ocupa dos columnas (E y F) para que VERIFY, en la tabla de bolsas, sea angosta.
  // Excel no ajusta solo el alto de celdas combinadas, por eso se calcula.
  const observacion = (texto: string): Row => [
    texto
      ? txt(texto, {
          columnSpan: 2,
          wrap: true,
          height: 15 * Math.ceil(texto.length / 40),
        })
      : vacio({ columnSpan: 2 }),
    null,
  ];
  const encObservaciones: Row = [
    enc("OBSERVACIONES", { backgroundColor: LILA, columnSpan: 2 }),
    null,
  ];
  const filaDia = (f: FilaDia): Row => [
    txt(f.compania.nombre.toUpperCase(), {
      fontWeight: "bold",
      backgroundColor: VERDE,
    }),
    num(f.in),
    num(f.out),
    num(f.profit, { fontWeight: "bold" }),
    ...observacion(f.observacion),
  ];
  const total = (
    etq: string,
    x: { in: number; out: number; profit: number },
    ultima: CellObject = vacio({ backgroundColor: AMARILLO, columnSpan: 2 }),
  ): Row => [
    txt(etq, { fontWeight: "bold", backgroundColor: AMARILLO }),
    num(x.in, AMARILLO_NEGRITA),
    num(x.out, AMARILLO_NEGRITA),
    num(x.profit, AMARILLO_NEGRITA),
    ultima,
    null,
  ];
  const nombre = (id: string) =>
    datos.companias.find((c) => c.id === id)?.nombre.toUpperCase() ?? "";

  const data: Row[] = [
    [
      txt(t.dia, { fontWeight: "bold", fontSize: 14 }),
      txt(t.fecha, {
        fontWeight: "bold",
        fontSize: 14,
        align: "center",
        columnSpan: 5,
      }),
      null,
      null,
      null,
      null,
    ],
    [
      enc("COMPANY"),
      enc("IN"),
      enc("OUT"),
      enc("PROFIT"),
      ...encObservaciones,
    ],
    ...envios.map(filaDia),
    // Débito de tienda del día en la casilla de observaciones del total (pedido del usuario).
    // El rótulo va en el formato, así la celda sigue siendo un número.
    total(
      "TOTAL",
      tE,
      num(debitoTiendaDia(turnos), {
        ...AMARILLO_NEGRITA,
        textColor: ROJO,
        align: "center",
        columnSpan: 2,
        format: '"DEBITO DE TIENDA:  "#,##0.00',
      }),
    ),
    [],
    [enc("OTROS"), enc("IN"), enc("OUT"), enc("PROFIT"), ...encObservaciones],
    ...otros.map(filaDia),
    total("TOTAL", tO),
    [],
    [
      txt("GANANCIA BODEGON", {
        fontWeight: "bold",
        backgroundColor: AZUL,
        columnSpan: 2,
      }),
      null,
      num(ganancia, { fontWeight: "bold" }),
    ],
    [
      txt("DEPOSITO DEL BODEGON (VALOR REAL)", {
        fontWeight: "bold",
        backgroundColor: AZUL,
        columnSpan: 2,
      }),
      null,
      num(depositoCalculado(datos.companias, turnos, resumen).total, { fontWeight: "bold" }),
    ],
    [
      txt("DEPOSITO DEL BODEGON", {
        fontWeight: "bold",
        backgroundColor: AZUL,
        columnSpan: 2,
      }),
      null,
      num(resumen?.deposito ?? 0, { fontWeight: "bold" }),
      txt(resumen?.depositoNumero ? `# ${resumen.depositoNumero}` : ""),
      txt(
        resumen?.depositoRegistrado
          ? `REGISTRADO ${resumen.depositoRegistrado}`
          : "SIN REGISTRAR",
        {
          color: resumen?.depositoRegistrado ? "#15803D" : ROJO,
          columnSpan: 2,
        },
      ),
      null,
      txt(resumen?.depositoNota ?? ""),
    ],
    [],
    [
      enc("COMPANY", { backgroundColor: LILA }),
      enc("CASH", { backgroundColor: LILA }),
      enc("# BAG", { backgroundColor: LILA }),
      enc("COUNT", { backgroundColor: LILA }),
      enc("VERIFY", { backgroundColor: LILA }),
      enc("NOTES", { backgroundColor: LILA }),
      enc("REGISTRADA", { backgroundColor: LILA }),
    ],
    ...bolsasDelDia(companias, turnos, resumen).map(
      (b): Row => [
        txt(nombre(b.companiaId), { fontWeight: "bold" }),
        num(cashBolsa(b, turnos, resumen)),
        txt(b.numero),
        txt(b.contadoPor.toUpperCase(), { align: "center" }),
        txt(b.verificado ? "OK" : "", { align: "center" }),
        txt(b.notas),
        txt(b.registrada ? b.registrada : "SIN REGISTRAR", {
          color: b.registrada ? "#15803D" : ROJO,
        }),
      ],
    ),
    [],
    ...filasComprobacion(comprobarBolsas(companias, turnos, resumen)),
  ];

  return {
    sheet: `DIA ${Number(fecha.slice(8))}`,
    data,
    columns: [
      { width: 22 },
      { width: 14 },
      { width: 14 },
      { width: 14 },
      { width: 11 },
      { width: 24 },
      { width: 16 },
    ],
    stickyRowsCount: 2,
  };
}

function filasComprobacion(c: ReturnType<typeof comprobarBolsas>): Row[] {
  const etq = (t: string, extra = {}) => txt(t, { fontWeight: "bold", columnSpan: 3, ...extra });
  const fila = (t: string, v: number, extra = {}): Row => [etq(t, extra), null, null, num(v, { fontWeight: "bold", ...extra })];
  const color = (d: number) => ({ color: Math.abs(d) < 0.005 ? "#15803D" : ROJO });
  const usd = (n: number) => `$${n.toFixed(2)}`;
  return [
    [enc("COMPROBACION DE BOLSAS", { backgroundColor: LILA, columnSpan: 4 }), null, null, null],
    fila("EFECTIVO DEL DIA", c.efectivo),
    ...(c.debitoTienda ? [fila("INCLUYE DEBITO DE TIENDA", c.debitoTienda)] : []),
    ...(c.debitoNegativo ? [fila("YA RESTADO DEBITO EN NEGATIVO", c.debitoNegativo)] : []),
    fila("TOTAL BOLSAS", c.totalBolsas),
    fila("QUEDA DESPUES DE LAS BOLSAS", c.queda),
    fila("DEBERIA QUEDAR (GANANCIA BODEGON)", c.deberia),
    fila(Math.abs(c.diferencia) < 0.005 ? "DIFERENCIA (CUADRA)" : "DIFERENCIA", c.diferencia, color(c.diferencia)),
    ...explicarDiferencia(c, usd).map((f): Row => [txt(f, { columnSpan: 6, color: ROJO }), null, null, null, null, null]),
  ];
}

/** Las dos pestañas del cierre de un día. */
export function hojasCierre(datos: Datos, fecha: string): Sheet<never>[] {
  const turnos = datos.turnos.filter((t) => t.fecha === fecha);
  return [
    hojaCuadre(datos, fecha, turnos),
    hojaDia(datos, fecha, turnos, datos.resumenes[fecha]),
  ];
}

/** Genera y descarga el archivo .xlsx (la librería se carga solo cuando se usa). */
export async function descargarCierreExcel(datos: Datos, fecha: string) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(hojasCierre(datos, fecha), {
    fontFamily: "Calibri",
    fontSize: 11,
  }).toFile(`CUADRE DIARIO ${fecha}.xlsx`);
}

/** Resumen de una semana, un mes o un año: una pestaña por compañía y otra por día (o por mes). */
export function hojasPeriodo(r: ResumenPeriodo): Sheet<never>[] {
  const titulo = (columnas: number): Row => [
    txt(nombrePeriodo(r.periodo).toUpperCase(), {
      fontWeight: "bold",
      fontSize: 14,
      align: "center",
      columnSpan: columnas,
    }),
    ...Array(columnas - 1).fill(null),
  ];
  const nombre = (s: string) => txt(s.toUpperCase(), { fontWeight: "bold", backgroundColor: VERDE });
  const totalTxt = (s: string) => txt(s, AMARILLO_NEGRITA);
  const tabla = (encabezado: string, filas: FilaDia[]): Row[] => {
    const t = totalesDia(filas);
    return [
      [enc(encabezado), enc("IN"), enc("OUT"), enc("PROFIT")],
      ...filas.map((f): Row => [nombre(f.compania.nombre), num(f.in), num(f.out), num(f.profit, { fontWeight: "bold" })]),
      [totalTxt("TOTAL"), num(t.in, AMARILLO_NEGRITA), num(t.out, AMARILLO_NEGRITA), num(t.profit, AMARILLO_NEGRITA)],
    ];
  };
  const dato = (etiqueta: string, valor: number): Row => [
    txt(etiqueta, { fontWeight: "bold", backgroundColor: AZUL, columnSpan: 3 }),
    null,
    null,
    num(valor, { fontWeight: "bold" }),
  ];

  const compania: Row[] = [
    titulo(4),
    ...tabla("COMPANY", r.envios),
    [],
    ...tabla("OTROS", r.otros),
    [],
    dato("GANANCIA BODEGON", r.total.profit),
    dato("DEBIA DEPOSITARSE (VALOR REAL)", r.total.valorReal),
    dato("DEPOSITADO", r.total.deposito),
    ...(r.total.sinRegistrar ? [dato("DEL DEPOSITADO, SIN REGISTRAR", r.total.sinRegistrar)] : []),
  ];

  const montos = (x: ResumenPeriodo["total"], estilo: Estilo = {}): Row => [
    num(x.in, estilo),
    num(x.out, estilo),
    num(x.profit, { fontWeight: "bold", ...estilo }),
    num(x.valorReal, estilo),
    num(x.deposito, estilo),
  ];
  const encMontos = [enc("IN"), enc("OUT"), enc("GANANCIA"), enc("VALOR REAL"), enc("DEPOSITADO")];
  const porDia = !esAnio(r.periodo);
  const detalle: Row[] = porDia
    ? [
        titulo(8),
        [enc("DIA"), ...encMontos, enc("# RECIBO"), enc("ESTADO")],
        ...r.dias.map((d): Row => [
          nombre(nombreDia(d.fecha, esSemana(r.periodo))),
          ...(d.estado === "sin-turnos" ? Array.from({ length: 5 }, () => vacio()) : montos(d)),
          txt(d.numero),
          txt((textoEstado(d) + (d.sinRegistrar ? " · depósito sin registrar" : "")).toUpperCase(), {
            wrap: true,
            textColor: d.estado === "cerrado" && !d.sinRegistrar ? "#15803D" : d.estado === "sin-turnos" ? "#808080" : ROJO,
          }),
        ]),
        [totalTxt("TOTAL"), ...montos(r.total, AMARILLO_NEGRITA), vacio(AMARILLO_NEGRITA), vacio(AMARILLO_NEGRITA)],
      ]
    : [
        titulo(8),
        [enc("MES"), ...encMontos, enc("DIAS CON TURNOS"), enc("DIAS CERRADOS")],
        ...r.meses.map((m): Row => [
          nombre(MESES_ES[Number(m.mes.slice(5)) - 1]),
          ...montos(m),
          num(m.dias, { format: "0" }),
          num(m.cerrados, { format: "0", textColor: m.cerrados < m.dias ? ROJO : "#15803D" }),
        ]),
        [
          totalTxt("TOTAL"),
          ...montos(r.total, AMARILLO_NEGRITA),
          num(r.meses.reduce((a, m) => a + m.dias, 0), { ...AMARILLO_NEGRITA, format: "0" }),
          num(r.meses.reduce((a, m) => a + m.cerrados, 0), { ...AMARILLO_NEGRITA, format: "0" }),
        ],
      ];

  const ancho = (w: number) => ({ width: w });
  return [
    { sheet: "POR COMPANIA", data: compania, columns: [22, 14, 14, 14].map(ancho), stickyRowsCount: 1 },
    {
      sheet: porDia ? "POR DIA" : "POR MES",
      data: detalle,
      columns: [14, 14, 14, 14, 14, 14, 18, porDia ? 38 : 16].map(ancho),
      orientation: "landscape",
      stickyRowsCount: 2,
    },
  ];
}

export async function descargarPeriodoExcel(r: ResumenPeriodo) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(hojasPeriodo(r), {
    fontFamily: "Calibri",
    fontSize: 11,
  }).toFile(`RESUMEN ${nombrePeriodo(r.periodo).toUpperCase()}.xlsx`);
}

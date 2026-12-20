import type { Compania, Datos } from './types'

const c = (
  id: string,
  nombre: string,
  tipo: Compania['tipo'],
  tieneDebitos = false,
  tieneCancelados = false,
): Compania => ({ id, nombre, tipo, tieneDebitos, tieneCancelados, activa: true })

/** Compañías tomadas de la hoja "CUADRE DIARIO" actual de la oficina. */
export const COMPANIAS_INICIALES: Compania[] = [
  c('intermex', 'Intermex', 'envio', true, true),
  c('maxi', 'Maxi', 'envio', false, true),
  c('viamericas', 'Viamericas', 'envio', true),
  c('money-order', 'Money Order', 'envio'),
  c('vigo', 'Vigo', 'envio', true, true),
  c('moneygram', 'MoneyGram', 'envio', true, true),
  c('ria', 'Ria', 'envio', true, true),
  c('ria-bill', 'Ria Bill', 'envio'),
  c('guatecargo', 'Guatecargo', 'envio'),
  c('colocar', 'Colocar', 'envio'),
  c('boss', 'Boss', 'servicio'),
  c('sin-pin', 'Sin Pin', 'servicio'),
  c('apostillas', 'Apostillas', 'servicio'),
  c('copias', 'Copias', 'servicio'),
  c('fax', 'Fax', 'servicio'),
]

export function datosIniciales(): Datos {
  return {
    version: 1,
    companias: COMPANIAS_INICIALES.map((x) => ({ ...x })),
    operadoras: [],
    turnos: [],
    resumenes: {},
    pinAdmin: '0000',
  }
}

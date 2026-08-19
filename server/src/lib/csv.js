/**
 * Generación de CSV para abrir en Excel.
 *
 * Dos detalles que marcan la diferencia entre un fichero que se abre bien y uno
 * que llega con los acentos rotos y todo en una columna:
 *   - separador `;`, que es el que espera Excel en configuración española;
 *   - marca BOM al principio, para que Excel reconozca que es UTF-8.
 */
const BOM = '﻿';

/** Escapa un valor: comillas dobladas y entrecomillado si contiene separadores. */
const celda = (valor) => {
  if (valor === null || valor === undefined) return '';
  const texto = String(valor);
  return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

export const construirCsv = (cabeceras, filas) =>
  BOM +
  [cabeceras, ...filas].map((fila) => fila.map(celda).join(';')).join('\r\n') +
  '\r\n';

/** Número decimal con coma, como espera Excel en español. */
export const numeroEs = (valor) =>
  valor === null || valor === undefined ? '' : String(valor).replace('.', ',');

/** Nombre de fichero seguro y descriptivo. */
export const nombreFichero = (prefijo, range) =>
  `${prefijo}_${range.startDate}_a_${range.endDate}.csv`;

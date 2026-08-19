/**
 * Manejo de fechas y zonas horarias.
 *
 * Regla del proyecto: todo se ALMACENA en UTC y se INTERPRETA en la zona
 * horaria de la empresa (Company.timezone). Sin esto, los cambios de hora de
 * marzo y octubre descuadran los totales semanales y mensuales.
 */
import { DateTime } from 'luxon';
import { badRequest } from './errors.js';

export const DEFAULT_TIMEZONE = 'Europe/Madrid';

/** Fecha local (YYYY-MM-DD) a la que pertenece un instante en una zona dada. */
export const localDateOf = (date, timezone) =>
  DateTime.fromJSDate(date, { zone: timezone }).toISODate();

/** Convierte 'YYYY-MM-DD' + zona en el instante UTC de su medianoche local. */
export const startOfLocalDay = (isoDate, timezone) => {
  const dt = DateTime.fromISO(isoDate, { zone: timezone }).startOf('day');
  if (!dt.isValid) throw badRequest('FECHA_INVALIDA', `Fecha no válida: ${isoDate}`);
  return dt;
};

/**
 * Rango [desde, hasta) para un periodo, expresado en instantes UTC.
 * `period`: 'day' | 'week' | 'month'. La semana empieza en lunes (norma ISO,
 * que es además la semana laboral española).
 */
export const periodRange = (period, isoDate, timezone) => {
  const anchor = startOfLocalDay(isoDate, timezone);
  const unit = { day: 'day', week: 'week', month: 'month' }[period];
  if (!unit) throw badRequest('PERIODO_INVALIDO', `Periodo no válido: ${period}`);

  const start = anchor.startOf(unit);
  const end = start.plus({ [`${unit}s`]: 1 });

  return {
    period,
    timezone,
    startDate: start.toISODate(),
    endDate: end.minus({ days: 1 }).toISODate(),
    from: start.toJSDate(),
    to: end.toJSDate(),
  };
};

/** Rango libre entre dos fechas locales, ambas inclusive. */
export const explicitRange = (fromIso, toIso, timezone) => {
  const start = startOfLocalDay(fromIso, timezone);
  const end = startOfLocalDay(toIso, timezone).plus({ days: 1 });
  if (end <= start) {
    throw badRequest('RANGO_INVALIDO', 'La fecha final debe ser igual o posterior a la inicial.');
  }
  if (end.diff(start, 'days').days > 400) {
    throw badRequest('RANGO_DEMASIADO_AMPLIO', 'El rango no puede superar los 400 días.');
  }
  return {
    period: 'custom',
    timezone,
    startDate: start.toISODate(),
    endDate: end.minus({ days: 1 }).toISODate(),
    from: start.toJSDate(),
    to: end.toJSDate(),
  };
};

/**
 * Resuelve el rango a consultar a partir de los parámetros de la petición.
 * Acepta `?period=week&date=2026-08-19` o `?from=...&to=...`.
 */
export const resolveRange = (query, timezone, now = new Date()) => {
  const today = DateTime.fromJSDate(now, { zone: timezone }).toISODate();
  if (query.from || query.to) {
    return explicitRange(query.from ?? today, query.to ?? query.from ?? today, timezone);
  }
  return periodRange(query.period ?? 'week', query.date ?? today, timezone);
};

/** Lista de fechas locales (YYYY-MM-DD) contenidas en un rango [from, to). */
export const listLocalDates = (from, to, timezone) => {
  const dates = [];
  let cursor = DateTime.fromJSDate(from, { zone: timezone }).startOf('day');
  const end = DateTime.fromJSDate(to, { zone: timezone });
  while (cursor < end) {
    dates.push(cursor.toISODate());
    cursor = cursor.plus({ days: 1 }); // consciente de cambios de hora
  }
  return dates;
};

/**
 * Parte un intervalo en tramos que no crucen la medianoche local.
 * Es lo que permite repartir correctamente un turno de noche entre dos días.
 */
export const splitByLocalDay = (start, end, timezone) => {
  const segments = [];
  let cursor = DateTime.fromJSDate(start, { zone: timezone });
  const finish = DateTime.fromJSDate(end, { zone: timezone });

  while (cursor < finish) {
    const nextMidnight = cursor.startOf('day').plus({ days: 1 });
    const segmentEnd = nextMidnight < finish ? nextMidnight : finish;
    segments.push({
      date: cursor.toISODate(),
      start: cursor.toJSDate(),
      end: segmentEnd.toJSDate(),
      ms: segmentEnd.toMillis() - cursor.toMillis(),
    });
    cursor = segmentEnd;
  }
  return segments;
};

/** Índice del día de la semana en base lunes=0 … domingo=6. */
export const weekdayIndex = (isoDate, timezone) =>
  DateTime.fromISO(isoDate, { zone: timezone }).weekday - 1;

/** Milisegundos a horas con dos decimales (formato de todos los informes). */
export const msToHours = (ms) => Math.round((ms / 3_600_000) * 100) / 100;

/**
 * Motor de cálculo de jornadas: convierte una lista de fichajes en sesiones,
 * horas trabajadas y horas de pausa.
 *
 * Decisiones de criterio (importantes para que los informes sean defendibles):
 *
 *  - Una sesión ABIERTA del día en curso cuenta hasta "ahora" (contador vivo).
 *  - Una sesión que quedó abierta y ya no es plausible (más de
 *    OPEN_SESSION_MAX_HOURS sin fichar salida) NO suma horas: se marca como
 *    incompleta. Nunca inventamos horas que nadie ha registrado; el hueco se
 *    arregla con una incidencia, que es lo que deja rastro.
 *  - El tiempo de pausa no cuenta como trabajado.
 */
import { splitByLocalDay, msToHours, listLocalDates, weekdayIndex, localDateOf } from './time.js';

/** A partir de aquí, una sesión sin salida se considera un olvido, no trabajo. */
export const OPEN_SESSION_MAX_HOURS = 16;

export const STATE = {
  OUT: 'OUT', // fuera de jornada
  WORKING: 'WORKING', // fichado y trabajando
  ON_BREAK: 'ON_BREAK', // en pausa
};

/** Fichajes que se pueden registrar desde cada estado. */
export const ALLOWED_TRANSITIONS = {
  [STATE.OUT]: ['CLOCK_IN'],
  [STATE.WORKING]: ['BREAK_START', 'CLOCK_OUT'],
  [STATE.ON_BREAK]: ['BREAK_END'],
};

const ms = (a, b) => b.getTime() - a.getTime();

/**
 * Reconstruye las sesiones de trabajo a partir de fichajes ya filtrados
 * (sin anulados) y ordenados de más antiguo a más reciente.
 *
 * Es tolerante con secuencias incoherentes: los datos pueden quedar raros tras
 * correcciones por incidencia, y un informe nunca debe reventar por ello.
 */
export const buildSessions = (entries, now = new Date()) => {
  const sessions = [];
  let state = STATE.OUT;
  let session = null;
  let openBreak = null;

  const closeSession = (end, endEntryId, { incomplete = false } = {}) => {
    if (!session) return;
    if (openBreak) {
      openBreak.end = end;
      openBreak.open = false;
      openBreak = null;
    }
    session.end = end;
    session.endEntryId = endEntryId;
    session.open = false;
    session.incomplete = incomplete;
    sessions.push(session);
    session = null;
  };

  for (const entry of entries) {
    const at = entry.occurredAt;

    switch (entry.type) {
      case 'CLOCK_IN':
        // Una entrada con una sesión ya abierta significa que falta la salida.
        if (session) closeSession(at, null, { incomplete: true });
        session = {
          startEntryId: entry.id,
          start: at,
          end: null,
          endEntryId: null,
          open: true,
          incomplete: false,
          breaks: [],
        };
        state = STATE.WORKING;
        break;

      case 'BREAK_START':
        if (!session || openBreak) break; // fichaje huérfano: se ignora en el cálculo
        openBreak = { start: at, end: null, open: true };
        session.breaks.push(openBreak);
        state = STATE.ON_BREAK;
        break;

      case 'BREAK_END':
        if (!openBreak) break;
        openBreak.end = at;
        openBreak.open = false;
        openBreak = null;
        state = STATE.WORKING;
        break;

      case 'CLOCK_OUT':
        if (!session) break;
        closeSession(at, entry.id);
        state = STATE.OUT;
        break;

      default:
        break;
    }
  }

  // Sesión que sigue abierta al final de los datos.
  let openSince = null;
  if (session) {
    const elapsedHours = ms(session.start, now) / 3_600_000;
    if (elapsedHours > OPEN_SESSION_MAX_HOURS) {
      // Olvido de salida: se conserva visible pero no suma horas.
      closeSession(session.start, null, { incomplete: true });
      state = STATE.OUT;
    } else {
      openSince = session.start;
      session.end = now;
      session.open = true;
      if (openBreak) openBreak.end = now;
      sessions.push(session);
    }
  }

  return { sessions, state, openSince };
};

/** Tramos efectivamente trabajados de una sesión (la sesión menos sus pausas). */
const workIntervalsOf = (session) => {
  if (session.incomplete) return [];
  const intervals = [];
  let cursor = session.start;

  for (const pause of session.breaks) {
    const pauseStart = pause.start;
    const pauseEnd = pause.end ?? session.end;
    if (pauseStart > cursor) intervals.push({ start: cursor, end: pauseStart });
    if (pauseEnd > cursor) cursor = pauseEnd;
  }
  if (session.end > cursor) intervals.push({ start: cursor, end: session.end });
  return intervals;
};

const breakIntervalsOf = (session) => {
  if (session.incomplete) return [];
  return session.breaks
    .map((pause) => ({ start: pause.start, end: pause.end ?? session.end }))
    .filter((interval) => interval.end > interval.start);
};

/**
 * Reparte las sesiones por día local y devuelve los totales de cada uno.
 * Un turno que cruza medianoche se reparte entre los dos días que toca.
 */
export const totalsByDay = (sessions, timezone) => {
  const byDate = new Map();

  const ensure = (date) => {
    if (!byDate.has(date)) {
      byDate.set(date, { date, workedMs: 0, breakMs: 0, sessions: 0, incomplete: false });
    }
    return byDate.get(date);
  };

  for (const session of sessions) {
    // Una sesión se imputa al día local de su fichaje de entrada. Se calcula
    // directamente y no a partir de los tramos, porque una sesión incompleta
    // tiene duración cero y no produce ningún tramo.
    const startDate = localDateOf(session.start, timezone);
    ensure(startDate).sessions += 1;

    if (session.incomplete) {
      ensure(startDate).incomplete = true;
      continue;
    }

    for (const interval of workIntervalsOf(session)) {
      for (const segment of splitByLocalDay(interval.start, interval.end, timezone)) {
        ensure(segment.date).workedMs += segment.ms;
      }
    }
    for (const interval of breakIntervalsOf(session)) {
      for (const segment of splitByLocalDay(interval.start, interval.end, timezone)) {
        ensure(segment.date).breakMs += segment.ms;
      }
    }
  }

  return byDate;
};

/**
 * Jornada teórica del usuario. Versión simple acordada para el MVP: reparto
 * lineal de las horas semanales entre los días laborables (lunes en adelante).
 * No contempla festivos, turnos ni jornadas intensivas: eso llega en fase 2.
 */
export const targetsFor = (user, company) => {
  const weeklyHours = Number(user.weeklyHoursTarget ?? company.defaultWeeklyHours);
  const workdays = Number(user.workdaysPerWeek ?? company.defaultWorkdaysPerWeek);
  return {
    weeklyHours,
    workdaysPerWeek: workdays,
    dailyHours: workdays > 0 ? Math.round((weeklyHours / workdays) * 100) / 100 : 0,
  };
};

/** Horas teóricas que corresponden a un rango de fechas. */
export const expectedHoursForRange = (range, targets) => {
  const dates = listLocalDates(range.from, range.to, range.timezone);
  const workdays = dates.filter(
    (date) => weekdayIndex(date, range.timezone) < targets.workdaysPerWeek,
  );
  return Math.round(workdays.length * targets.dailyHours * 100) / 100;
};

/**
 * Informe completo de un usuario para un rango: totales, desglose diario y
 * balance frente a la jornada teórica.
 */
export const buildReport = ({ entries, range, user, company, now = new Date() }) => {
  const { sessions, state, openSince } = buildSessions(entries, now);
  const byDay = totalsByDay(sessions, range.timezone);
  const targets = targetsFor(user, company);

  const days = listLocalDates(range.from, range.to, range.timezone).map((date) => {
    const totals = byDay.get(date) ?? { workedMs: 0, breakMs: 0, sessions: 0, incomplete: false };
    return {
      date,
      workedHours: msToHours(totals.workedMs),
      breakHours: msToHours(totals.breakMs),
      sessions: totals.sessions,
      incomplete: totals.incomplete,
      isWorkday: weekdayIndex(date, range.timezone) < targets.workdaysPerWeek,
    };
  });

  const workedHours = Math.round(days.reduce((sum, d) => sum + d.workedHours, 0) * 100) / 100;
  const breakHours = Math.round(days.reduce((sum, d) => sum + d.breakHours, 0) * 100) / 100;
  const expectedHours = expectedHoursForRange(range, targets);

  return {
    range: {
      period: range.period,
      startDate: range.startDate,
      endDate: range.endDate,
      timezone: range.timezone,
    },
    state,
    openSince,
    targets,
    totals: {
      workedHours,
      breakHours,
      expectedHours,
      balanceHours: Math.round((workedHours - expectedHours) * 100) / 100,
      daysWithIncidents: days.filter((d) => d.incomplete).length,
    },
    days,
    // Solo las sesiones que solapan el rango: los fichajes se leen con margen
    // para no cortar turnos de noche, pero ese margen no debe colarse aquí.
    sessions: sessions
      .filter((session) => session.start < range.to && (session.end ?? session.start) >= range.from)
      .map((session) => ({
        start: session.start,
        end: session.open ? null : session.end,
        open: session.open,
        incomplete: session.incomplete,
        workedHours: msToHours(
          workIntervalsOf(session).reduce((sum, i) => sum + ms(i.start, i.end), 0),
        ),
        breakHours: msToHours(
          breakIntervalsOf(session).reduce((sum, i) => sum + ms(i.start, i.end), 0),
        ),
      })),
  };
};

/**
 * Pruebas del motor de cálculo de horas.
 *
 * Son puras (no tocan la base de datos): describen el criterio con el que se
 * cuentan las horas, que es lo que hay que poder defender ante una inspección.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSessions, buildReport, targetsFor, ALLOWED_TRANSITIONS, STATE } from '../src/lib/hours.js';
import { periodRange, explicitRange } from '../src/lib/time.js';

const TZ = 'Europe/Madrid';
const empresa = { defaultWeeklyHours: 40, defaultWorkdaysPerWeek: 5 };
const usuario = { weeklyHoursTarget: null, workdaysPerWeek: null };

/** Construye un fichaje. `hora` en formato ISO con zona explícita. */
const f = (type, iso) => ({ id: `${type}-${iso}`, type, occurredAt: new Date(iso) });

const informe = (entries, range, now) =>
  buildReport({ entries, range, user: usuario, company: empresa, now });

test('jornada normal con pausa: descuenta la pausa de las horas trabajadas', () => {
  const entries = [
    f('CLOCK_IN', '2026-03-04T09:00:00+01:00'),
    f('BREAK_START', '2026-03-04T14:00:00+01:00'),
    f('BREAK_END', '2026-03-04T15:00:00+01:00'),
    f('CLOCK_OUT', '2026-03-04T18:00:00+01:00'),
  ];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), new Date('2026-03-05T10:00:00Z'));

  assert.equal(r.totals.workedHours, 8, '9:00-18:00 menos 1 h de pausa = 8 h');
  assert.equal(r.totals.breakHours, 1);
  assert.equal(r.days[0].incomplete, false);
});

test('jornada abierta hoy: cuenta como contador vivo hasta la hora actual', () => {
  const ahora = new Date('2026-03-04T12:30:00+01:00');
  const entries = [f('CLOCK_IN', '2026-03-04T09:00:00+01:00')];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), ahora);

  assert.equal(r.state, STATE.WORKING);
  assert.equal(r.totals.workedHours, 3.5);
  assert.equal(r.sessions[0].open, true);
  assert.equal(r.sessions[0].end, null, 'una sesión abierta no muestra hora de fin');
});

test('olvido de salida: no inventa horas, marca el día como incompleto', () => {
  // Se fichó la entrada hace tres días y nunca la salida.
  const entries = [f('CLOCK_IN', '2026-03-04T09:00:00+01:00')];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), new Date('2026-03-07T10:00:00+01:00'));

  assert.equal(r.totals.workedHours, 0, 'un olvido de salida nunca suma horas');
  assert.equal(r.days[0].incomplete, true);
  assert.equal(r.sessions[0].incomplete, true);
});

test('turno de noche: reparte las horas entre los dos días que toca', () => {
  const entries = [
    f('CLOCK_IN', '2026-03-04T22:00:00+01:00'),
    f('CLOCK_OUT', '2026-03-05T06:00:00+01:00'),
  ];
  const r = informe(
    entries,
    explicitRange('2026-03-04', '2026-03-05', TZ),
    new Date('2026-03-06T10:00:00Z'),
  );

  const dia4 = r.days.find((d) => d.date === '2026-03-04');
  const dia5 = r.days.find((d) => d.date === '2026-03-05');
  assert.equal(dia4.workedHours, 2, 'de 22:00 a medianoche');
  assert.equal(dia5.workedHours, 6, 'de medianoche a 06:00');
  assert.equal(r.totals.workedHours, 8);
});

test('cambio de hora de octubre: la noche dura 25 h reales y se cuentan todas', () => {
  // En España la madrugada del 25/10/2026 se retrasa el reloj: 03:00 → 02:00.
  const entries = [
    f('CLOCK_IN', '2026-10-25T00:00:00+02:00'),
    f('CLOCK_OUT', '2026-10-25T06:00:00+01:00'),
  ];
  const r = informe(entries, periodRange('day', '2026-10-25', TZ), new Date('2026-10-26T10:00:00Z'));

  assert.equal(r.totals.workedHours, 7, 'de 00:00 a 06:00 con una hora extra por el cambio');
});

test('secuencia incoherente (dos entradas seguidas): no revienta y marca el hueco', () => {
  const entries = [
    f('CLOCK_IN', '2026-03-04T09:00:00+01:00'),
    f('CLOCK_IN', '2026-03-04T14:00:00+01:00'), // falta la salida de la primera
    f('CLOCK_OUT', '2026-03-04T18:00:00+01:00'),
  ];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), new Date('2026-03-05T10:00:00Z'));

  assert.equal(r.totals.workedHours, 4, 'solo cuenta la sesión que sí tiene salida');
  assert.equal(r.days[0].incomplete, true, 'la sesión sin salida deja el día marcado');
});

test('fichajes huérfanos (fin de pausa sin pausa) se ignoran sin romper el cálculo', () => {
  const entries = [
    f('BREAK_END', '2026-03-04T08:00:00+01:00'),
    f('CLOCK_IN', '2026-03-04T09:00:00+01:00'),
    f('BREAK_END', '2026-03-04T11:00:00+01:00'),
    f('CLOCK_OUT', '2026-03-04T17:00:00+01:00'),
  ];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), new Date('2026-03-05T10:00:00Z'));

  assert.equal(r.totals.workedHours, 8);
});

test('la pausa abierta al cerrar la jornada no cuenta como trabajo', () => {
  const entries = [
    f('CLOCK_IN', '2026-03-04T09:00:00+01:00'),
    f('BREAK_START', '2026-03-04T13:00:00+01:00'),
  ];
  const r = informe(entries, periodRange('day', '2026-03-04', TZ), new Date('2026-03-04T14:00:00+01:00'));

  assert.equal(r.state, STATE.ON_BREAK);
  assert.equal(r.totals.workedHours, 4, 'la hora de pausa no se cuenta');
  assert.equal(r.totals.breakHours, 1);
});

test('jornada teórica y balance semanal', () => {
  const entries = [];
  for (const dia of ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']) {
    entries.push(f('CLOCK_IN', `${dia}T09:00:00+01:00`));
    entries.push(f('CLOCK_OUT', `${dia}T18:00:00+01:00`));
  }
  const r = informe(entries, periodRange('week', '2026-03-04', TZ), new Date('2026-03-09T10:00:00Z'));

  assert.equal(r.totals.workedHours, 45, '5 días × 9 h');
  assert.equal(r.totals.expectedHours, 40, 'jornada teórica de la empresa');
  assert.equal(r.totals.balanceHours, 5, '5 horas de más');
});

test('jornada reducida: el usuario manda sobre el valor de la empresa', () => {
  const targets = targetsFor({ weeklyHoursTarget: 30, workdaysPerWeek: null }, empresa);
  assert.equal(targets.weeklyHours, 30);
  assert.equal(targets.dailyHours, 6);
});

test('los fines de semana no cuentan como jornada teórica', () => {
  const r = informe([], explicitRange('2026-03-07', '2026-03-08', TZ), new Date('2026-03-09T10:00:00Z'));
  assert.equal(r.totals.expectedHours, 0, 'sábado y domingo no exigen horas');
});

test('transiciones permitidas: desde cada estado solo se puede fichar lo que toca', () => {
  assert.deepEqual(ALLOWED_TRANSITIONS[STATE.OUT], ['CLOCK_IN']);
  assert.deepEqual(ALLOWED_TRANSITIONS[STATE.WORKING], ['BREAK_START', 'CLOCK_OUT']);
  assert.deepEqual(ALLOWED_TRANSITIONS[STATE.ON_BREAK], ['BREAK_END'], 'en pausa solo se puede reanudar');
});

test('el estado se calcula desde los fichajes, no desde un campo guardado', () => {
  const { state } = buildSessions(
    [f('CLOCK_IN', '2026-03-04T09:00:00+01:00'), f('BREAK_START', '2026-03-04T13:00:00+01:00')],
    new Date('2026-03-04T13:30:00+01:00'),
  );
  assert.equal(state, STATE.ON_BREAK);
});

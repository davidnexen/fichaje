/**
 * Panel de equipo: quién está fichado ahora y cuántas horas lleva cada persona.
 *
 * Todo lo de aquí respeta el alcance del solicitante: un manager ve a los
 * miembros de los equipos que gestiona, un administrador a toda su empresa.
 */
import { prisma } from '../lib/prisma.js';
import { visibleUsersFilter } from '../middleware/auth.js';
import { getStatesForUsers } from './entries.service.js';
import { reportForUsers } from './reports.service.js';
import { resolveRange } from '../lib/time.js';

/** Usuarios activos que el solicitante puede ver, ordenados por nombre. */
export const listVisibleMembers = (auth, { incluirInactivos = false } = {}) =>
  prisma.user.findMany({
    where: {
      AND: [visibleUsersFilter(auth), incluirInactivos ? {} : { status: 'ACTIVE' }],
    },
    include: { team: true },
    orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
  });

/**
 * Fotografía completa del equipo: estado en vivo de cada persona más sus horas
 * de hoy y del periodo consultado.
 */
export const teamOverview = async ({ auth, query, now = new Date() }) => {
  const { company } = auth;
  const range = resolveRange(query, company.timezone, now);
  const rangoHoy = resolveRange({ period: 'day' }, company.timezone, now);

  const members = await listVisibleMembers(auth);
  const ids = members.map((miembro) => miembro.id);

  const [estados, informesPeriodo, informesHoy, incidenciasPendientes] = await Promise.all([
    getStatesForUsers(ids, now),
    reportForUsers({ users: members, company, range, now }),
    reportForUsers({ users: members, company, range: rangoHoy, now }),
    prisma.incident.count({
      where: { status: 'PENDING', subjectUser: visibleUsersFilter(auth) },
    }),
  ]);

  const porUsuarioPeriodo = new Map(informesPeriodo.map((fila) => [fila.user.id, fila.report]));
  const porUsuarioHoy = new Map(informesHoy.map((fila) => [fila.user.id, fila.report]));

  const filas = members.map((miembro) => ({
    user: miembro,
    estado: estados.get(miembro.id),
    hoy: porUsuarioHoy.get(miembro.id)?.totals,
    periodo: porUsuarioPeriodo.get(miembro.id)?.totals,
  }));

  const contar = (estado) => filas.filter((fila) => fila.estado?.state === estado).length;
  const sumar = (selector) =>
    Math.round(filas.reduce((total, fila) => total + (selector(fila) ?? 0), 0) * 100) / 100;

  return {
    range,
    generatedAt: now,
    timezone: company.timezone,
    rows: filas,
    totals: {
      people: filas.length,
      workingNow: contar('WORKING'),
      onBreakNow: contar('ON_BREAK'),
      outNow: contar('OUT'),
      workedHours: sumar((fila) => fila.periodo?.workedHours),
      expectedHours: sumar((fila) => fila.periodo?.expectedHours),
      balanceHours: sumar((fila) => fila.periodo?.balanceHours),
      daysWithIncidents: filas.reduce(
        (total, fila) => total + (fila.periodo?.daysWithIncidents ?? 0),
        0,
      ),
      pendingIncidents: incidenciasPendientes,
    },
  };
};

/**
 * Vista agregada de toda la empresa, con el desglose por equipo.
 *
 * Responde a la pregunta del jefe: cómo va cada equipo, no cada persona. Se
 * apoya en la misma fotografía que usa el panel de manager, así que las cifras
 * de ambas pantallas no pueden discrepar.
 */
export const companyOverview = async ({ auth, query, now = new Date() }) => {
  const { company } = auth;
  const resumen = await teamOverview({ auth, query, now });

  const equipos = await prisma.team.findMany({
    where: { companyId: company.id },
    include: { managers: { include: { user: true } } },
    orderBy: { name: 'asc' },
  });

  /** Acumula las cifras de un conjunto de personas. */
  const agregar = (filas) => {
    const sumar = (selector) =>
      Math.round(filas.reduce((total, fila) => total + (selector(fila) ?? 0), 0) * 100) / 100;
    const contar = (estado) => filas.filter((fila) => fila.estado?.state === estado).length;
    return {
      people: filas.length,
      workingNow: contar('WORKING'),
      onBreakNow: contar('ON_BREAK'),
      outNow: contar('OUT'),
      workedHours: sumar((fila) => fila.periodo?.workedHours),
      expectedHours: sumar((fila) => fila.periodo?.expectedHours),
      balanceHours: sumar((fila) => fila.periodo?.balanceHours),
      daysWithIncidents: filas.reduce(
        (total, fila) => total + (fila.periodo?.daysWithIncidents ?? 0),
        0,
      ),
    };
  };

  const porEquipo = equipos.map((equipo) => ({
    team: equipo,
    managers: equipo.managers.map((enlace) => enlace.user),
    totals: agregar(resumen.rows.filter((fila) => fila.user.teamId === equipo.id)),
  }));

  // Los administradores no suelen pertenecer a ningún equipo: si no se
  // recogieran aparte, sus horas desaparecerían del total de la empresa.
  const sinEquipo = resumen.rows.filter((fila) => !fila.user.teamId);

  return {
    range: {
      period: resumen.range.period,
      startDate: resumen.range.startDate,
      endDate: resumen.range.endDate,
      timezone: resumen.range.timezone,
    },
    generatedAt: resumen.generatedAt,
    timezone: resumen.timezone,
    company: {
      id: company.id,
      name: company.name,
      defaultWeeklyHours: Number(company.defaultWeeklyHours),
      timezone: company.timezone,
    },
    totals: resumen.totals,
    teams: porEquipo.map((entrada) => ({
      id: entrada.team.id,
      name: entrada.team.name,
      isActive: entrada.team.isActive,
      managers: entrada.managers.map((manager) => ({
        id: manager.id,
        fullName: `${manager.firstName} ${manager.lastName}`.trim(),
      })),
      totals: entrada.totals,
    })),
    unassigned: sinEquipo.length > 0 ? agregar(sinEquipo) : null,
  };
};

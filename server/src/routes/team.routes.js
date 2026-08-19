/**
 * Panel de equipo: estado en vivo, horas por persona, detalle y exportaciones.
 * Reservado a quien tiene personas a su cargo.
 */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../lib/http.js';
import { validateQuery, validateParams } from '../middleware/validate.js';
import { requireAuth, requireRole, assertCanAccessUser } from '../middleware/auth.js';
import { publicUser, publicEntry } from '../lib/serializers.js';
import { teamOverview, listVisibleMembers } from '../services/team.service.js';
import { reportForUser, reportForUsers } from '../services/reports.service.js';
import { resolveRange, localDateOf } from '../lib/time.js';
import { construirCsv, numeroEs, nombreFichero } from '../lib/csv.js';
import { ETIQUETAS_FICHAJE } from '../services/entries.service.js';
import { safeAudit } from '../lib/audit.js';

export const router = Router();
router.use(requireAuth, requireRole('MANAGER', 'COMPANY_ADMIN', 'SUPER_ADMIN'));

const rangeSchema = z.object({
  period: z.enum(['day', 'week', 'month']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
});

const idSchema = z.object({ id: z.string().cuid('Identificador no válido.') });

/** Fotografía del equipo: quién está fichado y horas acumuladas. */
router.get(
  '/overview',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const resumen = await teamOverview({ auth: req.auth, query: req.validatedQuery });

    res.json({
      range: {
        period: resumen.range.period,
        startDate: resumen.range.startDate,
        endDate: resumen.range.endDate,
        timezone: resumen.range.timezone,
      },
      generatedAt: resumen.generatedAt,
      timezone: resumen.timezone,
      totals: resumen.totals,
      members: resumen.rows.map((fila) => ({
        user: publicUser(fila.user),
        state: fila.estado?.state ?? 'OUT',
        stateLabel: fila.estado?.stateLabel ?? 'fuera de jornada',
        openSince: fila.estado?.openSince ?? null,
        breakSince: fila.estado?.breakSince ?? null,
        lastEntry: fila.estado?.lastEntry ?? null,
        today: fila.hoy,
        period: fila.periodo,
      })),
    });
  }),
);

/** Personas a cargo del solicitante. */
router.get(
  '/members',
  asyncHandler(async (req, res) => {
    const miembros = await listVisibleMembers(req.auth);
    res.json({ members: miembros.map(publicUser) });
  }),
);

/** Detalle de una persona: sus horas y el desglose del periodo. */
router.get(
  '/members/:id/summary',
  validateParams(idSchema),
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { company } = req.auth;
    const objetivo = await assertCanAccessUser(req.auth, req.params.id);
    const range = resolveRange(req.validatedQuery, company.timezone);
    const informe = await reportForUser({ user: objetivo, company, range });

    res.json({ user: publicUser(objetivo), ...informe });
  }),
);

/** Fichajes en bruto de una persona, incluidos los anulados. */
router.get(
  '/members/:id/entries',
  validateParams(idSchema),
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { company } = req.auth;
    const objetivo = await assertCanAccessUser(req.auth, req.params.id);
    const range = resolveRange(req.validatedQuery, company.timezone);

    const fichajes = await prisma.timeEntry.findMany({
      where: { userId: objetivo.id, occurredAt: { gte: range.from, lt: range.to } },
      orderBy: { occurredAt: 'asc' },
    });

    res.json({ user: publicUser(objetivo), range, entries: fichajes.map(publicEntry) });
  }),
);

/**
 * Exportación de horas: una fila por persona y día.
 * Es el fichero que se lleva a nómina o se revisa en una reunión.
 */
router.get(
  '/export/summary.csv',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { company } = req.auth;
    const range = resolveRange(req.validatedQuery, company.timezone);
    const miembros = await listVisibleMembers(req.auth);
    const informes = await reportForUsers({ users: miembros, company, range });

    const filas = [];
    for (const { user, report } of informes) {
      for (const dia of report.days) {
        // Solo se exportan los días con actividad o con algo que revisar.
        if (dia.workedHours === 0 && !dia.incomplete) continue;
        filas.push([
          user.username,
          `${user.firstName} ${user.lastName}`,
          user.team?.name ?? '',
          dia.date,
          numeroEs(dia.workedHours),
          numeroEs(dia.breakHours),
          dia.sessions,
          dia.incomplete ? 'SÍ' : '',
        ]);
      }
      filas.push([
        user.username,
        `${user.firstName} ${user.lastName}`,
        user.team?.name ?? '',
        'TOTAL',
        numeroEs(report.totals.workedHours),
        numeroEs(report.totals.breakHours),
        '',
        numeroEs(report.totals.balanceHours),
      ]);
    }

    const csv = construirCsv(
      [
        'Usuario',
        'Nombre',
        'Equipo',
        'Fecha',
        'Horas trabajadas',
        'Horas de pausa',
        'Jornadas',
        'Fichaje incompleto / Balance',
      ],
      filas,
    );

    await safeAudit({
      companyId: company.id,
      actorUserId: req.auth.user.id,
      action: 'export.summary',
      entityType: 'Company',
      entityId: company.id,
      after: { from: range.startDate, to: range.endDate, people: miembros.length },
      req,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nombreFichero('horas', range)}"`,
    );
    res.send(csv);
  }),
);

/**
 * Exportación del registro de fichajes: una fila por fichaje, incluidos los
 * anulados y su origen. Es el documento que hay que poder enseñar en una
 * inspección de trabajo.
 */
router.get(
  '/export/entries.csv',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { company } = req.auth;
    const range = resolveRange(req.validatedQuery, company.timezone);
    const miembros = await listVisibleMembers(req.auth);

    const fichajes = await prisma.timeEntry.findMany({
      where: {
        userId: { in: miembros.map((miembro) => miembro.id) },
        occurredAt: { gte: range.from, lt: range.to },
      },
      include: { user: { include: { team: true } } },
      orderBy: [{ occurredAt: 'asc' }],
    });

    const ORIGENES = {
      WEB: 'Fichaje propio',
      PWA_OFFLINE_SYNC: 'Sincronizado sin conexión',
      INCIDENT_CORRECTION: 'Corrección por incidencia',
      ADMIN_MANUAL: 'Alta administrativa',
    };

    const filas = fichajes.map((fichaje) => [
      fichaje.user.username,
      `${fichaje.user.firstName} ${fichaje.user.lastName}`,
      fichaje.user.team?.name ?? '',
      localDateOf(fichaje.occurredAt, company.timezone),
      fichaje.occurredAt.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        timeZone: company.timezone,
      }),
      // Capitalizado: en una hoja de cálculo se lee como una columna de datos,
      // no como el fragmento de frase que es en los mensajes de la aplicación.
      ETIQUETAS_FICHAJE[fichaje.type].charAt(0).toUpperCase() +
        ETIQUETAS_FICHAJE[fichaje.type].slice(1),
      ORIGENES[fichaje.source] ?? fichaje.source,
      fichaje.voidedAt ? 'ANULADO' : 'Vigente',
      fichaje.ipAddress ?? '',
      fichaje.occurredAt.toISOString(),
    ]);

    const csv = construirCsv(
      [
        'Usuario',
        'Nombre',
        'Equipo',
        'Fecha',
        'Hora',
        'Tipo',
        'Origen',
        'Estado',
        'IP',
        'Instante UTC',
      ],
      filas,
    );

    await safeAudit({
      companyId: company.id,
      actorUserId: req.auth.user.id,
      action: 'export.entries',
      entityType: 'Company',
      entityId: company.id,
      after: { from: range.startDate, to: range.endDate, entries: fichajes.length },
      req,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${nombreFichero('fichajes', range)}"`,
    );
    res.send(csv);
  }),
);

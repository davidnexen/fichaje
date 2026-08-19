/**
 * Zona del empleado: su estado, sus fichajes, su historial y su perfil.
 * Todo lo de aquí actúa siempre sobre el usuario de la sesión.
 */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../lib/http.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { publicUser, publicEntry } from '../lib/serializers.js';
import { createEntry, getCurrentState } from '../services/entries.service.js';
import { reportForUser } from '../services/reports.service.js';
import { resolveRange } from '../lib/time.js';
import { safeAudit } from '../lib/audit.js';

export const router = Router();
router.use(requireAuth);

/**
 * Cuerpo del fichaje: SOLO el tipo. No aceptamos ninguna hora del cliente;
 * si llega, Zod la descarta silenciosamente y manda la del servidor.
 */
const entrySchema = z.object({
  type: z.enum(['CLOCK_IN', 'CLOCK_OUT', 'BREAK_START', 'BREAK_END'], {
    errorMap: () => ({ message: 'Tipo de fichaje no válido.' }),
  }),
});

const rangeSchema = z.object({
  period: z.enum(['day', 'week', 'month']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
});

const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'El nombre no puede estar vacío.').max(80).optional(),
  lastName: z.string().trim().min(1, 'Los apellidos no pueden estar vacíos.').max(120).optional(),
  email: z.string().trim().toLowerCase().email('Email no válido.').max(160).nullish(),
});

/** Estado actual + resumen del día y de la semana: es lo que pinta la pantalla principal. */
router.get(
  '/status',
  asyncHandler(async (req, res) => {
    const { user, company } = req.auth;
    const now = new Date();

    const [estado, hoy, semana] = await Promise.all([
      getCurrentState(user.id, now),
      reportForUser({ user, company, range: resolveRange({ period: 'day' }, company.timezone, now), now }),
      reportForUser({ user, company, range: resolveRange({ period: 'week' }, company.timezone, now), now }),
    ]);

    res.json({
      ...estado,
      serverTime: now,
      timezone: company.timezone,
      today: hoy.totals,
      week: semana.totals,
    });
  }),
);

/** Fichar. La hora la pone el servidor. */
router.post(
  '/entries',
  validateBody(entrySchema),
  asyncHandler(async (req, res) => {
    const { user } = req.auth;
    const entry = await createEntry({ actor: user, subject: user, type: req.body.type, req });
    const estado = await getCurrentState(user.id);

    res.status(201).json({ entry: publicEntry(entry), ...estado });
  }),
);

/** Fichajes en bruto de un rango (incluidos los anulados, para ver el rastro). */
router.get(
  '/entries',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { user, company } = req.auth;
    const range = resolveRange(req.validatedQuery, company.timezone);

    const entries = await prisma.timeEntry.findMany({
      where: { userId: user.id, occurredAt: { gte: range.from, lt: range.to } },
      orderBy: { occurredAt: 'asc' },
    });

    res.json({ range, entries: entries.map(publicEntry) });
  }),
);

/** Historial de horas: totales, desglose por día y balance frente a la jornada. */
router.get(
  '/summary',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    const { user, company } = req.auth;
    const range = resolveRange(req.validatedQuery, company.timezone);
    const report = await reportForUser({ user, company, range });

    res.json(report);
  }),
);

/** Editar el perfil propio. El rol, el equipo y la jornada NO se tocan aquí. */
router.patch(
  '/',
  validateBody(profileSchema),
  asyncHandler(async (req, res) => {
    const { user } = req.auth;
    const data = req.body;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
        ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
        ...(data.email !== undefined ? { email: data.email || null } : {}),
      },
      include: { team: true },
    });

    await safeAudit({
      companyId: user.companyId,
      actorUserId: user.id,
      action: 'user.update_profile',
      entityType: 'User',
      entityId: user.id,
      before: { firstName: user.firstName, lastName: user.lastName, email: user.email },
      after: { firstName: updated.firstName, lastName: updated.lastName, email: updated.email },
      req,
    });

    res.json({ user: publicUser(updated) });
  }),
);


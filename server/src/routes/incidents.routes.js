/**
 * Incidencias: solicitar correcciones de fichaje y resolverlas.
 */
import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/http.js';
import { validateBody, validateQuery, validateParams } from '../middleware/validate.js';
import { requireAuth, assertCanAccessUser } from '../middleware/auth.js';
import { publicIncident } from '../lib/serializers.js';
import {
  createIncident,
  listIncidents,
  getIncident,
  approveIncident,
  rejectIncident,
  cancelIncident,
} from '../services/incidents.service.js';

export const router = Router();
router.use(requireAuth);

const createSchema = z.object({
  type: z.enum(['MISSED_ENTRY', 'TIME_CORRECTION', 'ABSENCE', 'VACATION']),
  // Por defecto la incidencia es sobre uno mismo; un responsable puede abrirla
  // en nombre de alguien de su equipo.
  subjectUserId: z.string().cuid().optional(),
  reason: z
    .string()
    .trim()
    .min(5, 'Explica brevemente el motivo (mínimo 5 caracteres).')
    .max(1000, 'El motivo es demasiado largo.'),
  targetEntryId: z.string().cuid().optional(),
  proposedType: z.enum(['CLOCK_IN', 'CLOCK_OUT', 'BREAK_START', 'BREAK_END']).optional(),
  proposedAt: z.coerce.date().optional(),
});

const listSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
  scope: z.enum(['mine', 'team']).optional(),
});

const idSchema = z.object({ id: z.string().cuid('Identificador no válido.') });
const resolveSchema = z.object({
  resolutionNote: z.string().trim().max(1000).optional(),
});

router.post(
  '/',
  validateBody(createSchema),
  asyncHandler(async (req, res) => {
    const { auth } = req;
    const subjectId = req.body.subjectUserId ?? auth.user.id;
    const subject = await assertCanAccessUser(auth, subjectId);

    const incident = await createIncident({ auth, subject, data: req.body, req });
    res.status(201).json({ incident: publicIncident(incident) });
  }),
);

router.get(
  '/',
  validateQuery(listSchema),
  asyncHandler(async (req, res) => {
    const { status, scope } = req.validatedQuery;
    const incidents = await listIncidents({ auth: req.auth, status, scope: scope ?? 'auto' });
    res.json({ incidents: incidents.map(publicIncident) });
  }),
);

router.get(
  '/:id',
  validateParams(idSchema),
  asyncHandler(async (req, res) => {
    const incident = await getIncident(req.params.id);
    // Ver la incidencia exige poder ver a su titular.
    await assertCanAccessUser(req.auth, incident.subjectUserId);
    res.json({ incident: publicIncident(incident) });
  }),
);

router.post(
  '/:id/approve',
  validateParams(idSchema),
  validateBody(resolveSchema),
  asyncHandler(async (req, res) => {
    const incident = await approveIncident({
      auth: req.auth,
      incidentId: req.params.id,
      resolutionNote: req.body.resolutionNote,
      req,
    });
    res.json({ incident: publicIncident(incident) });
  }),
);

router.post(
  '/:id/reject',
  validateParams(idSchema),
  validateBody(resolveSchema),
  asyncHandler(async (req, res) => {
    const incident = await rejectIncident({
      auth: req.auth,
      incidentId: req.params.id,
      resolutionNote: req.body.resolutionNote,
      req,
    });
    res.json({ incident: publicIncident(incident) });
  }),
);

router.post(
  '/:id/cancel',
  validateParams(idSchema),
  asyncHandler(async (req, res) => {
    const incident = await cancelIncident({ auth: req.auth, incidentId: req.params.id, req });
    res.json({ incident: publicIncident(incident) });
  }),
);

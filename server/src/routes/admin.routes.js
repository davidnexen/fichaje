/**
 * Administración de la empresa: vista agregada, personas y equipos.
 * Reservado a administradores de empresa.
 */
import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/http.js';
import { validateBody, validateQuery, validateParams } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { publicUser } from '../lib/serializers.js';
import { companyOverview } from '../services/team.service.js';
import {
  listUsers,
  createUser,
  updateUser,
  deactivateUser,
  activateUser,
  resetPassword,
  listTeams,
  createTeam,
  updateTeam,
  setTeamManagers,
  ROLES_ASIGNABLES,
} from '../services/admin.service.js';

export const router = Router();
router.use(requireAuth, requireRole('COMPANY_ADMIN', 'SUPER_ADMIN'));

const rangeSchema = z.object({
  period: z.enum(['day', 'week', 'month']).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha esperado: AAAA-MM-DD.').optional(),
});

const idSchema = z.object({ id: z.string().cuid('Identificador no válido.') });

const rolSchema = z.enum(ROLES_ASIGNABLES, {
  errorMap: () => ({ message: 'Rol no válido.' }),
});

const jornadaSchema = z.coerce
  .number()
  .min(1, 'La jornada debe ser de al menos 1 hora.')
  .max(60, 'La jornada no puede superar las 60 horas semanales.')
  .nullish();

const crearUsuarioSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'El usuario debe tener al menos 3 caracteres.')
    .max(40)
    .regex(
      /^[a-z0-9._-]+$/,
      'El usuario solo puede contener letras sin acentos, números, puntos, guiones y guiones bajos.',
    ),
  firstName: z.string().trim().min(1, 'Indica el nombre.').max(80),
  lastName: z.string().trim().min(1, 'Indica los apellidos.').max(120),
  email: z.string().trim().toLowerCase().email('Email no válido.').max(160).nullish(),
  role: rolSchema,
  teamId: z.string().cuid().nullish(),
  weeklyHoursTarget: jornadaSchema,
  workdaysPerWeek: z.coerce.number().int().min(1).max(7).nullish(),
});

const actualizarUsuarioSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().toLowerCase().email('Email no válido.').max(160).nullish(),
  role: rolSchema.optional(),
  teamId: z.string().cuid().nullable().optional(),
  weeklyHoursTarget: jornadaSchema,
  workdaysPerWeek: z.coerce.number().int().min(1).max(7).nullish(),
});

const equipoSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del equipo es demasiado corto.').max(60),
});

const actualizarEquipoSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  isActive: z.boolean().optional(),
});

const managersSchema = z.object({
  userIds: z.array(z.string().cuid()).max(20),
});

/** Un equipo con sus responsables, tal como lo consume la interfaz. */
const equipoPublico = (equipo) => ({
  id: equipo.id,
  name: equipo.name,
  isActive: equipo.isActive,
  memberCount: equipo._count?.members ?? 0,
  managers: (equipo.managers ?? []).map((enlace) => publicUser(enlace.user)),
});

// ─────────────────────────────── VISTA AGREGADA ───────────────────────────────

router.get(
  '/overview',
  validateQuery(rangeSchema),
  asyncHandler(async (req, res) => {
    res.json(await companyOverview({ auth: req.auth, query: req.validatedQuery }));
  }),
);

// ─────────────────────────────── PERSONAS ───────────────────────────────

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const usuarios = await listUsers({ companyId: req.auth.company.id });
    res.json({
      users: usuarios.map((usuario) => ({
        ...publicUser(usuario),
        managedTeams: usuario.managedTeams.map((enlace) => ({
          id: enlace.team.id,
          name: enlace.team.name,
        })),
        deactivatedAt: usuario.deactivatedAt,
      })),
    });
  }),
);

router.post(
  '/users',
  validateBody(crearUsuarioSchema),
  asyncHandler(async (req, res) => {
    const { usuario, passwordTemporal } = await createUser({
      auth: req.auth,
      datos: req.body,
      req,
    });
    // La contraseña en claro viaja UNA sola vez, en esta respuesta.
    res.status(201).json({ user: publicUser(usuario), temporaryPassword: passwordTemporal });
  }),
);

router.patch(
  '/users/:id',
  validateParams(idSchema),
  validateBody(actualizarUsuarioSchema),
  asyncHandler(async (req, res) => {
    const usuario = await updateUser({
      auth: req.auth,
      userId: req.params.id,
      cambios: req.body,
      req,
    });
    res.json({ user: publicUser(usuario) });
  }),
);

router.post(
  '/users/:id/deactivate',
  validateParams(idSchema),
  asyncHandler(async (req, res) => {
    const usuario = await deactivateUser({ auth: req.auth, userId: req.params.id, req });
    res.json({ user: publicUser(usuario) });
  }),
);

router.post(
  '/users/:id/activate',
  validateParams(idSchema),
  asyncHandler(async (req, res) => {
    const usuario = await activateUser({ auth: req.auth, userId: req.params.id, req });
    res.json({ user: publicUser(usuario) });
  }),
);

router.post(
  '/users/:id/reset-password',
  validateParams(idSchema),
  asyncHandler(async (req, res) => {
    const { usuario, passwordTemporal } = await resetPassword({
      auth: req.auth,
      userId: req.params.id,
      req,
    });
    res.json({ user: publicUser(usuario), temporaryPassword: passwordTemporal });
  }),
);

// ─────────────────────────────── EQUIPOS ───────────────────────────────

router.get(
  '/teams',
  asyncHandler(async (req, res) => {
    const equipos = await listTeams(req.auth.company.id);
    res.json({ teams: equipos.map(equipoPublico) });
  }),
);

router.post(
  '/teams',
  validateBody(equipoSchema),
  asyncHandler(async (req, res) => {
    const equipo = await createTeam({ auth: req.auth, name: req.body.name, req });
    res.status(201).json({ team: equipoPublico({ ...equipo, managers: [], _count: { members: 0 } }) });
  }),
);

router.patch(
  '/teams/:id',
  validateParams(idSchema),
  validateBody(actualizarEquipoSchema),
  asyncHandler(async (req, res) => {
    await updateTeam({ auth: req.auth, teamId: req.params.id, cambios: req.body, req });
    const equipos = await listTeams(req.auth.company.id);
    res.json({ team: equipoPublico(equipos.find((equipo) => equipo.id === req.params.id)) });
  }),
);

router.put(
  '/teams/:id/managers',
  validateParams(idSchema),
  validateBody(managersSchema),
  asyncHandler(async (req, res) => {
    const equipo = await setTeamManagers({
      auth: req.auth,
      teamId: req.params.id,
      userIds: req.body.userIds,
      req,
    });
    res.json({ team: equipoPublico(equipo) });
  }),
);

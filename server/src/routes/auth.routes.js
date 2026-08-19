/**
 * Autenticación: login, logout, sesión actual y cambio de contraseña.
 *
 * Las contraseñas se comparan siempre con bcrypt y NUNCA se escriben en logs,
 * respuestas ni auditoría.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../lib/http.js';
import { unauthorized, badRequest } from '../lib/errors.js';
import { validateBody } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../lib/tokens.js';
import { publicUser, publicCompany } from '../lib/serializers.js';
import { safeAudit } from '../lib/audit.js';

export const router = Router();

/**
 * Hash de descarte: se compara contra él cuando el usuario no existe, para que
 * un atacante no pueda distinguir "usuario inexistente" de "contraseña errónea"
 * midiendo el tiempo de respuesta.
 */
const HASH_SEÑUELO = bcrypt.hashSync('usuario-inexistente', 10);

export const passwordSchema = z
  .string()
  .min(10, 'La contraseña debe tener al menos 10 caracteres.')
  .max(200, 'La contraseña es demasiado larga.');

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Indica tu usuario.').max(80).toLowerCase(),
  password: z.string().min(1, 'Indica tu contraseña.').max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Indica tu contraseña actual.'),
  newPassword: passwordSchema,
});

/** Freno a la fuerza bruta: 10 intentos por IP cada 15 minutos. */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProduction ? 10 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'DEMASIADOS_INTENTOS',
      message: 'Demasiados intentos de acceso. Espera unos minutos e inténtalo de nuevo.',
    },
  },
});

router.post(
  '/login',
  loginLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { username },
      include: { company: true, team: true },
    });

    const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? HASH_SEÑUELO);

    // Mensaje único para credenciales erróneas: no revelamos si el usuario existe.
    if (!user || !passwordOk) {
      await safeAudit({
        companyId: user?.companyId,
        actorUserId: user?.id,
        action: 'auth.login_failed',
        entityType: 'User',
        entityId: user?.id,
        after: { username },
        req,
      });
      throw unauthorized('CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos.');
    }

    if (user.status !== 'ACTIVE') {
      throw unauthorized('USUARIO_INACTIVO', 'Tu cuenta está desactivada. Contacta con administración.');
    }
    if (!user.company.isActive) {
      throw unauthorized('EMPRESA_INACTIVA', 'La empresa está desactivada.');
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    setAuthCookie(res, signToken(user));

    await safeAudit({
      companyId: user.companyId,
      actorUserId: user.id,
      action: 'auth.login',
      entityType: 'User',
      entityId: user.id,
      req,
    });

    res.json({
      user: publicUser(user),
      company: publicCompany(user.company),
      mustChangePassword: user.mustChangePassword,
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    clearAuthCookie(res);
    res.json({ ok: true });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { user, company, managedTeamIds } = req.auth;
    res.json({
      user: publicUser(user),
      company: publicCompany(company),
      managedTeamIds,
      mustChangePassword: user.mustChangePassword,
    });
  }),
);

router.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { user } = req.auth;
    const { currentPassword, newPassword } = req.body;

    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) throw unauthorized('CREDENCIALES_INVALIDAS', 'La contraseña actual no es correcta.');

    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw badRequest('CONTRASENA_REPETIDA', 'La nueva contraseña debe ser distinta de la actual.');
    }

    const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);

    // Subir tokenVersion invalida el resto de sesiones abiertas de este usuario.
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        mustChangePassword: false,
        tokenVersion: { increment: 1 },
      },
    });

    setAuthCookie(res, signToken(updated)); // la sesión actual sigue viva
    await safeAudit({
      companyId: user.companyId,
      actorUserId: user.id,
      action: 'auth.change_password',
      entityType: 'User',
      entityId: user.id,
      req,
    });

    res.json({ ok: true, message: 'Contraseña actualizada. El resto de sesiones se han cerrado.' });
  }),
);

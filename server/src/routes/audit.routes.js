/**
 * Consulta del registro de auditoría. Solo para administradores.
 * La auditoría se escribe desde el minuto uno; esta ruta es la ventana para leerla.
 */
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { asyncHandler } from '../lib/http.js';
import { validateQuery } from '../middleware/validate.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const router = Router();
router.use(requireAuth, requireRole('COMPANY_ADMIN', 'SUPER_ADMIN'));

const querySchema = z.object({
  action: z.string().max(60).optional(),
  entityType: z.string().max(40).optional(),
  entityId: z.string().max(40).optional(),
  actorUserId: z.string().cuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

router.get(
  '/',
  validateQuery(querySchema),
  asyncHandler(async (req, res) => {
    const { user } = req.auth;
    const { action, entityType, entityId, actorUserId, limit } = req.validatedQuery;

    const logs = await prisma.auditLog.findMany({
      where: {
        // Un admin de empresa solo ve la auditoría de su empresa.
        ...(user.role === 'SUPER_ADMIN' ? {} : { companyId: user.companyId }),
        ...(action ? { action } : {}),
        ...(entityType ? { entityType } : {}),
        ...(entityId ? { entityId } : {}),
        ...(actorUserId ? { actorUserId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { actor: { select: { id: true, username: true, firstName: true, lastName: true } } },
    });

    res.json({
      logs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        actor: log.actor
          ? {
              id: log.actor.id,
              username: log.actor.username,
              fullName: `${log.actor.firstName} ${log.actor.lastName}`.trim(),
            }
          : null,
        before: log.before,
        after: log.after,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
      })),
    });
  }),
);

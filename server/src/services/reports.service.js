/**
 * Informes de horas.
 */
import { prisma } from '../lib/prisma.js';
import { buildReport } from '../lib/hours.js';

/** Margen a ambos lados del rango para no cortar sesiones que cruzan la medianoche. */
const MARGEN_MS = 24 * 3_600_000;

/** Informe de un usuario para un rango de fechas. */
export const reportForUser = async ({ user, company, range, now = new Date() }) => {
  const entries = await prisma.timeEntry.findMany({
    where: {
      userId: user.id,
      voidedAt: null,
      occurredAt: {
        gte: new Date(range.from.getTime() - MARGEN_MS),
        lt: new Date(range.to.getTime() + MARGEN_MS),
      },
    },
    orderBy: { occurredAt: 'asc' },
  });

  return buildReport({ entries, range, user, company, now });
};

/**
 * Informe de varios usuarios de una vez (panel de manager y de empresa).
 * Una sola consulta para todos: evita el problema N+1 cuando el equipo crece.
 */
export const reportForUsers = async ({ users, company, range, now = new Date() }) => {
  if (users.length === 0) return [];

  const entries = await prisma.timeEntry.findMany({
    where: {
      userId: { in: users.map((u) => u.id) },
      voidedAt: null,
      occurredAt: {
        gte: new Date(range.from.getTime() - MARGEN_MS),
        lt: new Date(range.to.getTime() + MARGEN_MS),
      },
    },
    orderBy: { occurredAt: 'asc' },
  });

  const porUsuario = new Map(users.map((u) => [u.id, []]));
  for (const entry of entries) porUsuario.get(entry.userId)?.push(entry);

  return users.map((user) => ({
    user,
    report: buildReport({ entries: porUsuario.get(user.id) ?? [], range, user, company, now }),
  }));
};

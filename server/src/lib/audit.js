/**
 * Registro de auditoría.
 *
 * Se escribe DENTRO de la misma transacción que la operación auditada: si la
 * operación se guarda, su rastro también. Esa es la diferencia entre un log
 * informativo y una traza con valor legal.
 */
import { prisma } from './prisma.js';
import { clientIp, clientUserAgent } from './http.js';

/** Campos que jamás pueden acabar escritos en la auditoría. */
const CAMPOS_SENSIBLES = new Set(['passwordHash', 'password', 'newPassword', 'currentPassword']);

/** Copia un objeto eliminando cualquier campo sensible, a cualquier profundidad. */
export const redact = (value) => {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redact);
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== 'object') return value;

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (CAMPOS_SENSIBLES.has(key)) continue;
    out[key] = redact(val);
  }
  return out;
};

const buildData = ({ companyId, actorUserId, action, entityType, entityId, before, after, req }) => ({
  companyId: companyId ?? null,
  actorUserId: actorUserId ?? null,
  action,
  entityType,
  entityId: entityId ?? null,
  before: before === undefined ? undefined : redact(before),
  after: after === undefined ? undefined : redact(after),
  ipAddress: req ? clientIp(req) : null,
  userAgent: req ? clientUserAgent(req) : null,
});

/**
 * Escribe una entrada de auditoría usando el cliente de la transacción en curso.
 * Si falla, la transacción entera se deshace: es intencionado.
 */
export const writeAudit = (tx, payload) => tx.auditLog.create({ data: buildData(payload) });

/**
 * Auditoría fuera de transacción para eventos informativos (login, logout).
 * Aquí un fallo no debe impedir la operación, así que solo se avisa por consola.
 */
export const safeAudit = async (payload) => {
  try {
    await prisma.auditLog.create({ data: buildData(payload) });
  } catch (error) {
    console.error('[audit] no se pudo registrar la acción', payload.action, error.message);
  }
};

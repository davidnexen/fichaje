/**
 * Fichajes.
 *
 * Regla innegociable del proyecto: la hora del fichaje la pone SIEMPRE el
 * servidor (`new Date()` aquí dentro). El cliente solo dice QUÉ ficha, nunca
 * CUÁNDO. Cualquier hora que llegue en el cuerpo de la petición se ignora.
 */
import { prisma } from '../lib/prisma.js';
import { buildSessions, ALLOWED_TRANSITIONS, STATE } from '../lib/hours.js';
import { writeAudit } from '../lib/audit.js';
import { clientIp, clientUserAgent } from '../lib/http.js';
import { conflict } from '../lib/errors.js';

/** Días hacia atrás que se leen para reconstruir el estado actual. */
const LOOKBACK_DAYS = 7;

export const ETIQUETAS_FICHAJE = {
  CLOCK_IN: 'entrada',
  CLOCK_OUT: 'salida',
  BREAK_START: 'inicio de pausa',
  BREAK_END: 'fin de pausa',
};

const ETIQUETAS_ESTADO = {
  [STATE.OUT]: 'fuera de jornada',
  [STATE.WORKING]: 'trabajando',
  [STATE.ON_BREAK]: 'en pausa',
};

/** Fichajes vigentes (no anulados) de un usuario dentro de un rango. */
export const findEntries = (userId, from, to) =>
  prisma.timeEntry.findMany({
    where: { userId, voidedAt: null, occurredAt: { gte: from, lt: to } },
    orderBy: { occurredAt: 'asc' },
  });

/** Estado actual de fichaje de un usuario y acciones que puede realizar ahora. */
export const getCurrentState = async (userId, now = new Date()) => {
  const from = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 3_600_000);
  const entries = await findEntries(userId, from, new Date(now.getTime() + 1000));
  const { state, openSince, sessions } = buildSessions(entries, now);

  const lastEntry = entries.length ? entries[entries.length - 1] : null;
  const openSession = sessions.find((session) => session.open) ?? null;
  const openBreak = openSession?.breaks.find((pause) => pause.open) ?? null;

  return {
    state,
    stateLabel: ETIQUETAS_ESTADO[state],
    openSince,
    breakSince: openBreak?.start ?? null,
    allowedActions: ALLOWED_TRANSITIONS[state],
    lastEntry: lastEntry
      ? { id: lastEntry.id, type: lastEntry.type, occurredAt: lastEntry.occurredAt }
      : null,
  };
};

/**
 * Registra un fichaje. `actor` es quien pulsa el botón y `subject` el titular
 * del fichaje (coinciden salvo en altas administrativas).
 */
export const createEntry = async ({ actor, subject, type, req, source = 'WEB' }) => {
  const now = new Date();
  const current = await getCurrentState(subject.id, now);

  if (!current.allowedActions.includes(type)) {
    const esperado = current.allowedActions.map((a) => ETIQUETAS_FICHAJE[a]).join(' o ');
    throw conflict(
      'TRANSICION_NO_VALIDA',
      `No puedes fichar ${ETIQUETAS_FICHAJE[type]} porque ahora mismo estás ${current.stateLabel}. ` +
        (esperado ? `Lo siguiente que puedes fichar es: ${esperado}.` : ''),
    );
  }

  return prisma.$transaction(async (tx) => {
    const entry = await tx.timeEntry.create({
      data: {
        companyId: subject.companyId,
        userId: subject.id,
        type,
        occurredAt: now, // hora de servidor: nunca la envía el cliente
        source,
        ipAddress: clientIp(req),
        userAgent: clientUserAgent(req),
        createdByUserId: actor.id,
      },
    });

    await writeAudit(tx, {
      companyId: subject.companyId,
      actorUserId: actor.id,
      action: 'entry.create',
      entityType: 'TimeEntry',
      entityId: entry.id,
      after: { userId: entry.userId, type: entry.type, occurredAt: entry.occurredAt, source },
      req,
    });

    return entry;
  });
};

/**
 * Estado actual de VARIOS usuarios con una sola consulta.
 *
 * El panel de manager necesita saber quién está fichado ahora mismo. Consultar
 * usuario por usuario funcionaría con un equipo de cinco personas y se caería
 * con uno de cincuenta, así que se leen todos los fichajes de una vez y los
 * estados se reconstruyen en memoria.
 */
export const getStatesForUsers = async (userIds, now = new Date()) => {
  const estados = new Map();
  if (userIds.length === 0) return estados;

  const desde = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 3_600_000);
  const fichajes = await prisma.timeEntry.findMany({
    where: {
      userId: { in: userIds },
      voidedAt: null,
      occurredAt: { gte: desde, lt: new Date(now.getTime() + 1000) },
    },
    orderBy: { occurredAt: 'asc' },
  });

  const porUsuario = new Map(userIds.map((id) => [id, []]));
  for (const fichaje of fichajes) porUsuario.get(fichaje.userId)?.push(fichaje);

  for (const userId of userIds) {
    const propios = porUsuario.get(userId) ?? [];
    const { state, openSince, sessions } = buildSessions(propios, now);
    const abierta = sessions.find((sesion) => sesion.open) ?? null;
    const pausaAbierta = abierta?.breaks.find((pausa) => pausa.open) ?? null;
    const ultimo = propios.length ? propios[propios.length - 1] : null;

    estados.set(userId, {
      state,
      stateLabel: ETIQUETAS_ESTADO[state],
      openSince,
      breakSince: pausaAbierta?.start ?? null,
      allowedActions: ALLOWED_TRANSITIONS[state],
      lastEntry: ultimo ? { id: ultimo.id, type: ultimo.type, occurredAt: ultimo.occurredAt } : null,
    });
  }

  return estados;
};

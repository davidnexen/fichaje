/**
 * Incidencias: el ÚNICO camino por el que un fichaje puede cambiar.
 *
 * Aprobar una incidencia no edita nada: anula el fichaje erróneo (que sigue en
 * la base de datos, marcado) y crea uno nuevo enlazado a la incidencia. Así
 * siempre se puede reconstruir qué se registró, qué se corrigió, quién lo pidió
 * y quién lo autorizó.
 */
import { prisma } from '../lib/prisma.js';
import { writeAudit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { isAdmin, isManagerOrAbove, visibleUsersFilter } from '../middleware/auth.js';

const INCLUDE_COMPLETO = {
  subjectUser: { include: { team: true } },
  createdBy: true,
  resolvedBy: true,
  targetEntry: true,
};

/** Tipos que ya están operativos en el MVP (ausencias y vacaciones son de fase 2). */
const TIPOS_MVP = new Set(['MISSED_ENTRY', 'TIME_CORRECTION']);

/**
 * Comprueba que quien resuelve puede hacerlo sobre el usuario afectado.
 * Un manager no puede aprobar sus propias incidencias: eso lo hace un admin.
 */
const assertPuedeResolver = (auth, incident) => {
  if (!isManagerOrAbove(auth.user)) {
    throw forbidden('SIN_PERMISOS', 'Solo un responsable puede resolver incidencias.');
  }
  if (incident.subjectUserId === auth.user.id && !isAdmin(auth.user)) {
    throw forbidden(
      'AUTOAPROBACION_NO_PERMITIDA',
      'No puedes resolver tus propias incidencias. Debe hacerlo un administrador.',
    );
  }
  if (auth.user.role === 'MANAGER') {
    const equipoDelAfectado = incident.subjectUser.teamId;
    if (!equipoDelAfectado || !auth.managedTeamIds.includes(equipoDelAfectado)) {
      throw forbidden('SIN_ACCESO_USUARIO', 'Ese usuario no pertenece a un equipo que gestionas.');
    }
  } else if (auth.user.role === 'COMPANY_ADMIN' && incident.companyId !== auth.user.companyId) {
    throw forbidden('SIN_ACCESO_USUARIO', 'La incidencia pertenece a otra empresa.');
  }
};

export const createIncident = async ({ auth, subject, data, req }) => {
  if (!TIPOS_MVP.has(data.type)) {
    throw badRequest(
      'TIPO_NO_DISPONIBLE',
      'La gestión de ausencias y vacaciones estará disponible en una fase posterior.',
    );
  }

  const now = new Date();
  if (data.proposedAt && data.proposedAt > now) {
    throw badRequest('HORA_FUTURA', 'No puedes proponer una hora que todavía no ha ocurrido.');
  }

  // Una corrección necesita saber sobre qué fichaje actúa.
  if (data.type === 'TIME_CORRECTION' && !data.targetEntryId) {
    throw badRequest('FICHAJE_REQUERIDO', 'Indica qué fichaje quieres corregir.');
  }
  // Un olvido necesita saber qué fichaje falta y a qué hora.
  if (data.type === 'MISSED_ENTRY' && (!data.proposedType || !data.proposedAt)) {
    throw badRequest(
      'DATOS_INCOMPLETOS',
      'Indica qué fichaje olvidaste y a qué hora debería haberse registrado.',
    );
  }

  if (data.targetEntryId) {
    const target = await prisma.timeEntry.findUnique({ where: { id: data.targetEntryId } });
    if (!target || target.userId !== subject.id) {
      throw notFound('FICHAJE_NO_ENCONTRADO', 'El fichaje indicado no existe.');
    }
    if (target.voidedAt) {
      throw conflict('FICHAJE_ANULADO', 'Ese fichaje ya fue anulado por otra incidencia.');
    }
  }

  return prisma.$transaction(async (tx) => {
    const incident = await tx.incident.create({
      data: {
        companyId: subject.companyId,
        subjectUserId: subject.id,
        createdByUserId: auth.user.id,
        type: data.type,
        reason: data.reason,
        targetEntryId: data.targetEntryId ?? null,
        proposedType: data.proposedType ?? null,
        proposedAt: data.proposedAt ?? null,
      },
      include: INCLUDE_COMPLETO,
    });

    await writeAudit(tx, {
      companyId: subject.companyId,
      actorUserId: auth.user.id,
      action: 'incident.create',
      entityType: 'Incident',
      entityId: incident.id,
      after: {
        type: incident.type,
        subjectUserId: incident.subjectUserId,
        targetEntryId: incident.targetEntryId,
        proposedType: incident.proposedType,
        proposedAt: incident.proposedAt,
        reason: incident.reason,
      },
      req,
    });

    return incident;
  });
};

export const listIncidents = async ({ auth, status, scope = 'auto', take = 100 }) => {
  const where = {};
  if (status) where.status = status;

  if (scope === 'mine' || !isManagerOrAbove(auth.user)) {
    where.subjectUserId = auth.user.id;
  } else {
    // Solo incidencias de usuarios que el solicitante puede ver.
    where.subjectUser = visibleUsersFilter(auth);
  }

  return prisma.incident.findMany({
    where,
    include: INCLUDE_COMPLETO,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    take,
  });
};

export const getIncident = async (id) => {
  const incident = await prisma.incident.findUnique({ where: { id }, include: INCLUDE_COMPLETO });
  if (!incident) throw notFound('INCIDENCIA_NO_ENCONTRADA', 'La incidencia no existe.');
  return incident;
};

/**
 * Aprueba una incidencia y APLICA la corrección: anula el fichaje erróneo y
 * crea el corregido. Todo dentro de una transacción; o cuadra entero o no pasa.
 */
export const approveIncident = async ({ auth, incidentId, resolutionNote, req }) => {
  const incident = await getIncident(incidentId);
  assertPuedeResolver(auth, incident);

  if (incident.status !== 'PENDING') {
    throw conflict('INCIDENCIA_YA_RESUELTA', 'Esta incidencia ya no está pendiente.');
  }

  const now = new Date();

  return prisma.$transaction(async (tx) => {
    // 1. Anular el fichaje erróneo, si lo hay. Nunca se borra.
    if (incident.targetEntryId) {
      const anulados = await tx.timeEntry.updateMany({
        where: { id: incident.targetEntryId, voidedAt: null },
        data: {
          voidedAt: now,
          voidedByIncidentId: incident.id,
          voidReason: `Anulado por la incidencia ${incident.id}`,
        },
      });
      if (anulados.count === 0) {
        throw conflict('FICHAJE_ANULADO', 'El fichaje ya había sido anulado. Revisa la incidencia.');
      }
      await writeAudit(tx, {
        companyId: incident.companyId,
        actorUserId: auth.user.id,
        action: 'entry.void',
        entityType: 'TimeEntry',
        entityId: incident.targetEntryId,
        before: {
          type: incident.targetEntry.type,
          occurredAt: incident.targetEntry.occurredAt,
          voidedAt: null,
        },
        after: { voidedAt: now, voidedByIncidentId: incident.id },
        req,
      });
    }

    // 2. Crear el fichaje corregido, si la incidencia lo propone.
    let created = null;
    if (incident.proposedType && incident.proposedAt) {
      created = await tx.timeEntry.create({
        data: {
          companyId: incident.companyId,
          userId: incident.subjectUserId,
          type: incident.proposedType,
          occurredAt: incident.proposedAt,
          source: 'INCIDENT_CORRECTION',
          createdByUserId: auth.user.id, // quien autoriza, no quien lo pidió
          createdByIncidentId: incident.id,
        },
      });
      await writeAudit(tx, {
        companyId: incident.companyId,
        actorUserId: auth.user.id,
        action: 'entry.create_from_incident',
        entityType: 'TimeEntry',
        entityId: created.id,
        after: {
          userId: created.userId,
          type: created.type,
          occurredAt: created.occurredAt,
          incidentId: incident.id,
        },
        req,
      });
    }

    // 3. Cerrar la incidencia.
    const updated = await tx.incident.update({
      where: { id: incident.id },
      data: {
        status: 'APPROVED',
        resolvedByUserId: auth.user.id,
        resolvedAt: now,
        resolutionNote: resolutionNote ?? null,
      },
      include: INCLUDE_COMPLETO,
    });

    await writeAudit(tx, {
      companyId: incident.companyId,
      actorUserId: auth.user.id,
      action: 'incident.approve',
      entityType: 'Incident',
      entityId: incident.id,
      before: { status: 'PENDING' },
      after: {
        status: 'APPROVED',
        resolutionNote: resolutionNote ?? null,
        voidedEntryId: incident.targetEntryId,
        createdEntryId: created?.id ?? null,
      },
      req,
    });

    return updated;
  });
};

export const rejectIncident = async ({ auth, incidentId, resolutionNote, req }) => {
  const incident = await getIncident(incidentId);
  assertPuedeResolver(auth, incident);

  if (incident.status !== 'PENDING') {
    throw conflict('INCIDENCIA_YA_RESUELTA', 'Esta incidencia ya no está pendiente.');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.incident.update({
      where: { id: incident.id },
      data: {
        status: 'REJECTED',
        resolvedByUserId: auth.user.id,
        resolvedAt: new Date(),
        resolutionNote: resolutionNote ?? null,
      },
      include: INCLUDE_COMPLETO,
    });

    await writeAudit(tx, {
      companyId: incident.companyId,
      actorUserId: auth.user.id,
      action: 'incident.reject',
      entityType: 'Incident',
      entityId: incident.id,
      before: { status: 'PENDING' },
      after: { status: 'REJECTED', resolutionNote: resolutionNote ?? null },
      req,
    });

    return updated;
  });
};

/** Retirar una incidencia propia mientras siga pendiente. */
export const cancelIncident = async ({ auth, incidentId, req }) => {
  const incident = await getIncident(incidentId);

  if (incident.createdByUserId !== auth.user.id) {
    throw forbidden('SIN_PERMISOS', 'Solo quien creó la incidencia puede retirarla.');
  }
  if (incident.status !== 'PENDING') {
    throw conflict('INCIDENCIA_YA_RESUELTA', 'Esta incidencia ya no está pendiente.');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.incident.update({
      where: { id: incident.id },
      data: { status: 'CANCELLED', resolvedAt: new Date() },
      include: INCLUDE_COMPLETO,
    });

    await writeAudit(tx, {
      companyId: incident.companyId,
      actorUserId: auth.user.id,
      action: 'incident.cancel',
      entityType: 'Incident',
      entityId: incident.id,
      before: { status: 'PENDING' },
      after: { status: 'CANCELLED' },
      req,
    });

    return updated;
  });
};

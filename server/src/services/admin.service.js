/**
 * Administración de la empresa: personas y equipos.
 *
 * Tres reglas que protegen a la empresa de sí misma y que se aplican aquí, no
 * en la interfaz:
 *   1. Nadie puede darse de baja ni degradarse a sí mismo (evita el bloqueo
 *      accidental de la propia cuenta).
 *   2. Siempre debe quedar al menos un administrador activo.
 *   3. Una baja nunca borra: desactiva, cierra sus sesiones y conserva sus
 *      fichajes, porque la ley obliga a guardarlos cuatro años.
 */
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import { writeAudit } from '../lib/audit.js';
import { generarPasswordTemporal } from '../lib/passwords.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';

const INCLUDE_USUARIO = { team: true, managedTeams: { include: { team: true } } };

/** Roles que un administrador de empresa puede asignar. */
export const ROLES_ASIGNABLES = ['EMPLOYEE', 'MANAGER', 'COMPANY_ADMIN'];

const buscarUsuarioDeLaEmpresa = async (companyId, userId) => {
  const usuario = await prisma.user.findFirst({
    where: { id: userId, companyId },
    include: INCLUDE_USUARIO,
  });
  if (!usuario) throw notFound('USUARIO_NO_ENCONTRADO', 'El usuario no existe en esta empresa.');
  return usuario;
};

const validarEquipo = async (companyId, teamId) => {
  if (!teamId) return null;
  const equipo = await prisma.team.findFirst({ where: { id: teamId, companyId } });
  if (!equipo) throw badRequest('EQUIPO_NO_ENCONTRADO', 'El equipo indicado no existe.');
  return equipo;
};

/** Impide dejar la empresa sin ningún administrador activo. */
const assertQuedaAlgunAdmin = async (companyId, usuarioAfectadoId) => {
  const admins = await prisma.user.count({
    where: {
      companyId,
      status: 'ACTIVE',
      role: { in: ['COMPANY_ADMIN', 'SUPER_ADMIN'] },
      id: { not: usuarioAfectadoId },
    },
  });
  if (admins === 0) {
    throw conflict(
      'ULTIMO_ADMINISTRADOR',
      'No puedes dejar la empresa sin administradores. Nombra antes a otra persona.',
    );
  }
};

export const listUsers = ({ companyId, incluirInactivos = true }) =>
  prisma.user.findMany({
    where: { companyId, ...(incluirInactivos ? {} : { status: 'ACTIVE' }) },
    include: INCLUDE_USUARIO,
    orderBy: [{ status: 'asc' }, { firstName: 'asc' }, { lastName: 'asc' }],
  });

/**
 * Alta de una persona. Devuelve la contraseña temporal en claro UNA vez: es la
 * única ocasión en la que existe fuera del hash, y quien da el alta debe
 * entregarla por un canal seguro.
 */
export const createUser = async ({ auth, datos, req }) => {
  const { company } = auth;
  await validarEquipo(company.id, datos.teamId);

  if (!ROLES_ASIGNABLES.includes(datos.role)) {
    throw badRequest('ROL_NO_VALIDO', 'Ese rol no se puede asignar desde aquí.');
  }
  // Un manager sin equipos asignados no vería a nadie; un empleado sin equipo
  // no aparecería en ningún panel. Se avisa en el momento del alta.
  if (datos.role === 'EMPLOYEE' && !datos.teamId) {
    throw badRequest('EQUIPO_REQUERIDO', 'Un empleado debe pertenecer a un equipo.');
  }

  const passwordTemporal = generarPasswordTemporal();
  const passwordHash = await bcrypt.hash(passwordTemporal, env.BCRYPT_ROUNDS);

  const usuario = await prisma.$transaction(async (tx) => {
    const creado = await tx.user.create({
      data: {
        companyId: company.id,
        teamId: datos.teamId ?? null,
        username: datos.username,
        email: datos.email ?? null,
        passwordHash,
        firstName: datos.firstName,
        lastName: datos.lastName,
        role: datos.role,
        weeklyHoursTarget: datos.weeklyHoursTarget ?? null,
        workdaysPerWeek: datos.workdaysPerWeek ?? null,
        mustChangePassword: true,
      },
      include: INCLUDE_USUARIO,
    });

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'user.create',
      entityType: 'User',
      entityId: creado.id,
      after: {
        username: creado.username,
        firstName: creado.firstName,
        lastName: creado.lastName,
        role: creado.role,
        teamId: creado.teamId,
      },
      req,
    });

    return creado;
  });

  return { usuario, passwordTemporal };
};

/** Cambio de datos, rol, equipo o jornada de una persona. */
export const updateUser = async ({ auth, userId, cambios, req }) => {
  const { company } = auth;
  const antes = await buscarUsuarioDeLaEmpresa(company.id, userId);

  if (cambios.teamId !== undefined) await validarEquipo(company.id, cambios.teamId);

  if (cambios.role !== undefined) {
    if (!ROLES_ASIGNABLES.includes(cambios.role)) {
      throw badRequest('ROL_NO_VALIDO', 'Ese rol no se puede asignar desde aquí.');
    }
    if (userId === auth.user.id && cambios.role !== antes.role) {
      throw conflict(
        'AUTOCAMBIO_DE_ROL',
        'No puedes cambiar tu propio rol. Pídeselo a otro administrador.',
      );
    }
    const dejaDeSerAdmin =
      ['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(antes.role) &&
      !['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(cambios.role);
    if (dejaDeSerAdmin) await assertQuedaAlgunAdmin(company.id, userId);
  }

  const rolFinal = cambios.role ?? antes.role;
  const equipoFinal = cambios.teamId !== undefined ? cambios.teamId : antes.teamId;
  if (rolFinal === 'EMPLOYEE' && !equipoFinal) {
    throw badRequest('EQUIPO_REQUERIDO', 'Un empleado debe pertenecer a un equipo.');
  }

  return prisma.$transaction(async (tx) => {
    const actualizado = await tx.user.update({
      where: { id: userId },
      data: {
        ...(cambios.firstName !== undefined ? { firstName: cambios.firstName } : {}),
        ...(cambios.lastName !== undefined ? { lastName: cambios.lastName } : {}),
        ...(cambios.email !== undefined ? { email: cambios.email || null } : {}),
        ...(cambios.role !== undefined ? { role: cambios.role } : {}),
        ...(cambios.teamId !== undefined ? { teamId: cambios.teamId } : {}),
        ...(cambios.weeklyHoursTarget !== undefined
          ? { weeklyHoursTarget: cambios.weeklyHoursTarget }
          : {}),
        ...(cambios.workdaysPerWeek !== undefined
          ? { workdaysPerWeek: cambios.workdaysPerWeek }
          : {}),
        // Un cambio de rol o de equipo altera lo que la persona puede ver: sus
        // sesiones abiertas se cierran para que las reabra con el alcance
        // nuevo. Nunca se hace sobre uno mismo, para no autoexpulsarse.
        ...((cambios.role !== undefined || cambios.teamId !== undefined) &&
        userId !== auth.user.id
          ? { tokenVersion: { increment: 1 } }
          : {}),
      },
      include: INCLUDE_USUARIO,
    });

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'user.update',
      entityType: 'User',
      entityId: userId,
      before: {
        firstName: antes.firstName,
        lastName: antes.lastName,
        email: antes.email,
        role: antes.role,
        teamId: antes.teamId,
        weeklyHoursTarget: antes.weeklyHoursTarget,
      },
      after: {
        firstName: actualizado.firstName,
        lastName: actualizado.lastName,
        email: actualizado.email,
        role: actualizado.role,
        teamId: actualizado.teamId,
        weeklyHoursTarget: actualizado.weeklyHoursTarget,
      },
      req,
    });

    return actualizado;
  });
};

/** Baja: desactiva y cierra sus sesiones. Nunca borra sus fichajes. */
export const deactivateUser = async ({ auth, userId, req }) => {
  const { company } = auth;
  const usuario = await buscarUsuarioDeLaEmpresa(company.id, userId);

  if (userId === auth.user.id) {
    throw conflict('AUTOBAJA', 'No puedes darte de baja a ti mismo.');
  }
  if (usuario.status === 'INACTIVE') {
    throw conflict('YA_INACTIVO', 'Esta persona ya está dada de baja.');
  }
  if (['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(usuario.role)) {
    await assertQuedaAlgunAdmin(company.id, userId);
  }

  return prisma.$transaction(async (tx) => {
    const actualizado = await tx.user.update({
      where: { id: userId },
      data: {
        status: 'INACTIVE',
        deactivatedAt: new Date(),
        tokenVersion: { increment: 1 }, // cierra sus sesiones al instante
      },
      include: INCLUDE_USUARIO,
    });

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'user.deactivate',
      entityType: 'User',
      entityId: userId,
      before: { status: 'ACTIVE' },
      after: { status: 'INACTIVE', username: usuario.username },
      req,
    });

    return actualizado;
  });
};

export const activateUser = async ({ auth, userId, req }) => {
  const { company } = auth;
  const usuario = await buscarUsuarioDeLaEmpresa(company.id, userId);

  if (usuario.status === 'ACTIVE') {
    throw conflict('YA_ACTIVO', 'Esta persona ya está activa.');
  }

  return prisma.$transaction(async (tx) => {
    const actualizado = await tx.user.update({
      where: { id: userId },
      data: { status: 'ACTIVE', deactivatedAt: null },
      include: INCLUDE_USUARIO,
    });

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'user.activate',
      entityType: 'User',
      entityId: userId,
      before: { status: 'INACTIVE' },
      after: { status: 'ACTIVE', username: usuario.username },
      req,
    });

    return actualizado;
  });
};

/** Nueva contraseña temporal. La antigua deja de valer y sus sesiones se cierran. */
export const resetPassword = async ({ auth, userId, req }) => {
  const { company } = auth;
  const usuario = await buscarUsuarioDeLaEmpresa(company.id, userId);

  const passwordTemporal = generarPasswordTemporal();
  const passwordHash = await bcrypt.hash(passwordTemporal, env.BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { passwordHash, mustChangePassword: true, tokenVersion: { increment: 1 } },
    });

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'user.reset_password',
      entityType: 'User',
      entityId: userId,
      after: { username: usuario.username },
      req,
    });
  });

  return { usuario, passwordTemporal };
};

// ─────────────────────────────── EQUIPOS ───────────────────────────────

export const listTeams = (companyId) =>
  prisma.team.findMany({
    where: { companyId },
    include: {
      managers: { include: { user: true } },
      _count: { select: { members: true } },
    },
    orderBy: { name: 'asc' },
  });

export const createTeam = async ({ auth, name, req }) => {
  const { company } = auth;

  return prisma.$transaction(async (tx) => {
    const equipo = await tx.team.create({ data: { companyId: company.id, name } });
    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'team.create',
      entityType: 'Team',
      entityId: equipo.id,
      after: { name },
      req,
    });
    return equipo;
  });
};

export const updateTeam = async ({ auth, teamId, cambios, req }) => {
  const { company } = auth;
  const antes = await prisma.team.findFirst({ where: { id: teamId, companyId: company.id } });
  if (!antes) throw notFound('EQUIPO_NO_ENCONTRADO', 'El equipo no existe.');

  return prisma.$transaction(async (tx) => {
    const actualizado = await tx.team.update({ where: { id: teamId }, data: cambios });
    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'team.update',
      entityType: 'Team',
      entityId: teamId,
      before: { name: antes.name, isActive: antes.isActive },
      after: { name: actualizado.name, isActive: actualizado.isActive },
      req,
    });
    return actualizado;
  });
};

/** Sustituye por completo la lista de responsables de un equipo. */
export const setTeamManagers = async ({ auth, teamId, userIds, req }) => {
  const { company } = auth;
  const equipo = await prisma.team.findFirst({ where: { id: teamId, companyId: company.id } });
  if (!equipo) throw notFound('EQUIPO_NO_ENCONTRADO', 'El equipo no existe.');

  const candidatos = await prisma.user.findMany({
    where: { id: { in: userIds }, companyId: company.id, status: 'ACTIVE' },
  });
  if (candidatos.length !== userIds.length) {
    throw badRequest('USUARIO_NO_VALIDO', 'Alguna de las personas indicadas no existe o está de baja.');
  }
  const sinPermisos = candidatos.filter(
    (candidato) => !['MANAGER', 'COMPANY_ADMIN', 'SUPER_ADMIN'].includes(candidato.role),
  );
  if (sinPermisos.length > 0) {
    throw badRequest(
      'ROL_INSUFICIENTE',
      `Para gestionar un equipo hay que tener rol de manager o administrador: ${sinPermisos
        .map((u) => u.username)
        .join(', ')}.`,
    );
  }

  return prisma.$transaction(async (tx) => {
    const antes = await tx.teamManager.findMany({ where: { teamId } });
    await tx.teamManager.deleteMany({ where: { teamId } });
    if (userIds.length > 0) {
      await tx.teamManager.createMany({ data: userIds.map((userId) => ({ teamId, userId })) });
    }
    // Cambiar quién gestiona el equipo cambia lo que esas personas pueden ver,
    // así que se les cierra la sesión para que la reabran con el alcance nuevo.
    // A quien ejecuta el cambio NUNCA se le cierra: un administrador que se
    // asigna un equipo a sí mismo se expulsaría de su propia sesión.
    const afectados = [...new Set([...antes.map((link) => link.userId), ...userIds])].filter(
      (id) => id !== auth.user.id,
    );
    if (afectados.length > 0) {
      await tx.user.updateMany({
        where: { id: { in: afectados } },
        data: { tokenVersion: { increment: 1 } },
      });
    }

    await writeAudit(tx, {
      companyId: company.id,
      actorUserId: auth.user.id,
      action: 'team.set_managers',
      entityType: 'Team',
      entityId: teamId,
      before: { managerIds: antes.map((link) => link.userId) },
      after: { managerIds: userIds },
      req,
    });

    return tx.team.findUnique({
      where: { id: teamId },
      include: { managers: { include: { user: true } }, _count: { select: { members: true } } },
    });
  });
};

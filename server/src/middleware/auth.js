/**
 * Autenticación y control de acceso.
 *
 * Reglas de visibilidad de datos ajenos:
 *   - EMPLOYEE      → solo sus propios datos
 *   - MANAGER       → los suyos y los de los miembros de los equipos que gestiona
 *   - COMPANY_ADMIN → cualquiera de su empresa
 *   - SUPER_ADMIN   → cualquiera (multi-empresa, uso futuro)
 */
import { prisma } from '../lib/prisma.js';
import { extractToken, verifyToken } from '../lib/tokens.js';
import { asyncHandler } from '../lib/http.js';
import { unauthorized, forbidden } from '../lib/errors.js';

/** Exige sesión válida y deja el usuario y su empresa en `req.auth`. */
export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw unauthorized('NO_AUTENTICADO', 'Necesitas iniciar sesión.');

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    throw unauthorized('SESION_INVALIDA', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { company: true, team: true, managedTeams: { select: { teamId: true } } },
  });

  if (!user) throw unauthorized('SESION_INVALIDA', 'Tu sesión ya no es válida.');
  if (user.status !== 'ACTIVE') {
    throw unauthorized('USUARIO_INACTIVO', 'Tu cuenta está desactivada. Contacta con administración.');
  }
  // Cambio de contraseña o baja invalidan al instante todos los tokens previos.
  if (user.tokenVersion !== payload.tv) {
    throw unauthorized('SESION_CADUCADA', 'Tu sesión ha caducado. Vuelve a iniciar sesión.');
  }
  if (!user.company.isActive) {
    throw unauthorized('EMPRESA_INACTIVA', 'La empresa está desactivada.');
  }

  req.auth = {
    user,
    company: user.company,
    managedTeamIds: user.managedTeams.map((link) => link.teamId),
  };
  next();
});

/** Restringe una ruta a determinados roles. */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.auth) return next(unauthorized('NO_AUTENTICADO', 'Necesitas iniciar sesión.'));
  if (!roles.includes(req.auth.user.role)) {
    return next(forbidden('SIN_PERMISOS', 'No tienes permisos para esta acción.'));
  }
  next();
};

export const isManagerOrAbove = (user) =>
  ['MANAGER', 'COMPANY_ADMIN', 'SUPER_ADMIN'].includes(user.role);

export const isAdmin = (user) => ['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(user.role);

/**
 * Filtro de Prisma con los usuarios que el solicitante puede consultar.
 * Se usa en todas las listas para que el alcance nunca dependa de que la ruta
 * "se acuerde" de filtrar.
 */
export const visibleUsersFilter = (auth) => {
  const { user, managedTeamIds } = auth;

  if (user.role === 'SUPER_ADMIN') return {};
  if (user.role === 'COMPANY_ADMIN') return { companyId: user.companyId };
  if (user.role === 'MANAGER') {
    return {
      companyId: user.companyId,
      OR: [{ id: user.id }, { teamId: { in: managedTeamIds.length ? managedTeamIds : ['__ninguno__'] } }],
    };
  }
  return { id: user.id };
};

/** ¿Puede `auth` ver los datos de `targetUserId`? Lanza 403 si no. */
export const assertCanAccessUser = async (auth, targetUserId) => {
  if (auth.user.id === targetUserId) return auth.user;

  const target = await prisma.user.findFirst({
    where: { AND: [{ id: targetUserId }, visibleUsersFilter(auth)] },
    include: { team: true, company: true },
  });

  if (!target) {
    throw forbidden('SIN_ACCESO_USUARIO', 'No tienes acceso a los datos de este usuario.');
  }
  return target;
};

/**
 * Conversión de entidades de base de datos a la forma que ve el cliente.
 *
 * Todo lo que sale por la API pasa por aquí. Es la garantía de que el
 * `passwordHash` no puede escaparse por descuido en ninguna respuesta.
 */

export const publicUser = (user) => ({
  id: user.id,
  username: user.username,
  email: user.email ?? null,
  firstName: user.firstName,
  lastName: user.lastName,
  fullName: `${user.firstName} ${user.lastName}`.trim(),
  role: user.role,
  status: user.status,
  companyId: user.companyId,
  teamId: user.teamId ?? null,
  team: user.team ? { id: user.team.id, name: user.team.name } : null,
  weeklyHoursTarget: user.weeklyHoursTarget === null || user.weeklyHoursTarget === undefined
    ? null
    : Number(user.weeklyHoursTarget),
  workdaysPerWeek: user.workdaysPerWeek ?? null,
  mustChangePassword: user.mustChangePassword,
  lastLoginAt: user.lastLoginAt ?? null,
  createdAt: user.createdAt,
});

export const publicCompany = (company) => ({
  id: company.id,
  name: company.name,
  slug: company.slug,
  timezone: company.timezone,
  locale: company.locale,
  defaultWeeklyHours: Number(company.defaultWeeklyHours),
  defaultWorkdaysPerWeek: company.defaultWorkdaysPerWeek,
  maxDailyHours: Number(company.maxDailyHours),
  maxHoursWithoutBreak: Number(company.maxHoursWithoutBreak),
});

export const publicEntry = (entry) => ({
  id: entry.id,
  userId: entry.userId,
  type: entry.type,
  occurredAt: entry.occurredAt,
  source: entry.source,
  ipAddress: entry.ipAddress ?? null,
  voided: Boolean(entry.voidedAt),
  voidedAt: entry.voidedAt ?? null,
  voidReason: entry.voidReason ?? null,
  createdByIncidentId: entry.createdByIncidentId ?? null,
  createdBySelf: entry.createdByUserId === entry.userId,
  createdAt: entry.createdAt,
});

export const publicIncident = (incident) => ({
  id: incident.id,
  type: incident.type,
  status: incident.status,
  reason: incident.reason,
  subjectUserId: incident.subjectUserId,
  subjectUser: incident.subjectUser ? publicUser(incident.subjectUser) : undefined,
  createdByUserId: incident.createdByUserId,
  createdBy: incident.createdBy ? publicUser(incident.createdBy) : undefined,
  targetEntryId: incident.targetEntryId ?? null,
  targetEntry: incident.targetEntry ? publicEntry(incident.targetEntry) : undefined,
  proposedType: incident.proposedType ?? null,
  proposedAt: incident.proposedAt ?? null,
  startDate: incident.startDate ?? null,
  endDate: incident.endDate ?? null,
  resolvedByUserId: incident.resolvedByUserId ?? null,
  resolvedBy: incident.resolvedBy ? publicUser(incident.resolvedBy) : undefined,
  resolvedAt: incident.resolvedAt ?? null,
  resolutionNote: incident.resolutionNote ?? null,
  createdAt: incident.createdAt,
  updatedAt: incident.updatedAt,
});

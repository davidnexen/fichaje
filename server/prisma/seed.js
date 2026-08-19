/**
 * Datos de prueba para desarrollo.
 *
 * BORRA Y RECREA todo el contenido de la base de datos, así que se niega a
 * ejecutarse en producción. Para crear la empresa real y su primer admin en
 * Railway se usa `npm run db:bootstrap`, que no borra nada.
 */
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

if (process.env.NODE_ENV === 'production') {
  console.error('[seed] No se puede sembrar datos de prueba en producción. Usa db:bootstrap.');
  process.exit(1);
}

/**
 * Con `--si-vacio` solo siembra si la base de datos está recién creada. Es lo
 * que usa `docker compose up`: la primera vez rellena los datos de prueba, y en
 * los arranques siguientes respeta lo que hayas ido creando tú.
 */
const SOLO_SI_VACIO = process.argv.includes('--si-vacio');

const TZ = 'Europe/Madrid';
const ROUNDS = 10; // en desarrollo bajamos el coste de bcrypt para que el seed sea rápido

/** Contraseñas de PRUEBA. Nunca se reutilizan en producción. */
const CLAVES = {
  admin: 'AdminPrueba2026',
  manager: 'ManagerPrueba2026',
  empleado: 'EmpleadoPrueba2026',
};

const hash = (plain) => bcrypt.hashSync(plain, ROUNDS);

/** Instante UTC correspondiente a una hora local de un día concreto. */
const at = (isoDate, hour, minute = 0) =>
  DateTime.fromISO(isoDate, { zone: TZ }).set({ hour, minute, second: 0, millisecond: 0 }).toJSDate();

/** Retrocede desde hoy hasta el N-ésimo día laborable anterior (evita fines de semana). */
const diaLaborableAtras = (desde, cuantos) => {
  let cursor = desde;
  let restantes = cuantos;
  while (restantes > 0) {
    cursor = cursor.minus({ days: 1 });
    if (cursor.weekday <= 5) restantes -= 1;
  }
  return cursor;
};

const limpiar = async () => {
  // El orden importa: primero lo que apunta a otras tablas.
  await prisma.auditLog.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.timeEntry.updateMany({ data: { voidedByIncidentId: null, createdByIncidentId: null } });
  await prisma.incident.deleteMany();
  await prisma.timeEntry.deleteMany();
  await prisma.teamManager.deleteMany();
  await prisma.user.deleteMany();
  await prisma.team.deleteMany();
  await prisma.company.deleteMany();
};

const main = async () => {
  if (SOLO_SI_VACIO && (await prisma.company.count()) > 0) {
    console.log('[seed] La base de datos ya tiene datos: no se toca nada.');
    return;
  }

  console.log('[seed] limpiando base de datos...');
  await limpiar();

  console.log('[seed] creando empresa y equipos...');
  const empresa = await prisma.company.create({
    data: {
      name: 'Estudio Demo',
      slug: 'estudio-demo',
      timezone: TZ,
      defaultWeeklyHours: 40,
      defaultWorkdaysPerWeek: 5,
      maxDailyHours: 9,
      maxHoursWithoutBreak: 6,
    },
  });

  const producto = await prisma.team.create({
    data: { companyId: empresa.id, name: 'Producto' },
  });
  const operaciones = await prisma.team.create({
    data: { companyId: empresa.id, name: 'Operaciones' },
  });

  console.log('[seed] creando usuarios...');
  const admin = await prisma.user.create({
    data: {
      companyId: empresa.id,
      username: 'admin',
      email: 'admin@estudiodemo.test',
      passwordHash: hash(CLAVES.admin),
      firstName: 'Alicia',
      lastName: 'Serrano',
      role: 'COMPANY_ADMIN',
    },
  });

  const manager = await prisma.user.create({
    data: {
      companyId: empresa.id,
      teamId: producto.id,
      username: 'ana.garcia',
      email: 'ana.garcia@estudiodemo.test',
      passwordHash: hash(CLAVES.manager),
      firstName: 'Ana',
      lastName: 'García',
      role: 'MANAGER',
    },
  });

  // Un manager puede gestionar VARIOS equipos: aquí gestiona los dos.
  await prisma.teamManager.createMany({
    data: [
      { teamId: producto.id, userId: manager.id },
      { teamId: operaciones.id, userId: manager.id },
    ],
  });

  const empleados = await Promise.all(
    [
      { username: 'luis.martin', firstName: 'Luis', lastName: 'Martín', teamId: producto.id },
      { username: 'marta.lopez', firstName: 'Marta', lastName: 'López', teamId: producto.id, weeklyHoursTarget: 30 },
      { username: 'carlos.ruiz', firstName: 'Carlos', lastName: 'Ruiz', teamId: operaciones.id },
      { username: 'sara.diaz', firstName: 'Sara', lastName: 'Díaz', teamId: operaciones.id },
    ].map((datos) =>
      prisma.user.create({
        data: {
          companyId: empresa.id,
          passwordHash: hash(CLAVES.empleado),
          email: `${datos.username}@estudiodemo.test`,
          role: 'EMPLOYEE',
          ...datos,
        },
      }),
    ),
  );

  console.log('[seed] generando fichajes de las últimas 3 semanas...');
  const plantilla = [manager, ...empleados];
  const hoy = DateTime.now().setZone(TZ).startOf('day');
  const fichajes = [];

  // Días laborables concretos donde sembramos las anomalías de ejemplo.
  const diaOlvidoSalida = diaLaborableAtras(hoy, 3).toISODate(); // Carlos se va sin fichar salida
  const diaSinFichar = diaLaborableAtras(hoy, 6).toISODate(); // Sara no ficha en todo el día

  for (let diasAtras = 20; diasAtras >= 0; diasAtras -= 1) {
    const dia = hoy.minus({ days: diasAtras });
    if (dia.weekday > 5) continue; // sin fichajes en fin de semana
    const isoDate = dia.toISODate();
    const esHoy = diasAtras === 0;

    plantilla.forEach((persona, indice) => {
      // Pequeña variación por persona y día para que los datos no sean idénticos.
      const desfase = (indice * 7 + diasAtras * 3) % 40; // minutos
      const entrada = 8 + (indice % 2);
      const jornadaCorta = persona.username === 'marta.lopez'; // trabaja 30 h/semana

      // Un olvido de salida deliberado, para poder probar las incidencias.
      const olvidoSalida = persona.username === 'carlos.ruiz' && isoDate === diaOlvidoSalida;
      // Un día sin fichar (ausencia), para que el panel lo muestre en blanco.
      if (persona.username === 'sara.diaz' && isoDate === diaSinFichar) return;

      const base = {
        companyId: empresa.id,
        userId: persona.id,
        createdByUserId: persona.id,
        source: 'WEB',
        ipAddress: '84.120.15.42',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
      };

      fichajes.push({ ...base, type: 'CLOCK_IN', occurredAt: at(isoDate, entrada, desfase) });

      if (esHoy) return; // hoy queda la jornada abierta a propósito

      fichajes.push({ ...base, type: 'BREAK_START', occurredAt: at(isoDate, 13, desfase) });
      fichajes.push({ ...base, type: 'BREAK_END', occurredAt: at(isoDate, 14, desfase) });

      if (olvidoSalida) return; // se marcha sin fichar la salida

      const salida = entrada + (jornadaCorta ? 7 : 9); // incluye la hora de pausa
      fichajes.push({ ...base, type: 'CLOCK_OUT', occurredAt: at(isoDate, salida, desfase) });
    });
  }

  await prisma.timeEntry.createMany({ data: fichajes });

  console.log('[seed] creando una incidencia pendiente de ejemplo...');
  const carlos = empleados.find((e) => e.username === 'carlos.ruiz');
  await prisma.incident.create({
    data: {
      companyId: empresa.id,
      subjectUserId: carlos.id,
      createdByUserId: carlos.id,
      type: 'MISSED_ENTRY',
      reason: 'Olvidé fichar la salida, me fui corriendo a una reunión externa.',
      proposedType: 'CLOCK_OUT',
      proposedAt: at(diaOlvidoSalida, 18, 15),
    },
  });

  console.log(`
[seed] Listo.

  Empresa: ${empresa.name} (${empresa.slug})   ·   Zona horaria: ${TZ}
  Fichajes creados: ${fichajes.length}

  Usuarios de prueba
  ────────────────────────────────────────────────────────────────
  admin         / ${CLAVES.admin}      → admin de empresa
  ana.garcia    / ${CLAVES.manager}    → manager (Producto + Operaciones)
  luis.martin   / ${CLAVES.empleado}   → empleado (Producto)
  marta.lopez   / ${CLAVES.empleado}   → empleado (Producto, 30 h/semana)
  carlos.ruiz   / ${CLAVES.empleado}   → empleado (Operaciones, con incidencia pendiente)
  sara.diaz     / ${CLAVES.empleado}   → empleado (Operaciones)

  Todos tienen una jornada abierta hoy (fichada la entrada, sin salida).

  Anomalías sembradas a propósito, para poder probarlas
  ────────────────────────────────────────────────────────────────
  ${diaOlvidoSalida}  Carlos Ruiz se fue sin fichar la salida (tiene incidencia pendiente)
  ${diaSinFichar}  Sara Díaz no fichó en todo el día
`);
};

main()
  .catch((error) => {
    console.error('[seed] error:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

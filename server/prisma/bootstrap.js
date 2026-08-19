/**
 * Creación de la empresa real y su primer administrador.
 *
 * A diferencia del seed, NO borra nada y es seguro ejecutarlo muchas veces: si
 * la empresa o el usuario ya existen, los deja como están.
 *
 * Se ejecuta solo en cada despliegue (paso `--auto` de `start:production`), de
 * modo que quien despliega no necesita abrir ninguna terminal: basta con
 * rellenar las variables BOOTSTRAP_* la primera vez y borrarlas después.
 *
 * Modos:
 *   node prisma/bootstrap.js          → manual: exige las variables y falla si faltan
 *   node prisma/bootstrap.js --auto   → arranque: si no hay nada que hacer, calla y sigue
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const AUTO = process.argv.includes('--auto');

const log = (mensaje) => console.log(`[bootstrap] ${mensaje}`);

const main = async () => {
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim();

  if (!password) {
    if (AUTO) {
      // Lo normal una vez la empresa está en marcha: la variable ya se borró.
      return;
    }
    console.error('[bootstrap] Falta la variable de entorno BOOTSTRAP_ADMIN_PASSWORD.');
    process.exit(1);
  }

  if (password.length < 10) {
    console.error('[bootstrap] BOOTSTRAP_ADMIN_PASSWORD debe tener al menos 10 caracteres.');
    if (!AUTO) process.exit(1);
    return;
  }

  const companyName = process.env.BOOTSTRAP_COMPANY_NAME?.trim() || 'Mi Empresa';
  const companySlug = (process.env.BOOTSTRAP_COMPANY_SLUG?.trim() || 'mi-empresa').toLowerCase();
  const username = (process.env.BOOTSTRAP_ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
  const firstName = process.env.BOOTSTRAP_ADMIN_FIRSTNAME?.trim() || 'Admin';
  const lastName = process.env.BOOTSTRAP_ADMIN_LASTNAME?.trim() || 'Sistema';
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  const existente = await prisma.user.findUnique({ where: { username } });
  if (existente) {
    if (!AUTO) log(`El usuario "${username}" ya existe. No se modifica nada.`);
    return;
  }

  const company =
    (await prisma.company.findUnique({ where: { slug: companySlug } })) ??
    (await prisma.company.create({ data: { name: companyName, slug: companySlug } }));

  await prisma.user.create({
    data: {
      companyId: company.id,
      username,
      passwordHash: await bcrypt.hash(password, rounds),
      firstName,
      lastName,
      role: 'COMPANY_ADMIN',
      mustChangePassword: true, // se le pedirá cambiarla en el primer acceso
    },
  });

  log(`Empresa "${company.name}" y administrador "${username}" creados.`);
  log('IMPORTANTE: entra, cambia la contraseña y borra después la variable');
  log('BOOTSTRAP_ADMIN_PASSWORD del panel de Railway.');
};

main()
  .catch((error) => {
    console.error('[bootstrap] error:', error.message);
    // En el arranque automático un fallo aquí no debe impedir que el servicio
    // levante: sin servicio no hay forma de diagnosticar nada.
    if (!AUTO) process.exit(1);
  })
  .finally(() => prisma.$disconnect());

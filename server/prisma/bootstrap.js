/**
 * Arranque en producción: crea la empresa real y su primer administrador.
 *
 * A diferencia del seed, NO borra nada y es seguro ejecutarlo varias veces:
 * si la empresa o el usuario ya existen, no los toca.
 *
 * Se ejecuta una sola vez, desde la consola de Railway:
 *     npm run db:bootstrap --workspace server
 */
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const requerida = (nombre) => {
  const valor = process.env[nombre];
  if (!valor || !valor.trim()) {
    console.error(`[bootstrap] Falta la variable de entorno ${nombre}.`);
    process.exit(1);
  }
  return valor.trim();
};

const main = async () => {
  const companyName = process.env.BOOTSTRAP_COMPANY_NAME?.trim() || 'Mi Empresa';
  const companySlug = (process.env.BOOTSTRAP_COMPANY_SLUG?.trim() || 'mi-empresa').toLowerCase();
  const username = (process.env.BOOTSTRAP_ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
  const password = requerida('BOOTSTRAP_ADMIN_PASSWORD');
  const firstName = process.env.BOOTSTRAP_ADMIN_FIRSTNAME?.trim() || 'Admin';
  const lastName = process.env.BOOTSTRAP_ADMIN_LASTNAME?.trim() || 'Sistema';
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

  if (password.length < 10) {
    console.error('[bootstrap] BOOTSTRAP_ADMIN_PASSWORD debe tener al menos 10 caracteres.');
    process.exit(1);
  }

  const company =
    (await prisma.company.findUnique({ where: { slug: companySlug } })) ??
    (await prisma.company.create({ data: { name: companyName, slug: companySlug } }));
  console.log(`[bootstrap] Empresa lista: ${company.name} (${company.slug})`);

  const existente = await prisma.user.findUnique({ where: { username } });
  if (existente) {
    console.log(`[bootstrap] El usuario "${username}" ya existe. No se modifica nada.`);
    return;
  }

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

  console.log(`[bootstrap] Administrador "${username}" creado.`);
  console.log('[bootstrap] IMPORTANTE: entra ahora y cambia la contraseña. Después borra la');
  console.log('            variable BOOTSTRAP_ADMIN_PASSWORD del panel de Railway.');
};

main()
  .catch((error) => {
    console.error('[bootstrap] error:', error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

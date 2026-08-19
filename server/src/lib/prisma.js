/**
 * Cliente Prisma único para todo el proceso.
 *
 * En desarrollo `node --watch` reinicia el módulo en cada guardado; guardamos la
 * instancia en globalThis para no abrir un pool de conexiones nuevo cada vez.
 */
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__fichajePrisma ??
  new PrismaClient({
    // Nunca registramos las consultas en producción: pueden contener datos personales.
    log: env.isProduction ? ['warn', 'error'] : ['warn', 'error'],
  });

if (!env.isProduction) {
  globalForPrisma.__fichajePrisma = prisma;
}

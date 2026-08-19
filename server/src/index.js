/**
 * Punto de entrada del servidor.
 */
import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`[fichaje] servidor escuchando en el puerto ${env.PORT} (${env.NODE_ENV})`);
});

/** Cierre ordenado: Railway envía SIGTERM en cada despliegue. */
const shutdown = async (signal) => {
  console.log(`[fichaje] ${signal} recibido, cerrando...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  // Si alguna conexión se queda colgada, no bloqueamos el despliegue eternamente.
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

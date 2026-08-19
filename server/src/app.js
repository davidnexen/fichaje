/**
 * Aplicación Express.
 *
 * El servidor sirve tanto la API (/api/*) como la PWA ya compilada (web/dist).
 * Un único servicio significa: sin CORS, sin dos dominios que mantener y un
 * solo despliegue en Railway.
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { router as authRouter } from './routes/auth.routes.js';
import { router as meRouter } from './routes/me.routes.js';
import { router as incidentsRouter } from './routes/incidents.routes.js';
import { router as teamRouter } from './routes/team.routes.js';
import { router as adminRouter } from './routes/admin.routes.js';
import { router as auditRouter } from './routes/audit.routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(__dirname, '../../web/dist');

export const createApp = () => {
  const app = express();

  // Detrás del proxy de Railway; sin esto la IP registrada en el fichaje sería
  // la del balanceador y no la del empleado.
  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(
    helmet({
      // La PWA carga sus propios recursos; sin esto el service worker no arranca.
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: env.isProduction
        ? {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
              connectSrc: ["'self'"],
              fontSrc: ["'self'", 'data:'],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
            },
          }
        : false,
    }),
  );

  // Solo hace falta si algún día el frontend vive en otro dominio.
  if (env.corsOrigins.length > 0) {
    app.use(cors({ origin: env.corsOrigins, credentials: true }));
  }

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Registro de peticiones SIN cuerpo: nunca queremos una contraseña en un log.
  if (!env.isTest) {
    app.use(morgan(env.isProduction ? 'combined' : 'dev'));
  }

  app.get('/api/health', async (req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'ok', time: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', database: 'error' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/me', meRouter);
  app.use('/api/incidents', incidentsRouter);
  app.use('/api/team', teamRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/audit', auditRouter);

  // Cualquier /api/* no reconocida responde JSON, nunca el index.html de la PWA.
  app.use('/api', notFoundHandler);

  // La PWA compilada (existe a partir de la fase 2).
  if (fs.existsSync(WEB_DIST)) {
    app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
    app.get('*', (req, res) => res.sendFile(path.join(WEB_DIST, 'index.html')));
  } else {
    app.get('/', (req, res) =>
      res.json({
        name: 'fichaje',
        message: 'API en marcha. El frontend se añade en la fase 2.',
        health: '/api/health',
      }),
    );
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

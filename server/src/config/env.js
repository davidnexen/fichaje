/**
 * Lectura y validación de las variables de entorno.
 *
 * Todo secreto (conexión a BD, clave JWT) llega EXCLUSIVAMENTE por variable de
 * entorno. Si falta algo crítico el proceso no arranca: es preferible un fallo
 * ruidoso al arrancar que un servidor en marcha con una clave de firma insegura.
 */
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  CORS_ORIGINS: z.string().default(''),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  const detalle = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  console.error(`\n[config] Variables de entorno inválidas:\n${detalle}\n`);
  console.error('Revisa el fichero .env (usa .env.example como plantilla).\n');
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  corsOrigins: raw.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

// Un secreto de ejemplo en producción es un fallo de seguridad, no un descuido.
if (env.isProduction && /cambia-esto/i.test(env.JWT_SECRET)) {
  console.error('\n[config] JWT_SECRET sigue siendo el valor de ejemplo. Genera uno real antes de desplegar.\n');
  process.exit(1);
}

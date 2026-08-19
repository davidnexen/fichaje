/**
 * Validación de entrada con Zod.
 *
 * Nada llega a la capa de negocio sin pasar por aquí: lo que no está en el
 * esquema se descarta, así un cliente no puede colar campos como `occurredAt`
 * o `role` en una petición que no debería permitirlos.
 */
import { badRequest } from '../lib/errors.js';

const formatIssues = (error) =>
  error.issues.map((issue) => ({
    field: issue.path.join('.') || '(raíz)',
    message: issue.message,
  }));

const run = (schema, source) => (req, res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    return next(
      badRequest('DATOS_INVALIDOS', 'Revisa los datos enviados.', formatIssues(result.error)),
    );
  }
  // Reemplazamos por el valor ya saneado y sin campos desconocidos.
  req[source === 'query' ? 'validatedQuery' : source] = result.data;
  next();
};

export const validateBody = (schema) => run(schema, 'body');
export const validateQuery = (schema) => run(schema, 'query');
export const validateParams = (schema) => run(schema, 'params');

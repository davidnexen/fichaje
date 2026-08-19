/**
 * Utilidades HTTP compartidas.
 */

/**
 * Envuelve un handler async para que sus rechazos lleguen al middleware de
 * errores de Express (Express 4 no captura promesas rechazadas por sí solo).
 */
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

/**
 * IP real del cliente. Detrás de un proxy (Railway) Express ya resuelve
 * `req.ip` correctamente gracias a `trust proxy`; normalizamos el formato
 * IPv4-mapeado (::ffff:1.2.3.4) para que el registro sea legible.
 */
export const clientIp = (req) => {
  const ip = req.ip ?? req.socket?.remoteAddress ?? null;
  if (!ip) return null;
  return ip.startsWith('::ffff:') ? ip.slice(7) : ip;
};

/** User-Agent recortado: es informativo, no queremos filas de 8 KB. */
export const clientUserAgent = (req) => {
  const ua = req.get('user-agent');
  return ua ? ua.slice(0, 255) : null;
};

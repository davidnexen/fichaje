/**
 * Cliente de la API.
 *
 * La sesión viaja en una cookie HttpOnly que el navegador envía sola, así que
 * aquí no se guarda ningún token: el JavaScript de la página nunca llega a
 * verlo. Solo hace falta `credentials: 'include'`.
 */

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const peticion = async (metodo, ruta, cuerpo) => {
  let respuesta;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      credentials: 'include',
      headers: cuerpo ? { 'Content-Type': 'application/json' } : {},
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    });
  } catch {
    throw new ApiError(0, 'SIN_CONEXION', 'No hay conexión con el servidor. Revisa tu red.');
  }

  if (respuesta.status === 204) return null;

  const texto = await respuesta.text();
  let datos = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    throw new ApiError(respuesta.status, 'RESPUESTA_INVALIDA', 'El servidor devolvió una respuesta inesperada.');
  }

  if (!respuesta.ok) {
    const error = datos?.error ?? {};
    throw new ApiError(
      respuesta.status,
      error.code ?? 'ERROR',
      error.message ?? 'Se ha producido un error.',
      error.details,
    );
  }

  return datos;
};

export const api = {
  get: (ruta) => peticion('GET', ruta),
  post: (ruta, cuerpo) => peticion('POST', ruta, cuerpo ?? {}),
  put: (ruta, cuerpo) => peticion('PUT', ruta, cuerpo ?? {}),
  patch: (ruta, cuerpo) => peticion('PATCH', ruta, cuerpo),
};

/** Construye la cadena de consulta de un rango de fechas. */
export const consultaRango = ({ period, date, from, to }) => {
  const params = new URLSearchParams();
  if (period) params.set('period', period);
  if (date) params.set('date', date);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  const cadena = params.toString();
  return cadena ? `?${cadena}` : '';
};

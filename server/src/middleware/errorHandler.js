/**
 * Manejo centralizado de errores.
 *
 * Hacia fuera solo salen mensajes pensados para el usuario. Los detalles
 * técnicos (traza, error de Prisma) se quedan en el log del servidor.
 */
import { AppError } from '../lib/errors.js';
import { env } from '../config/env.js';

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'RUTA_NO_ENCONTRADA', message: `No existe la ruta ${req.method} ${req.path}` },
  });
};

// eslint-disable-next-line no-unused-vars -- Express identifica el handler de errores por sus 4 parámetros
export const errorHandler = (err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  // Violación de restricción única de Prisma. Se traduce a un mensaje que
  // pueda leer quien está rellenando el formulario, no a nombres de columnas.
  if (err?.code === 'P2002') {
    const campos = Array.isArray(err.meta?.target) ? err.meta.target : [];
    const MENSAJES = {
      username: 'Ya existe una persona con ese nombre de usuario. Elige otro.',
      email: 'Ese email ya está asignado a otra persona.',
      name: 'Ya existe un equipo con ese nombre.',
      slug: 'Ya existe una empresa con ese identificador.',
    };
    const mensaje = campos.map((campo) => MENSAJES[campo]).find(Boolean);
    return res.status(409).json({
      error: {
        code: 'YA_EXISTE',
        message: mensaje ?? 'Ya existe un registro con esos datos.',
      },
    });
  }
  if (err?.code === 'P2025') {
    return res.status(404).json({
      error: { code: 'NO_ENCONTRADO', message: 'El registro solicitado no existe.' },
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'JSON_INVALIDO', message: 'El cuerpo de la petición no es JSON válido.' },
    });
  }

  console.error('[error]', req.method, req.originalUrl, err);

  res.status(500).json({
    error: {
      code: 'ERROR_INTERNO',
      message: 'Se ha producido un error inesperado. Inténtalo de nuevo.',
      ...(env.isProduction ? {} : { debug: err.message }),
    },
  });
};

/**
 * Emisión y verificación de los JWT de sesión.
 *
 * El token viaja en una cookie httpOnly: así el JavaScript de la página no
 * puede leerlo, que es la principal defensa frente a robo de sesión por XSS.
 * También se acepta la cabecera `Authorization: Bearer <token>` para poder
 * probar la API con curl y para un futuro cliente móvil nativo.
 */
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export const COOKIE_NAME = 'fichaje_token';

export const signToken = (user) =>
  jwt.sign(
    {
      sub: user.id,
      cid: user.companyId,
      role: user.role,
      tv: user.tokenVersion, // si sube en BD, este token deja de valer
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN },
  );

export const verifyToken = (token) => jwt.verify(token, env.JWT_SECRET);

export const cookieOptions = () => ({
  httpOnly: true,
  secure: env.isProduction, // solo por HTTPS en producción
  sameSite: 'lax', // corta los CSRF entre dominios sin romper la navegación
  path: '/',
  maxAge: 1000 * 60 * 60 * 24 * 30,
});

export const setAuthCookie = (res, token) => res.cookie(COOKIE_NAME, token, cookieOptions());

export const clearAuthCookie = (res) =>
  res.clearCookie(COOKIE_NAME, { ...cookieOptions(), maxAge: undefined });

/** Extrae el token de la cookie o, en su defecto, de la cabecera Authorization. */
export const extractToken = (req) => {
  const fromCookie = req.cookies?.[COOKIE_NAME];
  if (fromCookie) return fromCookie;

  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();

  return null;
};

/**
 * Generación de contraseñas temporales para altas y restablecimientos.
 *
 * La contraseña se genera en el servidor, se muestra UNA sola vez a quien da el
 * alta y solo se guarda su hash. El usuario está obligado a cambiarla en su
 * primer acceso (`mustChangePassword`).
 */
import { randomInt } from 'node:crypto';

/**
 * Alfabeto sin caracteres que se confunden al dictar o teclear en un móvil:
 * nada de l/I/1 ni de O/0.
 */
const ALFABETO = 'abcdefghijkmnpqrstuvwxyzACDEFGHJKLMNPQRSTUVWXYZ23456789';
const LONGITUD = 14;

export const generarPasswordTemporal = () => {
  let salida = '';
  for (let i = 0; i < LONGITUD; i += 1) {
    // randomInt usa el generador criptográfico del sistema, no Math.random.
    salida += ALFABETO[randomInt(ALFABETO.length)];
  }
  // Se agrupa en bloques de cuatro para poder dictarla sin equivocarse.
  return salida.match(/.{1,4}/g).join('-');
};

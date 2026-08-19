/**
 * Sesión del usuario.
 *
 * "Recordar usuario" guarda ÚNICAMENTE el nombre de usuario en el navegador,
 * nunca la contraseña. La sesión en sí vive en una cookie HttpOnly que este
 * código no puede leer ni escribir.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api/client.js';

const CLAVE_USUARIO_RECORDADO = 'fichaje.usuarioRecordado';

const AuthContext = createContext(null);

export const leerUsuarioRecordado = () => {
  try {
    return localStorage.getItem(CLAVE_USUARIO_RECORDADO) ?? '';
  } catch {
    return ''; // navegación privada o almacenamiento bloqueado
  }
};

const guardarUsuarioRecordado = (username) => {
  try {
    if (username) localStorage.setItem(CLAVE_USUARIO_RECORDADO, username);
    else localStorage.removeItem(CLAVE_USUARIO_RECORDADO);
  } catch {
    // Sin almacenamiento disponible: no es un error, simplemente no se recuerda.
  }
};

export const AuthProvider = ({ children }) => {
  const [sesion, setSesion] = useState(null);
  const [cargando, setCargando] = useState(true);

  /** Al abrir la app se pregunta al servidor si la cookie sigue siendo válida. */
  const refrescar = useCallback(async () => {
    try {
      const datos = await api.get('/auth/me');
      setSesion(datos);
      return datos;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setSesion(null);
      else throw error;
      return null;
    }
  }, []);

  useEffect(() => {
    refrescar()
      .catch(() => setSesion(null))
      .finally(() => setCargando(false));
  }, [refrescar]);

  const entrar = useCallback(async (username, password, recordar) => {
    const datos = await api.post('/auth/login', { username, password });
    guardarUsuarioRecordado(recordar ? username : null);
    setSesion(datos);
    return datos;
  }, []);

  const salir = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setSesion(null); // aunque falle la llamada, en el móvil la sesión se cierra
    }
  }, []);

  const actualizarUsuario = useCallback((usuario) => {
    setSesion((actual) => (actual ? { ...actual, user: usuario } : actual));
  }, []);

  const valor = useMemo(
    () => ({
      sesion,
      usuario: sesion?.user ?? null,
      empresa: sesion?.company ?? null,
      timezone: sesion?.company?.timezone ?? 'Europe/Madrid',
      esResponsable: ['MANAGER', 'COMPANY_ADMIN', 'SUPER_ADMIN'].includes(sesion?.user?.role),
      esAdmin: ['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(sesion?.user?.role),
      cargando,
      entrar,
      salir,
      refrescar,
      actualizarUsuario,
    }),
    [sesion, cargando, entrar, salir, refrescar, actualizarUsuario],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return contexto;
};

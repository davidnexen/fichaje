/**
 * Perfil propio: datos personales, cambio de contraseña y cierre de sesión.
 */
import { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Tarjeta } from '../components/Basicos.jsx';
import { IconoSalirSesion } from '../components/Iconos.jsx';
import { duracion } from '../lib/formato.js';

const NOMBRES_ROL = {
  EMPLOYEE: 'Empleado',
  MANAGER: 'Manager',
  COMPANY_ADMIN: 'Administrador de empresa',
  SUPER_ADMIN: 'Administrador de plataforma',
};

const Datos = () => {
  const { usuario, actualizarUsuario } = useAuth();
  const [firstName, setFirstName] = useState(usuario.firstName);
  const [lastName, setLastName] = useState(usuario.lastName);
  const [email, setEmail] = useState(usuario.email ?? '');
  const [estado, setEstado] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const sinCambios =
    firstName === usuario.firstName &&
    lastName === usuario.lastName &&
    email === (usuario.email ?? '');

  const guardar = async (evento) => {
    evento.preventDefault();
    setGuardando(true);
    setEstado(null);
    try {
      const datos = await api.patch('/me', {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim() || null,
      });
      actualizarUsuario(datos.user);
      setEstado({ tipo: 'exito', texto: 'Datos actualizados.' });
    } catch (fallo) {
      setEstado({ tipo: 'error', texto: fallo.message });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Tarjeta titulo="Mis datos">
      <form onSubmit={guardar}>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="firstName">
            Nombre
          </label>
          <input
            id="firstName"
            value={firstName}
            required
            maxLength={80}
            onChange={(evento) => setFirstName(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="lastName">
            Apellidos
          </label>
          <input
            id="lastName"
            value={lastName}
            required
            maxLength={120}
            onChange={(evento) => setLastName(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            type="email"
            autoCapitalize="none"
            value={email}
            maxLength={160}
            onChange={(evento) => setEmail(evento.target.value)}
          />
          <span className="campo__ayuda">Opcional. Se usará para los avisos del sistema.</span>
        </div>

        {estado ? (
          <div style={{ marginBottom: 14 }}>
            <Aviso tipo={estado.tipo}>{estado.texto}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={guardando || sinCambios || !firstName.trim() || !lastName.trim()}
        >
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </form>
    </Tarjeta>
  );
};

export const CambioContrasena = ({ obligatorio = false, onHecho }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repetida, setRepetida] = useState('');
  const [estado, setEstado] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const coinciden = newPassword === repetida;
  const valida = newPassword.length >= 10;

  const guardar = async (evento) => {
    evento.preventDefault();
    setEstado(null);
    if (!coinciden) {
      setEstado({ tipo: 'error', texto: 'Las dos contraseñas nuevas no coinciden.' });
      return;
    }
    setGuardando(true);
    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setRepetida('');
      setEstado({
        tipo: 'exito',
        texto: 'Contraseña actualizada. Las sesiones abiertas en otros dispositivos se han cerrado.',
      });
      onHecho?.();
    } catch (fallo) {
      setEstado({ tipo: 'error', texto: fallo.message });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Tarjeta titulo="Cambiar contraseña">
      {obligatorio ? (
        <div style={{ marginBottom: 16 }}>
          <Aviso tipo="atencion">
            Tu contraseña es temporal. Elige una nueva para continuar.
          </Aviso>
        </div>
      ) : null}

      <form onSubmit={guardar}>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="currentPassword">
            Contraseña actual
          </label>
          <input
            id="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(evento) => setCurrentPassword(evento.target.value)}
          />
        </div>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="newPassword">
            Contraseña nueva
          </label>
          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            required
            value={newPassword}
            onChange={(evento) => setNewPassword(evento.target.value)}
          />
          <span className="campo__ayuda">Mínimo 10 caracteres.</span>
        </div>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="repetida">
            Repite la contraseña nueva
          </label>
          <input
            id="repetida"
            type="password"
            autoComplete="new-password"
            required
            value={repetida}
            onChange={(evento) => setRepetida(evento.target.value)}
          />
          {repetida && !coinciden ? (
            <span className="campo__ayuda" style={{ color: 'var(--rojo)' }}>
              Las contraseñas no coinciden.
            </span>
          ) : null}
        </div>

        {estado ? (
          <div style={{ marginBottom: 14 }}>
            <Aviso tipo={estado.tipo}>{estado.texto}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={guardando || !currentPassword || !valida || !coinciden}
        >
          {guardando ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </Tarjeta>
  );
};

export const ProfilePage = () => {
  const { usuario, empresa, salir } = useAuth();

  return (
    <>
      <Tarjeta>
        <div className="pila">
          <div className="entre">
            <span className="tenue">Usuario</span>
            <strong>{usuario.username}</strong>
          </div>
          <div className="entre">
            <span className="tenue">Rol</span>
            <strong>{NOMBRES_ROL[usuario.role]}</strong>
          </div>
          <div className="entre">
            <span className="tenue">Equipo</span>
            <strong>{usuario.team?.name ?? 'Sin equipo'}</strong>
          </div>
          <div className="entre">
            <span className="tenue">Empresa</span>
            <strong>{empresa.name}</strong>
          </div>
          <div className="entre">
            <span className="tenue">Jornada semanal</span>
            <strong>
              {duracion(usuario.weeklyHoursTarget ?? empresa.defaultWeeklyHours)}
            </strong>
          </div>
          <div className="entre">
            <span className="tenue">Zona horaria</span>
            <strong>{empresa.timezone}</strong>
          </div>
        </div>
      </Tarjeta>

      <Datos />
      <CambioContrasena />

      <button type="button" className="boton boton--secundario boton--bloque" onClick={salir}>
        <IconoSalirSesion width="18" height="18" />
        Cerrar sesión
      </button>
    </>
  );
};

/**
 * Alta y edición de una persona.
 *
 * En el alta, el servidor genera una contraseña temporal y la devuelve UNA sola
 * vez: es el único momento en que existe fuera de su hash, así que la pantalla
 * la muestra de forma destacada y advierte de que no se podrá recuperar.
 */
import { useState } from 'react';
import { api } from '../api/client.js';
import { Aviso, Panel } from './Basicos.jsx';

const ROLES = [
  { valor: 'EMPLOYEE', etiqueta: 'Empleado', ayuda: 'Solo ve sus propios datos.' },
  { valor: 'MANAGER', etiqueta: 'Manager', ayuda: 'Ve los equipos que tenga asignados.' },
  {
    valor: 'COMPANY_ADMIN',
    etiqueta: 'Administrador',
    ayuda: 'Ve toda la empresa y gestiona personas y equipos.',
  },
];

export const FormularioUsuario = ({ usuario, equipos, empresa, onCerrar, onGuardado }) => {
  const esAlta = !usuario;

  const [username, setUsername] = useState(usuario?.username ?? '');
  const [firstName, setFirstName] = useState(usuario?.firstName ?? '');
  const [lastName, setLastName] = useState(usuario?.lastName ?? '');
  const [email, setEmail] = useState(usuario?.email ?? '');
  const [role, setRole] = useState(usuario?.role ?? 'EMPLOYEE');
  const [teamId, setTeamId] = useState(usuario?.teamId ?? '');
  const [jornada, setJornada] = useState(
    usuario?.weeklyHoursTarget != null ? String(usuario.weeklyHoursTarget) : '',
  );

  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [credenciales, setCredenciales] = useState(null);

  const equiposActivos = equipos.filter((equipo) => equipo.isActive);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    const cuerpo = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim() || null,
      role,
      teamId: teamId || null,
      weeklyHoursTarget: jornada === '' ? null : Number(jornada),
    };

    try {
      if (esAlta) {
        const datos = await api.post('/admin/users', { ...cuerpo, username: username.trim() });
        setCredenciales(datos);
      } else {
        await api.patch(`/admin/users/${usuario.id}`, cuerpo);
        onGuardado();
      }
    } catch (fallo) {
      setError(fallo.details?.[0]?.message ?? fallo.message);
    } finally {
      setGuardando(false);
    }
  };

  // Alta completada: solo queda entregar la contraseña temporal.
  if (credenciales) {
    return (
      <Panel titulo="Persona creada" onCerrar={onGuardado} etiquetaCerrar="Cerrar">
        <p style={{ marginBottom: 16 }}>
          <strong>{credenciales.user.fullName}</strong> ya puede acceder con el usuario{' '}
          <strong>{credenciales.user.username}</strong>.
        </p>

        <div className="campo">
          <span className="campo__etiqueta">Contraseña temporal</span>
          <div
            style={{
              padding: '16px',
              background: 'var(--superficie-2)',
              border: '1px solid var(--borde)',
              borderRadius: 'var(--radio-s)',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '1.25rem',
              fontWeight: 650,
              textAlign: 'center',
              letterSpacing: '0.02em',
              userSelect: 'all',
            }}
          >
            {credenciales.temporaryPassword}
          </div>
        </div>

        <Aviso tipo="atencion">
          Cópiala ahora y entrégasela en persona o por un canal privado. No se puede volver a ver:
          si se pierde, habrá que generar una nueva. Se le pedirá cambiarla en su primer acceso.
        </Aviso>

        <button
          type="button"
          className="boton boton--primario boton--bloque"
          style={{ marginTop: 16 }}
          onClick={onGuardado}
        >
          Hecho
        </button>
      </Panel>
    );
  }

  return (
    <Panel titulo={esAlta ? 'Dar de alta a una persona' : `Editar a ${usuario.fullName}`} onCerrar={onCerrar}>
      <form onSubmit={enviar}>
        {esAlta ? (
          <div className="campo">
            <label className="campo__etiqueta" htmlFor="username">
              Usuario
            </label>
            <input
              id="username"
              required
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck="false"
              placeholder="nombre.apellido"
              value={username}
              onChange={(evento) => setUsername(evento.target.value)}
            />
            <span className="campo__ayuda">
              Con lo que iniciará sesión. Letras sin acentos, números y puntos. No se puede cambiar
              después.
            </span>
          </div>
        ) : null}

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="firstName">
            Nombre
          </label>
          <input
            id="firstName"
            required
            maxLength={80}
            value={firstName}
            onChange={(evento) => setFirstName(evento.target.value)}
          />
        </div>

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="lastName">
            Apellidos
          </label>
          <input
            id="lastName"
            required
            maxLength={120}
            value={lastName}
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
            maxLength={160}
            value={email}
            onChange={(evento) => setEmail(evento.target.value)}
          />
          <span className="campo__ayuda">Opcional.</span>
        </div>

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="role">
            Rol
          </label>
          <select id="role" value={role} onChange={(evento) => setRole(evento.target.value)}>
            {ROLES.map((opcion) => (
              <option key={opcion.valor} value={opcion.valor}>
                {opcion.etiqueta}
              </option>
            ))}
          </select>
          <span className="campo__ayuda">
            {ROLES.find((opcion) => opcion.valor === role)?.ayuda}
          </span>
        </div>

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="teamId">
            Equipo
          </label>
          <select id="teamId" value={teamId} onChange={(evento) => setTeamId(evento.target.value)}>
            <option value="">Sin equipo</option>
            {equiposActivos.map((equipo) => (
              <option key={equipo.id} value={equipo.id}>
                {equipo.name}
              </option>
            ))}
          </select>
          {role === 'EMPLOYEE' ? (
            <span className="campo__ayuda">Un empleado debe pertenecer a un equipo.</span>
          ) : (
            <span className="campo__ayuda">
              Los equipos que gestiona se asignan desde la pestaña Equipos.
            </span>
          )}
        </div>

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="jornada">
            Jornada semanal
          </label>
          <input
            id="jornada"
            type="number"
            min="1"
            max="60"
            step="0.5"
            placeholder={`${empresa.defaultWeeklyHours} (la de la empresa)`}
            value={jornada}
            onChange={(evento) => setJornada(evento.target.value)}
          />
          <span className="campo__ayuda">
            En horas. Déjalo vacío para usar la jornada por defecto de la empresa.
          </span>
        </div>

        {error ? (
          <div style={{ marginBottom: 14 }}>
            <Aviso tipo="error">{error}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={guardando || !firstName.trim() || !lastName.trim() || (esAlta && !username.trim())}
        >
          {guardando ? 'Guardando…' : esAlta ? 'Crear y generar contraseña' : 'Guardar cambios'}
        </button>
      </form>
    </Panel>
  );
};

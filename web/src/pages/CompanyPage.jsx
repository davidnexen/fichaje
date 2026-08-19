/**
 * Panel de empresa: la vista del responsable último.
 *
 * Cuatro apartados: cómo va cada equipo, quién trabaja aquí, cómo están
 * organizados los equipos y qué ha pasado en el sistema.
 */
import { useCallback, useEffect, useState } from 'react';
import { api, consultaRango } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Cifra, Tarjeta, Vacio } from '../components/Basicos.jsx';
import { SelectorPeriodo } from '../components/SelectorPeriodo.jsx';
import { Exportaciones } from '../components/Exportaciones.jsx';
import { FormularioUsuario } from '../components/FormularioUsuario.jsx';
import { GestionEquipo } from '../components/GestionEquipo.jsx';
import { IconoMas } from '../components/Iconos.jsx';
import { balanceCompacto, duracion, duracionCompacta, fechaHora, hoyEn } from '../lib/formato.js';

const APARTADOS = [
  { clave: 'resumen', etiqueta: 'Resumen' },
  { clave: 'personas', etiqueta: 'Personas' },
  { clave: 'equipos', etiqueta: 'Equipos' },
  { clave: 'auditoria', etiqueta: 'Auditoría' },
];

const NOMBRES_ROL = {
  EMPLOYEE: 'Empleado',
  MANAGER: 'Manager',
  COMPANY_ADMIN: 'Administrador',
  SUPER_ADMIN: 'Administrador de plataforma',
};

/** Traducción de las acciones auditadas a algo legible. */
const ACCIONES = {
  'auth.login': 'Inicio de sesión',
  'auth.login_failed': 'Intento de acceso fallido',
  'auth.change_password': 'Cambio de contraseña',
  'entry.create': 'Fichaje',
  'entry.create_from_incident': 'Fichaje creado por incidencia',
  'entry.void': 'Fichaje anulado',
  'incident.create': 'Incidencia abierta',
  'incident.approve': 'Incidencia aprobada',
  'incident.reject': 'Incidencia rechazada',
  'incident.cancel': 'Incidencia retirada',
  'user.create': 'Alta de persona',
  'user.update': 'Datos de persona modificados',
  'user.update_profile': 'Perfil actualizado',
  'user.deactivate': 'Baja de persona',
  'user.activate': 'Reactivación de persona',
  'user.reset_password': 'Contraseña restablecida',
  'team.create': 'Equipo creado',
  'team.update': 'Equipo modificado',
  'team.set_managers': 'Responsables de equipo cambiados',
  'export.summary': 'Exportación de horas',
  'export.entries': 'Exportación de fichajes',
};

// ─────────────────────────────── RESUMEN ───────────────────────────────

const Resumen = () => {
  const { timezone } = useAuth();
  const [periodo, setPeriodo] = useState('week');
  const [fecha, setFecha] = useState(() => hoyEn(timezone));
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let vigente = true;
    setDatos(null);
    api
      .get(`/admin/overview${consultaRango({ period: periodo, date: fecha })}`)
      .then((respuesta) => vigente && setDatos(respuesta))
      .catch((fallo) => vigente && setError(fallo.message));
    return () => {
      vigente = false;
    };
  }, [periodo, fecha]);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!datos) return <Cargando texto="Consultando la empresa…" />;

  const { totals: totales } = datos;

  return (
    <>
      <Tarjeta titulo="Ahora mismo">
        <div className="cifras">
          <Cifra valor={totales.workingNow} etiqueta="Trabajando" tono="positivo" />
          <Cifra valor={totales.onBreakNow} etiqueta="En pausa" />
          <Cifra valor={totales.people} etiqueta="Personas" />
        </div>
      </Tarjeta>

      <SelectorPeriodo
        periodo={periodo}
        fecha={fecha}
        rango={datos.range}
        timezone={timezone}
        onCambiar={(nuevoPeriodo, nuevaFecha) => {
          setPeriodo(nuevoPeriodo);
          setFecha(nuevaFecha);
        }}
      />

      <Tarjeta titulo="Toda la empresa">
        <div className="cifras">
          <Cifra valor={duracionCompacta(totales.workedHours)} etiqueta="Trabajadas" />
          <Cifra valor={duracionCompacta(totales.expectedHours)} etiqueta="Jornada teórica" />
          <Cifra
            valor={balanceCompacto(totales.balanceHours)}
            etiqueta="Balance"
            tono={totales.balanceHours >= 0 ? 'positivo' : 'negativo'}
          />
        </div>
        {totales.pendingIncidents > 0 ? (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="atencion">
              {totales.pendingIncidents} incidencia(s) pendientes de resolver en la empresa.
            </Aviso>
          </div>
        ) : null}
      </Tarjeta>

      <Tarjeta titulo="Por equipo">
        <div className="lista">
          {datos.teams.map((equipo) => (
            <div key={equipo.id} className="fila">
              <div className="fila__principal">
                <div className="fila__titulo">
                  {equipo.name}
                  {!equipo.isActive ? (
                    <span className="etiqueta etiqueta--neutra" style={{ marginLeft: 8 }}>
                      Inactivo
                    </span>
                  ) : null}
                </div>
                <div className="fila__detalle">
                  {equipo.totals.people} {equipo.totals.people === 1 ? 'persona' : 'personas'} ·{' '}
                  {equipo.totals.workingNow} fichadas ahora
                  {equipo.managers.length > 0
                    ? ` · ${equipo.managers.map((manager) => manager.fullName).join(', ')}`
                    : ' · sin responsable'}
                </div>
              </div>
              <div className="fila__valor">
                <div>{duracion(equipo.totals.workedHours)}</div>
                <div
                  className="mini"
                  style={{
                    color: equipo.totals.balanceHours >= 0 ? 'var(--verde)' : 'var(--ambar)',
                  }}
                >
                  {balanceCompacto(equipo.totals.balanceHours)}
                </div>
              </div>
            </div>
          ))}

          {datos.unassigned ? (
            <div className="fila">
              <div className="fila__principal">
                <div className="fila__titulo">Sin equipo</div>
                <div className="fila__detalle">
                  {datos.unassigned.people}{' '}
                  {datos.unassigned.people === 1 ? 'persona' : 'personas'}
                </div>
              </div>
              <div className="fila__valor">{duracion(datos.unassigned.workedHours)}</div>
            </div>
          ) : null}
        </div>
      </Tarjeta>

      <Exportaciones periodo={periodo} fecha={fecha} rango={datos.range} />
    </>
  );
};

// ─────────────────────────────── PERSONAS ───────────────────────────────

const Personas = ({ usuarios, equipos, empresa, recargar }) => {
  const { usuario: yo } = useAuth();
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState(null);
  const [creando, setCreando] = useState(false);
  const [accion, setAccion] = useState(null);
  const [error, setError] = useState(null);
  const [nuevaClave, setNuevaClave] = useState(null);

  const texto = busqueda.trim().toLowerCase();
  const filtrados = usuarios.filter(
    (usuario) =>
      !texto ||
      usuario.fullName.toLowerCase().includes(texto) ||
      usuario.username.includes(texto) ||
      (usuario.team?.name ?? '').toLowerCase().includes(texto),
  );

  const activos = filtrados.filter((usuario) => usuario.status === 'ACTIVE');
  const inactivos = filtrados.filter((usuario) => usuario.status !== 'ACTIVE');

  const ejecutar = async (usuario, ruta, mensaje) => {
    if (mensaje && !window.confirm(mensaje)) return;
    setAccion(usuario.id);
    setError(null);
    try {
      const datos = await api.post(`/admin/users/${usuario.id}/${ruta}`);
      if (datos.temporaryPassword) {
        setNuevaClave({ usuario: datos.user, clave: datos.temporaryPassword });
      }
      await recargar();
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setAccion(null);
    }
  };

  const Ficha = ({ usuario }) => (
    <div className="fila" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
      <div className="entre">
        <span className="fila__titulo">
          {usuario.fullName}
          {usuario.id === yo.id ? (
            <span className="etiqueta etiqueta--neutra" style={{ marginLeft: 8 }}>
              Tú
            </span>
          ) : null}
        </span>
        <span
          className={`etiqueta ${
            usuario.status === 'ACTIVE' ? 'etiqueta--aprobada' : 'etiqueta--neutra'
          }`}
        >
          {usuario.status === 'ACTIVE' ? NOMBRES_ROL[usuario.role] : 'De baja'}
        </span>
      </div>

      <div className="fila__detalle">
        {usuario.username} · {usuario.team?.name ?? 'Sin equipo'}
        {usuario.managedTeams?.length > 0
          ? ` · gestiona ${usuario.managedTeams.map((equipo) => equipo.name).join(', ')}`
          : ''}
        {usuario.weeklyHoursTarget != null ? ` · ${usuario.weeklyHoursTarget} h/semana` : ''}
      </div>

      {usuario.mustChangePassword ? (
        <span className="mini" style={{ color: 'var(--ambar)' }}>
          Pendiente de cambiar su contraseña temporal
        </span>
      ) : null}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {usuario.status === 'ACTIVE' ? (
          <>
            <button
              type="button"
              className="boton boton--secundario boton--pequeno"
              onClick={() => setEditando(usuario)}
            >
              Editar
            </button>
            <button
              type="button"
              className="boton boton--secundario boton--pequeno"
              disabled={accion === usuario.id}
              onClick={() =>
                ejecutar(
                  usuario,
                  'reset-password',
                  `¿Generar una contraseña nueva para ${usuario.fullName}? La actual dejará de funcionar y se cerrarán sus sesiones.`,
                )
              }
            >
              Nueva contraseña
            </button>
            {usuario.id !== yo.id ? (
              <button
                type="button"
                className="boton boton--secundario boton--pequeno"
                disabled={accion === usuario.id}
                onClick={() =>
                  ejecutar(
                    usuario,
                    'deactivate',
                    `¿Dar de baja a ${usuario.fullName}? Perderá el acceso, pero sus fichajes se conservan.`,
                  )
                }
              >
                Dar de baja
              </button>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            className="boton boton--secundario boton--pequeno"
            disabled={accion === usuario.id}
            onClick={() => ejecutar(usuario, 'activate')}
          >
            Reactivar
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}

      <button
        type="button"
        className="boton boton--primario boton--bloque"
        onClick={() => setCreando(true)}
      >
        <IconoMas width="18" height="18" />
        Dar de alta a una persona
      </button>

      <div className="campo" style={{ margin: 0 }}>
        <input
          type="text"
          placeholder="Buscar por nombre, usuario o equipo"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
        />
      </div>

      <Tarjeta titulo={`En activo (${activos.length})`}>
        {activos.length === 0 ? (
          <Vacio>Nadie coincide con la búsqueda.</Vacio>
        ) : (
          <div className="lista">
            {activos.map((usuario) => (
              <Ficha key={usuario.id} usuario={usuario} />
            ))}
          </div>
        )}
      </Tarjeta>

      {inactivos.length > 0 ? (
        <Tarjeta titulo={`De baja (${inactivos.length})`}>
          <div className="lista">
            {inactivos.map((usuario) => (
              <Ficha key={usuario.id} usuario={usuario} />
            ))}
          </div>
          <p className="mini" style={{ marginTop: 12 }}>
            Sus fichajes se conservan: la ley obliga a guardar el registro horario cuatro años.
          </p>
        </Tarjeta>
      ) : null}

      {creando ? (
        <FormularioUsuario
          equipos={equipos}
          empresa={empresa}
          onCerrar={() => setCreando(false)}
          onGuardado={() => {
            setCreando(false);
            recargar();
          }}
        />
      ) : null}

      {editando ? (
        <FormularioUsuario
          usuario={editando}
          equipos={equipos}
          empresa={empresa}
          onCerrar={() => setEditando(null)}
          onGuardado={() => {
            setEditando(null);
            recargar();
          }}
        />
      ) : null}

      {nuevaClave ? (
        <div className="panel-fondo" onClick={() => setNuevaClave(null)}>
          <div className="panel" onClick={(evento) => evento.stopPropagation()}>
            <h2 style={{ marginBottom: 16 }}>Contraseña nueva</h2>
            <p style={{ marginBottom: 16 }}>
              Para <strong>{nuevaClave.usuario.fullName}</strong>:
            </p>
            <div
              style={{
                padding: 16,
                background: 'var(--superficie-2)',
                border: '1px solid var(--borde)',
                borderRadius: 'var(--radio-s)',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '1.25rem',
                fontWeight: 650,
                textAlign: 'center',
                userSelect: 'all',
                marginBottom: 16,
              }}
            >
              {nuevaClave.clave}
            </div>
            <Aviso tipo="atencion">
              Entrégasela por un canal privado. No se puede volver a ver.
            </Aviso>
            <button
              type="button"
              className="boton boton--primario boton--bloque"
              style={{ marginTop: 16 }}
              onClick={() => setNuevaClave(null)}
            >
              Hecho
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};

// ─────────────────────────────── EQUIPOS ───────────────────────────────

const Equipos = ({ equipos, usuarios, recargar }) => {
  const [editando, setEditando] = useState(null);
  const [creando, setCreando] = useState(false);

  return (
    <>
      <button
        type="button"
        className="boton boton--primario boton--bloque"
        onClick={() => setCreando(true)}
      >
        <IconoMas width="18" height="18" />
        Nuevo equipo
      </button>

      <Tarjeta titulo={`Equipos (${equipos.length})`}>
        {equipos.length === 0 ? (
          <Vacio>Todavía no hay equipos.</Vacio>
        ) : (
          <div className="lista">
            {equipos.map((equipo) => (
              <button
                key={equipo.id}
                type="button"
                className="fila fila--pulsable"
                onClick={() => setEditando(equipo)}
              >
                <div className="fila__principal">
                  <div className="fila__titulo">{equipo.name}</div>
                  <div className="fila__detalle">
                    {equipo.memberCount}{' '}
                    {equipo.memberCount === 1 ? 'persona' : 'personas'} ·{' '}
                    {equipo.managers.length > 0
                      ? equipo.managers.map((manager) => manager.fullName).join(', ')
                      : 'sin responsable'}
                  </div>
                </div>
                <span className="mini">Editar</span>
              </button>
            ))}
          </div>
        )}
      </Tarjeta>

      {creando || editando ? (
        <GestionEquipo
          equipo={editando}
          usuarios={usuarios}
          onCerrar={() => {
            setCreando(false);
            setEditando(null);
          }}
          onGuardado={() => {
            setCreando(false);
            setEditando(null);
            recargar();
          }}
        />
      ) : null}
    </>
  );
};

// ─────────────────────────────── AUDITORÍA ───────────────────────────────

const Auditoria = () => {
  const { timezone } = useAuth();
  const [registros, setRegistros] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .get('/audit?limit=150')
      .then((datos) => setRegistros(datos.logs))
      .catch((fallo) => setError(fallo.message));
  }, []);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!registros) return <Cargando />;

  return (
    <>
      <Tarjeta titulo="Últimas acciones">
        {registros.length === 0 ? (
          <Vacio>No hay actividad registrada.</Vacio>
        ) : (
          <div className="lista">
            {registros.map((registro) => (
              <div key={registro.id} className="fila">
                <div className="fila__principal">
                  <div className="fila__titulo">
                    {ACCIONES[registro.action] ?? registro.action}
                  </div>
                  <div className="fila__detalle">
                    {registro.actor?.fullName ?? 'Sistema'}
                    {registro.ipAddress ? ` · ${registro.ipAddress}` : ''}
                  </div>
                </div>
                <span className="mini">{fechaHora(registro.createdAt, timezone)}</span>
              </div>
            ))}
          </div>
        )}
      </Tarjeta>

      <Aviso tipo="info">
        Cada acción se registra dentro de la misma operación que la produce. Es la trazabilidad que
        sostiene la fiabilidad del registro horario.
      </Aviso>
    </>
  );
};

// ─────────────────────────────── PANTALLA ───────────────────────────────

export const CompanyPage = () => {
  const { empresa } = useAuth();
  const [apartado, setApartado] = useState('resumen');
  const [usuarios, setUsuarios] = useState(null);
  const [equipos, setEquipos] = useState(null);
  const [error, setError] = useState(null);

  const recargar = useCallback(async () => {
    try {
      const [respuestaUsuarios, respuestaEquipos] = await Promise.all([
        api.get('/admin/users'),
        api.get('/admin/teams'),
      ]);
      setUsuarios(respuestaUsuarios.users);
      setEquipos(respuestaEquipos.teams);
      setError(null);
    } catch (fallo) {
      setError(fallo.message);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const necesitaDatos = apartado === 'personas' || apartado === 'equipos';

  return (
    <>
      <div className="periodos" role="tablist">
        {APARTADOS.map((opcion) => (
          <button
            key={opcion.clave}
            type="button"
            role="tab"
            aria-selected={apartado === opcion.clave}
            className={`periodos__opcion ${apartado === opcion.clave ? 'activo' : ''}`}
            onClick={() => setApartado(opcion.clave)}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      {error ? <Aviso tipo="error">{error}</Aviso> : null}

      {apartado === 'resumen' ? <Resumen /> : null}

      {necesitaDatos && (!usuarios || !equipos) ? <Cargando /> : null}

      {apartado === 'personas' && usuarios && equipos ? (
        <Personas
          usuarios={usuarios}
          equipos={equipos}
          empresa={empresa}
          recargar={recargar}
        />
      ) : null}

      {apartado === 'equipos' && usuarios && equipos ? (
        <Equipos equipos={equipos} usuarios={usuarios} recargar={recargar} />
      ) : null}

      {apartado === 'auditoria' ? <Auditoria /> : null}
    </>
  );
};

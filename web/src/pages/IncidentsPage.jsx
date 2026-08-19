/**
 * Incidencias.
 *
 * Un empleado ve solo las suyas. Un responsable ve además la bandeja de su
 * equipo, que es la vista que abre por defecto porque es donde tiene trabajo
 * pendiente.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Tarjeta, Vacio } from '../components/Basicos.jsx';
import { FormularioIncidencia } from '../components/FormularioIncidencia.jsx';
import { ResolverIncidencia } from '../components/ResolverIncidencia.jsx';
import { TarjetaIncidencia } from '../components/TarjetaIncidencia.jsx';
import { IconoMas } from '../components/Iconos.jsx';
import { hoyEn } from '../lib/formato.js';

export const IncidentsPage = ({ onCambio }) => {
  const { timezone, esResponsable, usuario } = useAuth();
  const [vista, setVista] = useState(esResponsable ? 'team' : 'mine');
  const [incidencias, setIncidencias] = useState(null);
  const [error, setError] = useState(null);
  const [creando, setCreando] = useState(false);
  const [resolviendo, setResolviendo] = useState(null);
  const [retirando, setRetirando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const datos = await api.get(`/incidents?scope=${vista}`);
      setIncidencias(datos.incidents);
      setError(null);
      // El distintivo de la navegación cuenta lo que requiere acción del usuario:
      // para un responsable, lo pendiente de su equipo; para un empleado, lo suyo.
      const pendientes = datos.incidents.filter((i) => i.status === 'PENDING');
      onCambio?.(
        vista === 'team'
          ? pendientes.filter((i) => i.subjectUserId !== usuario.id).length
          : pendientes.length,
      );
    } catch (fallo) {
      setError(fallo.message);
      setIncidencias([]);
    }
  }, [vista, onCambio, usuario.id]);

  useEffect(() => {
    setIncidencias(null);
    cargar();
  }, [cargar]);

  const retirar = async (id) => {
    setRetirando(id);
    try {
      await api.post(`/incidents/${id}/cancel`);
      await cargar();
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setRetirando(null);
    }
  };

  if (incidencias === null) return <Cargando />;

  const pendientes = incidencias.filter((i) => i.status === 'PENDING');
  const resueltas = incidencias.filter((i) => i.status !== 'PENDING');
  const enEquipo = vista === 'team';

  /** Un manager no puede resolver sus propias incidencias: eso lo hace un admin. */
  const puedeResolver = (incidencia) =>
    enEquipo &&
    (incidencia.subjectUserId !== usuario.id ||
      ['COMPANY_ADMIN', 'SUPER_ADMIN'].includes(usuario.role));

  return (
    <>
      {esResponsable ? (
        <div className="periodos" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={enEquipo}
            className={`periodos__opcion ${enEquipo ? 'activo' : ''}`}
            onClick={() => setVista('team')}
          >
            Mi equipo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!enEquipo}
            className={`periodos__opcion ${!enEquipo ? 'activo' : ''}`}
            onClick={() => setVista('mine')}
          >
            Mías
          </button>
        </div>
      ) : null}

      {error ? <Aviso tipo="error">{error}</Aviso> : null}

      {!enEquipo ? (
        <button
          type="button"
          className="boton boton--primario boton--bloque"
          onClick={() => setCreando(true)}
        >
          <IconoMas width="18" height="18" />
          Nueva solicitud
        </button>
      ) : null}

      <Tarjeta titulo={enEquipo ? 'Pendientes de resolver' : 'Pendientes de aprobación'}>
        {pendientes.length === 0 ? (
          <Vacio>
            {enEquipo
              ? 'No hay incidencias pendientes en tu equipo.'
              : 'No tienes solicitudes pendientes.'}
          </Vacio>
        ) : (
          <div className="lista">
            {pendientes.map((incidencia) => (
              <TarjetaIncidencia
                key={incidencia.id}
                incidencia={incidencia}
                timezone={timezone}
                mostrarPersona={enEquipo}
                acciones={
                  puedeResolver(incidencia) ? (
                    <button
                      type="button"
                      className="boton boton--primario boton--pequeno"
                      style={{ alignSelf: 'flex-start' }}
                      onClick={() => setResolviendo(incidencia)}
                    >
                      Revisar y resolver
                    </button>
                  ) : enEquipo && incidencia.subjectUserId === usuario.id ? (
                    <span className="mini">
                      Es tuya: debe resolverla un administrador.
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="boton boton--secundario boton--pequeno"
                      style={{ alignSelf: 'flex-start' }}
                      disabled={retirando === incidencia.id}
                      onClick={() => retirar(incidencia.id)}
                    >
                      {retirando === incidencia.id ? 'Retirando…' : 'Retirar solicitud'}
                    </button>
                  )
                }
              />
            ))}
          </div>
        )}
      </Tarjeta>

      {resueltas.length > 0 ? (
        <Tarjeta titulo="Resueltas">
          <div className="lista">
            {resueltas.map((incidencia) => (
              <TarjetaIncidencia
                key={incidencia.id}
                incidencia={incidencia}
                timezone={timezone}
                mostrarPersona={enEquipo}
              />
            ))}
          </div>
        </Tarjeta>
      ) : null}

      <Aviso tipo="info">
        Los fichajes no se pueden editar directamente. Cualquier corrección pasa por aquí y queda
        registrada con quién la pidió y quién la aprobó.
      </Aviso>

      {creando ? (
        <FormularioIncidencia
          fechaInicial={hoyEn(timezone)}
          timezone={timezone}
          onCerrar={() => setCreando(false)}
          onCreada={() => {
            setCreando(false);
            cargar();
          }}
        />
      ) : null}

      {resolviendo ? (
        <ResolverIncidencia
          incidencia={resolviendo}
          timezone={timezone}
          onCerrar={() => setResolviendo(null)}
          onResuelta={() => {
            setResolviendo(null);
            cargar();
          }}
        />
      ) : null}
    </>
  );
};

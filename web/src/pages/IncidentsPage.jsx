/**
 * Incidencias propias del empleado: qué ha solicitado y en qué estado está.
 */
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Tarjeta, Vacio } from '../components/Basicos.jsx';
import { FormularioIncidencia } from '../components/FormularioIncidencia.jsx';
import { IconoMas } from '../components/Iconos.jsx';
import {
  CLASES_ESTADO_INCIDENCIA,
  ETIQUETAS_ESTADO_INCIDENCIA,
  ETIQUETAS_FICHAJE,
  fechaHora,
  hoyEn,
} from '../lib/formato.js';

const DESCRIPCIONES = {
  MISSED_ENTRY: 'Olvido de fichaje',
  TIME_CORRECTION: 'Anulación de fichaje',
  ABSENCE: 'Ausencia',
  VACATION: 'Vacaciones',
};

export const IncidentsPage = ({ onCambio }) => {
  const { timezone } = useAuth();
  const [incidencias, setIncidencias] = useState(null);
  const [error, setError] = useState(null);
  const [creando, setCreando] = useState(false);
  const [retirando, setRetirando] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const datos = await api.get('/incidents?scope=mine');
      setIncidencias(datos.incidents);
      setError(null);
      onCambio?.(datos.incidents.filter((i) => i.status === 'PENDING').length);
    } catch (fallo) {
      setError(fallo.message);
      setIncidencias([]);
    }
  }, [onCambio]);

  useEffect(() => {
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

  const describir = (incidencia) => {
    if (incidencia.proposedType && incidencia.proposedAt) {
      return `${ETIQUETAS_FICHAJE[incidencia.proposedType]} a las ${fechaHora(
        incidencia.proposedAt,
        timezone,
      )}`;
    }
    if (incidencia.targetEntry) {
      return `Anular ${ETIQUETAS_FICHAJE[
        incidencia.targetEntry.type
      ].toLowerCase()} de las ${fechaHora(incidencia.targetEntry.occurredAt, timezone)}`;
    }
    return DESCRIPCIONES[incidencia.type] ?? '';
  };

  const Lista = ({ items, permitirRetirar }) => (
    <div className="lista">
      {items.map((incidencia) => (
        <div key={incidencia.id} className="fila" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
          <div className="entre">
            <span className="fila__titulo">{DESCRIPCIONES[incidencia.type]}</span>
            <span className={`etiqueta etiqueta--${CLASES_ESTADO_INCIDENCIA[incidencia.status]}`}>
              {ETIQUETAS_ESTADO_INCIDENCIA[incidencia.status]}
            </span>
          </div>
          <div className="fila__detalle">{describir(incidencia)}</div>
          <div className="mini">«{incidencia.reason}»</div>

          {incidencia.resolvedAt ? (
            <div className="mini">
              {incidencia.status === 'APPROVED' ? 'Aprobada' : 'Resuelta'} por{' '}
              {incidencia.resolvedBy?.fullName ?? 'un responsable'} el{' '}
              {fechaHora(incidencia.resolvedAt, timezone)}
              {incidencia.resolutionNote ? ` · «${incidencia.resolutionNote}»` : ''}
            </div>
          ) : (
            <div className="mini">Solicitada el {fechaHora(incidencia.createdAt, timezone)}</div>
          )}

          {permitirRetirar ? (
            <button
              type="button"
              className="boton boton--secundario boton--pequeno"
              style={{ alignSelf: 'flex-start' }}
              disabled={retirando === incidencia.id}
              onClick={() => retirar(incidencia.id)}
            >
              {retirando === incidencia.id ? 'Retirando…' : 'Retirar solicitud'}
            </button>
          ) : null}
        </div>
      ))}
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
        Nueva solicitud
      </button>

      <Tarjeta titulo="Pendientes de aprobación">
        {pendientes.length === 0 ? (
          <Vacio>No tienes solicitudes pendientes.</Vacio>
        ) : (
          <Lista items={pendientes} permitirRetirar />
        )}
      </Tarjeta>

      {resueltas.length > 0 ? (
        <Tarjeta titulo="Resueltas">
          <Lista items={resueltas} />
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
    </>
  );
};

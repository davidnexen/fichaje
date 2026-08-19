/**
 * Aprobar o rechazar una incidencia.
 *
 * Aprobar no es un simple cambio de estado: anula el fichaje erróneo y crea el
 * corregido. Por eso la pantalla explica exactamente qué va a ocurrir antes de
 * que el responsable confirme.
 */
import { useState } from 'react';
import { api } from '../api/client.js';
import { Aviso, Panel } from './Basicos.jsx';
import { TarjetaIncidencia } from './TarjetaIncidencia.jsx';
import { ETIQUETAS_FICHAJE, fechaHora } from '../lib/formato.js';

export const ResolverIncidencia = ({ incidencia, timezone, onCerrar, onResuelta }) => {
  const [nota, setNota] = useState('');
  const [enviando, setEnviando] = useState(null);
  const [error, setError] = useState(null);

  const resolver = async (accion) => {
    setEnviando(accion);
    setError(null);
    try {
      await api.post(`/incidents/${incidencia.id}/${accion}`, {
        resolutionNote: nota.trim() || undefined,
      });
      onResuelta();
    } catch (fallo) {
      setError(fallo.message);
      setEnviando(null);
    }
  };

  const efectos = [];
  if (incidencia.targetEntry) {
    efectos.push(
      `Se anulará el fichaje de ${ETIQUETAS_FICHAJE[
        incidencia.targetEntry.type
      ].toLowerCase()} de las ${fechaHora(incidencia.targetEntry.occurredAt, timezone)}.`,
    );
  }
  if (incidencia.proposedType && incidencia.proposedAt) {
    efectos.push(
      `Se creará un fichaje de ${ETIQUETAS_FICHAJE[
        incidencia.proposedType
      ].toLowerCase()} a las ${fechaHora(incidencia.proposedAt, timezone)}.`,
    );
  }

  return (
    <Panel titulo="Resolver incidencia" onCerrar={onCerrar}>
      <div className="lista" style={{ marginBottom: 16 }}>
        <TarjetaIncidencia incidencia={incidencia} timezone={timezone} mostrarPersona />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Aviso tipo="info">
          <span>
            <strong>Si apruebas:</strong>
            <br />
            {efectos.map((efecto) => (
              <span key={efecto}>
                {efecto}
                <br />
              </span>
            ))}
            El fichaje anulado no se borra: queda marcado y sigue siendo consultable.
          </span>
        </Aviso>
      </div>

      <div className="campo">
        <label className="campo__etiqueta" htmlFor="nota">
          Nota de resolución
        </label>
        <textarea
          id="nota"
          maxLength={1000}
          placeholder="Opcional. Queda registrada junto a tu decisión."
          value={nota}
          onChange={(evento) => setNota(evento.target.value)}
        />
      </div>

      {error ? (
        <div style={{ marginBottom: 14 }}>
          <Aviso tipo="error">{error}</Aviso>
        </div>
      ) : null}

      <div className="pila">
        <button
          type="button"
          className="boton boton--primario boton--bloque"
          disabled={Boolean(enviando)}
          onClick={() => resolver('approve')}
        >
          {enviando === 'approve' ? 'Aprobando…' : 'Aprobar y aplicar la corrección'}
        </button>
        <button
          type="button"
          className="boton boton--secundario boton--bloque"
          disabled={Boolean(enviando)}
          onClick={() => resolver('reject')}
        >
          {enviando === 'reject' ? 'Rechazando…' : 'Rechazar'}
        </button>
      </div>
    </Panel>
  );
};

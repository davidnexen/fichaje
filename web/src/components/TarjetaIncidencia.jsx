/**
 * Una incidencia, con su propuesta, su motivo y su desenlace.
 * Se usa tanto en la lista propia del empleado como en la bandeja del manager.
 */
import {
  CLASES_ESTADO_INCIDENCIA,
  ETIQUETAS_ESTADO_INCIDENCIA,
  ETIQUETAS_FICHAJE,
  fechaHora,
} from '../lib/formato.js';

export const DESCRIPCIONES_INCIDENCIA = {
  MISSED_ENTRY: 'Olvido de fichaje',
  TIME_CORRECTION: 'Anulación de fichaje',
  ABSENCE: 'Ausencia',
  VACATION: 'Vacaciones',
};

/** Qué pide exactamente la incidencia, en una línea. */
export const describirPropuesta = (incidencia, timezone) => {
  if (incidencia.proposedType && incidencia.proposedAt) {
    return `Añadir ${ETIQUETAS_FICHAJE[incidencia.proposedType].toLowerCase()} a las ${fechaHora(
      incidencia.proposedAt,
      timezone,
    )}`;
  }
  if (incidencia.targetEntry) {
    return `Anular ${ETIQUETAS_FICHAJE[
      incidencia.targetEntry.type
    ].toLowerCase()} de las ${fechaHora(incidencia.targetEntry.occurredAt, timezone)}`;
  }
  return DESCRIPCIONES_INCIDENCIA[incidencia.type] ?? '';
};

export const TarjetaIncidencia = ({ incidencia, timezone, mostrarPersona = false, acciones }) => (
  <div className="fila" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
    <div className="entre">
      <span className="fila__titulo">
        {mostrarPersona ? incidencia.subjectUser?.fullName : DESCRIPCIONES_INCIDENCIA[incidencia.type]}
      </span>
      <span className={`etiqueta etiqueta--${CLASES_ESTADO_INCIDENCIA[incidencia.status]}`}>
        {ETIQUETAS_ESTADO_INCIDENCIA[incidencia.status]}
      </span>
    </div>

    {mostrarPersona ? (
      <div className="fila__detalle">
        {DESCRIPCIONES_INCIDENCIA[incidencia.type]}
        {incidencia.subjectUser?.team ? ` · ${incidencia.subjectUser.team.name}` : ''}
      </div>
    ) : null}

    <div className="fila__detalle">{describirPropuesta(incidencia, timezone)}</div>
    <div className="mini">«{incidencia.reason}»</div>

    {incidencia.resolvedAt ? (
      <div className="mini">
        {ETIQUETAS_ESTADO_INCIDENCIA[incidencia.status]} por{' '}
        {incidencia.resolvedBy?.fullName ?? 'un responsable'} el{' '}
        {fechaHora(incidencia.resolvedAt, timezone)}
        {incidencia.resolutionNote ? ` · «${incidencia.resolutionNote}»` : ''}
      </div>
    ) : (
      <div className="mini">
        Solicitada por {incidencia.createdBy?.fullName ?? '—'} el{' '}
        {fechaHora(incidencia.createdAt, timezone)}
      </div>
    )}

    {acciones}
  </div>
);

/**
 * Detalle de una persona del equipo: sus horas del periodo y el desglose diario.
 */
import { useEffect, useState } from 'react';
import { api, consultaRango } from '../api/client.js';
import { Aviso, Cifra, Panel, Vacio } from './Basicos.jsx';
import {
  ETIQUETAS_FICHAJE,
  balanceCompacto,
  duracion,
  duracionCompacta,
  fechaCorta,
  hora,
} from '../lib/formato.js';

export const DetalleMiembro = ({ usuario, periodo, fecha, timezone, onCerrar }) => {
  const [informe, setInforme] = useState(null);
  const [error, setError] = useState(null);
  const [diaAbierto, setDiaAbierto] = useState(null);
  const [fichajes, setFichajes] = useState(null);

  useEffect(() => {
    let vigente = true;
    api
      .get(`/team/members/${usuario.id}/summary${consultaRango({ period: periodo, date: fecha })}`)
      .then((datos) => vigente && setInforme(datos))
      .catch((fallo) => vigente && setError(fallo.message));
    return () => {
      vigente = false;
    };
  }, [usuario.id, periodo, fecha]);

  const abrirDia = async (isoDate) => {
    if (diaAbierto === isoDate) {
      setDiaAbierto(null);
      return;
    }
    setDiaAbierto(isoDate);
    setFichajes(null);
    try {
      const datos = await api.get(
        `/team/members/${usuario.id}/entries${consultaRango({ period: 'day', date: isoDate })}`,
      );
      setFichajes(datos.entries);
    } catch (fallo) {
      setError(fallo.message);
    }
  };

  const dias = informe?.days.filter((dia) => dia.workedHours > 0 || dia.incomplete) ?? [];

  return (
    <Panel titulo={usuario.fullName} onCerrar={onCerrar}>
      <p className="tenue" style={{ marginBottom: 16 }}>
        {usuario.team?.name ?? 'Sin equipo'} · {usuario.username}
      </p>

      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!informe && !error ? <p className="tenue">Cargando…</p> : null}

      {informe ? (
        <>
          <div className="cifras" style={{ marginBottom: 16 }}>
            <Cifra valor={duracionCompacta(informe.totals.workedHours)} etiqueta="Trabajadas" />
            <Cifra valor={duracionCompacta(informe.totals.expectedHours)} etiqueta="Jornada" />
            <Cifra
              valor={balanceCompacto(informe.totals.balanceHours)}
              etiqueta="Balance"
              tono={informe.totals.balanceHours >= 0 ? 'positivo' : 'negativo'}
            />
          </div>

          {dias.length === 0 ? (
            <Vacio>Sin fichajes en este periodo.</Vacio>
          ) : (
            <div className="lista">
              {dias.map((dia) => (
                <div key={dia.date}>
                  <button
                    type="button"
                    className="fila fila--pulsable"
                    onClick={() => abrirDia(dia.date)}
                  >
                    <div className="fila__principal">
                      <div className="fila__titulo">{fechaCorta(dia.date, timezone)}</div>
                      <div className="fila__detalle">
                        {dia.incomplete ? (
                          <span className="etiqueta etiqueta--pendiente">Falta un fichaje</span>
                        ) : (
                          `${dia.sessions} ${dia.sessions === 1 ? 'jornada' : 'jornadas'}`
                        )}
                      </div>
                    </div>
                    <div className="fila__valor">{duracion(dia.workedHours)}</div>
                  </button>

                  {diaAbierto === dia.date ? (
                    <div
                      className="fila"
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}
                    >
                      {fichajes === null ? (
                        <span className="tenue">Cargando fichajes…</span>
                      ) : fichajes.length === 0 ? (
                        <span className="tenue">Sin fichajes registrados.</span>
                      ) : (
                        fichajes.map((fichaje) => (
                          <div key={fichaje.id} className="entre">
                            <span className={fichaje.voided ? 'fila--apagada' : ''}>
                              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {hora(fichaje.occurredAt, timezone)}
                              </strong>{' '}
                              {ETIQUETAS_FICHAJE[fichaje.type]}
                            </span>
                            {fichaje.voided ? (
                              <span className="etiqueta etiqueta--anulada">Anulado</span>
                            ) : fichaje.createdByIncidentId ? (
                              <span className="etiqueta etiqueta--aprobada">Corregido</span>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </>
      ) : null}
    </Panel>
  );
};

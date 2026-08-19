/**
 * Historial propio: horas por día, semana o mes, con el detalle de los fichajes
 * de cada día y la posibilidad de reclamar una corrección.
 */
import { useCallback, useEffect, useState } from 'react';
import { api, consultaRango } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Cifra, Tarjeta, Vacio } from '../components/Basicos.jsx';
import { SelectorPeriodo } from '../components/SelectorPeriodo.jsx';
import { FormularioIncidencia } from '../components/FormularioIncidencia.jsx';
import {
  ETIQUETAS_FICHAJE,
  balanceCompacto,
  duracion,
  duracionCompacta,
  fechaCorta,
  fechaLarga,
  hora,
  hoyEn,
} from '../lib/formato.js';

export const HistoryPage = () => {
  const { timezone } = useAuth();
  const [periodo, setPeriodo] = useState('week');
  const [fecha, setFecha] = useState(() => hoyEn(timezone));
  const [resumen, setResumen] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  const [diaAbierto, setDiaAbierto] = useState(null);
  const [fichajesDia, setFichajesDia] = useState(null);
  const [reclamando, setReclamando] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setResumen(await api.get(`/me/summary${consultaRango({ period: periodo, date: fecha })}`));
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setCargando(false);
    }
  }, [periodo, fecha]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const abrirDia = async (isoDate) => {
    if (diaAbierto === isoDate) {
      setDiaAbierto(null);
      return;
    }
    setDiaAbierto(isoDate);
    setFichajesDia(null);
    try {
      const datos = await api.get(`/me/entries${consultaRango({ period: 'day', date: isoDate })}`);
      setFichajesDia(datos.entries);
    } catch (fallo) {
      setError(fallo.message);
    }
  };

  const diasConDatos = resumen?.days.filter((dia) => dia.workedHours > 0 || dia.incomplete) ?? [];

  return (
    <>
      <SelectorPeriodo
        periodo={periodo}
        fecha={fecha}
        rango={resumen?.range}
        timezone={timezone}
        onCambiar={(nuevoPeriodo, nuevaFecha) => {
          setPeriodo(nuevoPeriodo);
          setFecha(nuevaFecha);
          setDiaAbierto(null);
        }}
      />

      {error ? <Aviso tipo="error">{error}</Aviso> : null}

      {cargando ? (
        <Cargando />
      ) : resumen ? (
        <>
          <Tarjeta>
            <div className="cifras">
              <Cifra valor={duracionCompacta(resumen.totals.workedHours)} etiqueta="Trabajadas" />
              <Cifra valor={duracionCompacta(resumen.totals.expectedHours)} etiqueta="Jornada" />
              <Cifra
                valor={balanceCompacto(resumen.totals.balanceHours)}
                etiqueta="Balance"
                tono={resumen.totals.balanceHours >= 0 ? 'positivo' : 'negativo'}
              />
            </div>
            {resumen.totals.breakHours > 0 ? (
              <p className="tenue" style={{ marginTop: 12, textAlign: 'center' }}>
                {duracion(resumen.totals.breakHours)} en pausas, no incluidas en las horas trabajadas
              </p>
            ) : null}
          </Tarjeta>

          {resumen.totals.daysWithIncidents > 0 ? (
            <Aviso tipo="atencion">
              Hay fichajes sin cerrar en este periodo. Esas horas no se cuentan hasta que se
              corrijan: toca el día marcado para reclamar la corrección.
            </Aviso>
          ) : null}

          <Tarjeta titulo="Detalle por día">
            {diasConDatos.length === 0 ? (
              <Vacio>No hay fichajes en este periodo.</Vacio>
            ) : (
              <div className="lista">
                {diasConDatos.map((dia) => (
                  <div key={dia.date}>
                    <button
                      type="button"
                      className={`fila fila--pulsable ${dia.incomplete ? '' : ''}`}
                      onClick={() => abrirDia(dia.date)}
                      aria-expanded={diaAbierto === dia.date}
                    >
                      <div className="fila__principal">
                        <div className="fila__titulo">{fechaCorta(dia.date, timezone)}</div>
                        <div className="fila__detalle">
                          {dia.incomplete ? (
                            <span className="etiqueta etiqueta--pendiente">Falta un fichaje</span>
                          ) : (
                            `${dia.sessions} ${dia.sessions === 1 ? 'jornada' : 'jornadas'}${
                              dia.breakHours > 0 ? ` · ${duracion(dia.breakHours)} de pausa` : ''
                            }`
                          )}
                        </div>
                      </div>
                      <div className="fila__valor">{duracion(dia.workedHours)}</div>
                    </button>

                    {diaAbierto === dia.date ? (
                      <div className="fila" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                        <div className="mini">{fechaLarga(dia.date, timezone)}</div>
                        {fichajesDia === null ? (
                          <div className="tenue">Cargando fichajes…</div>
                        ) : fichajesDia.length === 0 ? (
                          <div className="tenue">Sin fichajes registrados.</div>
                        ) : (
                          fichajesDia.map((fichaje) => (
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
                        <button
                          type="button"
                          className="boton boton--secundario boton--pequeno"
                          onClick={() => setReclamando(dia.date)}
                        >
                          Reclamar una corrección de este día
                        </button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Tarjeta>
        </>
      ) : null}

      {reclamando ? (
        <FormularioIncidencia
          fechaInicial={reclamando}
          timezone={timezone}
          onCerrar={() => setReclamando(null)}
          onCreada={() => {
            setReclamando(null);
            cargar();
          }}
        />
      ) : null}
    </>
  );
};

/**
 * Panel de equipo.
 *
 * Dos preguntas que un responsable se hace a diario y que esta pantalla
 * responde de un vistazo: quién está trabajando ahora mismo, y cómo va cada
 * persona respecto a su jornada.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, consultaRango } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Cifra, Tarjeta, Vacio } from '../components/Basicos.jsx';
import { SelectorPeriodo } from '../components/SelectorPeriodo.jsx';
import { DetalleMiembro } from '../components/DetalleMiembro.jsx';
import { Exportaciones } from '../components/Exportaciones.jsx';
import {
  balanceCompacto,
  cronometro,
  duracion,
  duracionCompacta,
  hora,
  hoyEn,
} from '../lib/formato.js';

/** Cada cuánto se refresca solo el estado en vivo. */
const REFRESCO_MS = 30_000;

const ORDEN_ESTADO = { WORKING: 0, ON_BREAK: 1, OUT: 2 };

const TEXTO_ESTADO = { WORKING: 'Trabajando', ON_BREAK: 'En pausa', OUT: 'Fuera' };
const COLOR_ESTADO = { WORKING: 'var(--verde)', ON_BREAK: 'var(--ambar)', OUT: 'var(--texto-tenue)' };

/**
 * Punto de color junto al nombre. La píldora con texto ocupaba tanto que en el
 * móvil partía la línea del equipo y la hora en dos; aquí el estado se lee por
 * el color y se nombra en pequeño bajo el cronómetro.
 */
const PuntoEstado = ({ estado }) => (
  <span
    className={`fichar__punto ${estado !== 'OUT' ? 'fichar__punto--vivo' : ''}`}
    style={{ color: COLOR_ESTADO[estado], flexShrink: 0 }}
    aria-label={TEXTO_ESTADO[estado]}
  />
);

export const TeamPage = () => {
  const { timezone, usuario } = useAuth();
  const [periodo, setPeriodo] = useState('week');
  const [fecha, setFecha] = useState(() => hoyEn(timezone));
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [seleccionado, setSeleccionado] = useState(null);
  const montado = useRef(true);

  const cargar = useCallback(
    async ({ silencioso = false } = {}) => {
      try {
        const respuesta = await api.get(
          `/team/overview${consultaRango({ period: periodo, date: fecha })}`,
        );
        if (montado.current) {
          setDatos(respuesta);
          setError(null);
        }
      } catch (fallo) {
        if (montado.current && !silencioso) setError(fallo.message);
      }
    },
    [periodo, fecha],
  );

  useEffect(() => {
    montado.current = true;
    setDatos(null);
    cargar();
    return () => {
      montado.current = false;
    };
  }, [cargar]);

  // El panel se mantiene al día solo: quién está fichado cambia durante el día.
  useEffect(() => {
    const refresco = setInterval(() => cargar({ silencioso: true }), REFRESCO_MS);
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => {
      clearInterval(refresco);
      clearInterval(reloj);
    };
  }, [cargar]);

  if (error && !datos) return <Aviso tipo="error">{error}</Aviso>;
  if (!datos) return <Cargando texto="Consultando al equipo…" />;

  const { totals: totales, members: miembros } = datos;
  const ordenados = [...miembros].sort((a, b) => {
    const porEstado = ORDEN_ESTADO[a.state] - ORDEN_ESTADO[b.state];
    return porEstado !== 0 ? porEstado : a.user.fullName.localeCompare(b.user.fullName, 'es');
  });
  const activos = ordenados.filter((miembro) => miembro.state !== 'OUT');

  return (
    <>
      <div className="rejilla rejilla--equipo">
        <Tarjeta
          className="ancho-completo"
          titulo="Ahora mismo"
          extra={
            <span className="mini">
              Actualizado a las {hora(datos.generatedAt, timezone)}
            </span>
          }
        >
          <div className="cifras" style={{ marginBottom: activos.length ? 14 : 0 }}>
            <Cifra valor={totales.workingNow} etiqueta="Trabajando" tono="positivo" />
            <Cifra valor={totales.onBreakNow} etiqueta="En pausa" />
            <Cifra valor={totales.outNow} etiqueta="Fuera" />
          </div>

          {activos.length === 0 ? (
            <Vacio>Ahora mismo no hay nadie fichado.</Vacio>
          ) : (
            <div className="lista">
              {activos.map((miembro) => (
                <div key={miembro.user.id} className="fila">
                  <PuntoEstado estado={miembro.state} />
                  <div className="fila__principal">
                    <div className="fila__titulo">{miembro.user.fullName}</div>
                    <div className="fila__detalle">
                      {miembro.user.team?.name ?? 'Sin equipo'} · desde{' '}
                      {hora(
                        miembro.state === 'ON_BREAK' ? miembro.breakSince : miembro.openSince,
                        timezone,
                      )}
                    </div>
                  </div>
                  <div className="fila__valor">
                    <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {miembro.openSince ? cronometro(miembro.openSince, ahora) : '—'}
                    </div>
                    <div className="mini" style={{ color: COLOR_ESTADO[miembro.state] }}>
                      {TEXTO_ESTADO[miembro.state]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Tarjeta>

        <div className="ancho-completo">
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
        </div>

        <Tarjeta className="ancho-completo" titulo="Horas del periodo">
          <div className="cifras" style={{ marginBottom: 14 }}>
            <Cifra valor={duracionCompacta(totales.workedHours)} etiqueta="Trabajadas" />
            <Cifra valor={duracionCompacta(totales.expectedHours)} etiqueta="Jornada teórica" />
            <Cifra
              valor={balanceCompacto(totales.balanceHours)}
              etiqueta="Balance"
              tono={totales.balanceHours >= 0 ? 'positivo' : 'negativo'}
            />
          </div>

          <div className="lista">
            {ordenados.map((miembro) => (
              <button
                key={miembro.user.id}
                type="button"
                className="fila fila--pulsable"
                onClick={() => setSeleccionado(miembro.user)}
              >
                <div className="fila__principal">
                  <div className="fila__titulo">
                    {miembro.user.fullName}
                    {miembro.user.id === usuario.id ? (
                      <span className="etiqueta etiqueta--neutra" style={{ marginLeft: 8 }}>
                        Tú
                      </span>
                    ) : null}
                  </div>
                  <div className="fila__detalle">
                    {miembro.user.team?.name ?? 'Sin equipo'}
                    {miembro.period.daysWithIncidents > 0
                      ? ` · ${miembro.period.daysWithIncidents} día(s) con fichajes sin cerrar`
                      : ''}
                  </div>
                </div>
                <div className="fila__valor">
                  <div>{duracion(miembro.period.workedHours)}</div>
                  <div
                    className="mini"
                    style={{
                      color:
                        miembro.period.balanceHours >= 0 ? 'var(--verde)' : 'var(--ambar)',
                    }}
                  >
                    {balanceCompacto(miembro.period.balanceHours)}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {totales.daysWithIncidents > 0 ? (
            <div style={{ marginTop: 14 }}>
              <Aviso tipo="atencion">
                Hay {totales.daysWithIncidents} día(s) con fichajes sin cerrar en el equipo. Esas
                horas no se están contando hasta que se corrijan desde Incidencias.
              </Aviso>
            </div>
          ) : null}
        </Tarjeta>

        <Exportaciones periodo={periodo} fecha={fecha} rango={datos.range} />
      </div>

      {seleccionado ? (
        <DetalleMiembro
          usuario={seleccionado}
          periodo={periodo}
          fecha={fecha}
          timezone={timezone}
          onCerrar={() => setSeleccionado(null)}
        />
      ) : null}
    </>
  );
};

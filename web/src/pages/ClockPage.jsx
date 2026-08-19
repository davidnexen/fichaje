/**
 * Pantalla principal: fichar.
 *
 * Un solo toque para la acción que toca. El servidor decide qué acciones son
 * posibles según el estado real (`allowedActions`), así que aquí no se duplica
 * ninguna regla de negocio: la pantalla solo dibuja lo que el servidor permite.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Aviso, Cargando, Cifra, Tarjeta } from '../components/Basicos.jsx';
import { IconoEntrada, IconoSalida, IconoPausa, IconoReanudar } from '../components/Iconos.jsx';
import { balanceCompacto, cronometro, duracion, duracionCompacta, hora } from '../lib/formato.js';

/** Cómo se presenta cada acción posible. */
const ACCIONES = {
  CLOCK_IN: { etiqueta: 'Fichar entrada', clase: 'entrada', Icono: IconoEntrada },
  CLOCK_OUT: { etiqueta: 'Fichar salida', clase: 'salida', Icono: IconoSalida },
  BREAK_START: { etiqueta: 'Iniciar pausa', clase: 'pausa', Icono: IconoPausa },
  BREAK_END: { etiqueta: 'Reanudar jornada', clase: 'reanudar', Icono: IconoReanudar },
};

const CLASES_ESTADO = { OUT: 'out', WORKING: 'working', ON_BREAK: 'break' };

/**
 * Orden de importancia con el que se presentan las acciones posibles. El
 * servidor dice cuáles son válidas; aquí se decide cuál merece el botón grande.
 * Estando trabajando, lo que la gente busca es fichar la salida, no la pausa.
 */
const PRIORIDAD = ['CLOCK_IN', 'BREAK_END', 'CLOCK_OUT', 'BREAK_START'];

const TEXTOS_ESTADO = {
  OUT: 'Fuera de jornada',
  WORKING: 'Trabajando',
  ON_BREAK: 'En pausa',
};

export const ClockPage = () => {
  const { timezone } = useAuth();
  const [estado, setEstado] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [confirmacion, setConfirmacion] = useState(null);
  const [fichando, setFichando] = useState(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const montado = useRef(true);

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    if (!silencioso) setCargando(true);
    try {
      const datos = await api.get('/me/status');
      if (montado.current) {
        setEstado(datos);
        setError(null);
      }
    } catch (fallo) {
      if (montado.current && !silencioso) setError(fallo.message);
    } finally {
      if (montado.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    montado.current = true;
    cargar();
    return () => {
      montado.current = false;
    };
  }, [cargar]);

  // El cronómetro avanza cada segundo mientras la jornada está abierta.
  useEffect(() => {
    if (!estado?.openSince) return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [estado?.openSince]);

  // Al volver a la app desde segundo plano, los datos pueden estar obsoletos.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === 'visible') cargar({ silencioso: true });
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, [cargar]);

  const fichar = async (tipo) => {
    setFichando(tipo);
    setError(null);
    setConfirmacion(null);
    try {
      const respuesta = await api.post('/me/entries', { type: tipo });
      setConfirmacion(
        `${ACCIONES[tipo].etiqueta.replace('Fichar ', '').replace('Iniciar ', 'Inicio de ')} registrada a las ${hora(
          respuesta.entry.occurredAt,
          timezone,
        )}`,
      );
      await cargar({ silencioso: true });
    } catch (fallo) {
      setError(fallo.message);
      // Si el servidor discrepa de lo que veíamos, recargamos el estado real.
      if (fallo.status === 409) await cargar({ silencioso: true });
    } finally {
      setFichando(null);
    }
  };

  if (cargando) return <Cargando texto="Consultando tu estado…" />;

  if (!estado) {
    return (
      <>
        <Aviso tipo="error">{error ?? 'No se ha podido consultar tu estado.'}</Aviso>
        <button type="button" className="boton boton--secundario" onClick={() => cargar()}>
          Reintentar
        </button>
      </>
    );
  }

  const acciones = [...(estado.allowedActions ?? [])].sort(
    (a, b) => PRIORIDAD.indexOf(a) - PRIORIDAD.indexOf(b),
  );
  const [principal, ...secundarias] = acciones;
  const enJornada = Boolean(estado.openSince);

  return (
    <>
      <Tarjeta className="tarjeta--plana">
        <div className="fichar">
          <span className={`fichar__estado fichar__estado--${CLASES_ESTADO[estado.state]}`}>
            <span className={`fichar__punto ${enJornada ? 'fichar__punto--vivo' : ''}`} />
            {TEXTOS_ESTADO[estado.state]}
          </span>

          <div style={{ textAlign: 'center' }}>
            {enJornada ? (
              <>
                <div className="fichar__contador">{cronometro(estado.openSince, ahora)}</div>
                <div className="fichar__desde">
                  Entrada a las {hora(estado.openSince, timezone)}
                  {estado.breakSince ? ` · en pausa desde las ${hora(estado.breakSince, timezone)}` : ''}
                </div>
              </>
            ) : (
              <>
                <div className="fichar__contador">{duracion(estado.today.workedHours)}</div>
                <div className="fichar__desde">
                  {estado.lastEntry
                    ? `Último fichaje: ${hora(estado.lastEntry.occurredAt, timezone)}`
                    : 'Todavía no has fichado hoy'}
                </div>
              </>
            )}
          </div>

          {principal ? (
            <button
              type="button"
              className={`boton-grande boton-grande--${ACCIONES[principal].clase}`}
              disabled={Boolean(fichando)}
              onClick={() => fichar(principal)}
            >
              {(() => {
                const Icono = ACCIONES[principal].Icono;
                return <Icono width="22" height="22" />;
              })()}
              {fichando === principal ? 'Registrando…' : ACCIONES[principal].etiqueta}
            </button>
          ) : null}

          {secundarias.length > 0 ? (
            <div className="acciones-secundarias">
              {secundarias.map((accion) => {
                const Icono = ACCIONES[accion].Icono;
                return (
                  <button
                    key={accion}
                    type="button"
                    className="boton-grande boton-grande--secundaria"
                    disabled={Boolean(fichando)}
                    onClick={() => fichar(accion)}
                  >
                    <Icono width="18" height="18" />
                    {fichando === accion ? '…' : ACCIONES[accion].etiqueta}
                  </button>
                );
              })}
            </div>
          ) : null}

          {confirmacion ? <Aviso tipo="exito">{confirmacion}</Aviso> : null}
          {error ? <Aviso tipo="error">{error}</Aviso> : null}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Hoy">
        <div className="cifras">
          <Cifra valor={duracionCompacta(estado.today.workedHours)} etiqueta="Trabajadas" />
          <Cifra valor={duracionCompacta(estado.today.breakHours)} etiqueta="En pausa" />
          <Cifra
            valor={balanceCompacto(estado.today.balanceHours)}
            etiqueta="Balance"
            tono={estado.today.balanceHours >= 0 ? 'positivo' : 'negativo'}
          />
        </div>
      </Tarjeta>

      <Tarjeta titulo="Esta semana">
        <div className="cifras">
          <Cifra valor={duracionCompacta(estado.week.workedHours)} etiqueta="Trabajadas" />
          <Cifra valor={duracionCompacta(estado.week.expectedHours)} etiqueta="Jornada" />
          <Cifra
            valor={balanceCompacto(estado.week.balanceHours)}
            etiqueta="Balance"
            tono={estado.week.balanceHours >= 0 ? 'positivo' : 'negativo'}
          />
        </div>
        {estado.week.daysWithIncidents > 0 ? (
          <div style={{ marginTop: 14 }}>
            <Aviso tipo="atencion">
              {estado.week.daysWithIncidents === 1
                ? 'Hay 1 día de esta semana con un fichaje sin cerrar. Esas horas no se están contando hasta que lo corrijas desde Incidencias.'
                : `Hay ${estado.week.daysWithIncidents} días de esta semana con fichajes sin cerrar. Esas horas no se están contando hasta que los corrijas desde Incidencias.`}
            </Aviso>
          </div>
        ) : null}
      </Tarjeta>

      <p className="mini" style={{ textAlign: 'center' }}>
        La hora de cada fichaje la registra el servidor · {timezone}
      </p>
    </>
  );
};

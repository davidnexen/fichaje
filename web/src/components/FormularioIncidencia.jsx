/**
 * Solicitud de corrección de fichajes.
 *
 * Es el único camino por el que un fichaje puede cambiar: el empleado propone,
 * un responsable aprueba, y el sistema deja constancia de ambos pasos.
 */
import { useEffect, useState } from 'react';
import { api, consultaRango } from '../api/client.js';
import { Aviso, Panel } from './Basicos.jsx';
import { ETIQUETAS_FICHAJE, hora, horaActualEn, hoyEn, zonaAUtc } from '../lib/formato.js';

const TIPOS = [
  { valor: 'MISSED_ENTRY', etiqueta: 'Olvidé fichar' },
  { valor: 'TIME_CORRECTION', etiqueta: 'Anular un fichaje' },
];

export const FormularioIncidencia = ({ fechaInicial, timezone, onCerrar, onCreada }) => {
  const hoy = hoyEn(timezone);
  /**
   * Hora sugerida: para un día pasado, el final de jornada habitual; para hoy,
   * la hora actual. Proponer las 18:00 un martes por la mañana obliga al
   * empleado a corregirla siempre, porque una hora futura no es válida.
   */
  const horaSugerida = (dia) => (dia === hoy ? horaActualEn(timezone) : '18:00');

  const [fecha, setFecha] = useState(fechaInicial ?? hoy);
  const [tipo, setTipo] = useState('MISSED_ENTRY');
  const [tipoFichaje, setTipoFichaje] = useState('CLOCK_OUT');
  const [horaPropuesta, setHoraPropuesta] = useState(() => horaSugerida(fechaInicial ?? hoy));
  const [horaEditada, setHoraEditada] = useState(false);
  const [fichajeObjetivo, setFichajeObjetivo] = useState('');
  const [motivo, setMotivo] = useState('');
  const [fichajesDelDia, setFichajesDelDia] = useState(null);
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Los fichajes del día elegido: son los candidatos a anular y ayudan al
  // empleado a recordar qué registró realmente.
  useEffect(() => {
    let vigente = true;
    setFichajesDelDia(null);
    api
      .get(`/me/entries${consultaRango({ period: 'day', date: fecha })}`)
      .then((datos) => {
        if (!vigente) return;
        const disponibles = datos.entries.filter((fichaje) => !fichaje.voided);
        setFichajesDelDia(disponibles);
        setFichajeObjetivo(disponibles[0]?.id ?? '');
      })
      .catch(() => {
        if (vigente) setFichajesDelDia([]);
      });
    return () => {
      vigente = false;
    };
  }, [fecha]);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);

    const cuerpo = { type: tipo, reason: motivo.trim() };

    if (tipo === 'MISSED_ENTRY') {
      const instante = zonaAUtc(fecha, horaPropuesta, timezone);
      if (!instante) {
        setError('La hora indicada no es válida.');
        return;
      }
      if (instante.getTime() > Date.now()) {
        setError('No puedes reclamar un fichaje a una hora que todavía no ha ocurrido.');
        return;
      }
      cuerpo.proposedType = tipoFichaje;
      cuerpo.proposedAt = instante.toISOString();
    } else {
      if (!fichajeObjetivo) {
        setError('Selecciona el fichaje que quieres anular.');
        return;
      }
      cuerpo.targetEntryId = fichajeObjetivo;
    }

    setEnviando(true);
    try {
      await api.post('/incidents', cuerpo);
      onCreada();
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setEnviando(false);
    }
  };

  const sinFichajes = fichajesDelDia !== null && fichajesDelDia.length === 0;

  return (
    <Panel titulo="Reclamar una corrección" onCerrar={onCerrar}>
      <form onSubmit={enviar}>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="fechaIncidencia">
            ¿Qué día?
          </label>
          <input
            id="fechaIncidencia"
            type="date"
            required
            max={hoy}
            value={fecha}
            onChange={(evento) => {
              const nueva = evento.target.value;
              setFecha(nueva);
              // Se reajusta la sugerencia salvo que el empleado ya la haya fijado.
              if (!horaEditada) setHoraPropuesta(horaSugerida(nueva));
            }}
          />
        </div>

        <div className="campo">
          <span className="campo__etiqueta">¿Qué ha pasado?</span>
          <div className="periodos">
            {TIPOS.map((opcion) => (
              <button
                key={opcion.valor}
                type="button"
                className={`periodos__opcion ${tipo === opcion.valor ? 'activo' : ''}`}
                onClick={() => setTipo(opcion.valor)}
              >
                {opcion.etiqueta}
              </button>
            ))}
          </div>
        </div>

        {fichajesDelDia !== null && fichajesDelDia.length > 0 ? (
          <div className="campo">
            <span className="campo__etiqueta">Lo que hay registrado ese día</span>
            <div className="mini">
              {fichajesDelDia
                .map((f) => `${hora(f.occurredAt, timezone)} ${ETIQUETAS_FICHAJE[f.type].toLowerCase()}`)
                .join(' · ')}
            </div>
          </div>
        ) : null}

        {tipo === 'MISSED_ENTRY' ? (
          <>
            <div className="campo">
              <label className="campo__etiqueta" htmlFor="tipoFichaje">
                ¿Qué fichaje olvidaste?
              </label>
              <select
                id="tipoFichaje"
                value={tipoFichaje}
                onChange={(evento) => setTipoFichaje(evento.target.value)}
              >
                {Object.entries(ETIQUETAS_FICHAJE).map(([valor, etiqueta]) => (
                  <option key={valor} value={valor}>
                    {etiqueta}
                  </option>
                ))}
              </select>
            </div>

            <div className="campo">
              <label className="campo__etiqueta" htmlFor="horaPropuesta">
                ¿A qué hora debería haberse registrado?
              </label>
              <input
                id="horaPropuesta"
                type="time"
                required
                value={horaPropuesta}
                onChange={(evento) => {
                  setHoraPropuesta(evento.target.value);
                  setHoraEditada(true);
                }}
              />
              <span className="campo__ayuda">Hora de {timezone}</span>
            </div>
          </>
        ) : (
          <div className="campo">
            <label className="campo__etiqueta" htmlFor="fichajeObjetivo">
              ¿Qué fichaje hay que anular?
            </label>
            {fichajesDelDia === null ? (
              <p className="tenue">Cargando fichajes del día…</p>
            ) : sinFichajes ? (
              <Aviso tipo="info">Ese día no tiene ningún fichaje que anular.</Aviso>
            ) : (
              <select
                id="fichajeObjetivo"
                value={fichajeObjetivo}
                onChange={(evento) => setFichajeObjetivo(evento.target.value)}
              >
                {fichajesDelDia.map((fichaje) => (
                  <option key={fichaje.id} value={fichaje.id}>
                    {hora(fichaje.occurredAt, timezone)} · {ETIQUETAS_FICHAJE[fichaje.type]}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="motivo">
            Motivo
          </label>
          <textarea
            id="motivo"
            required
            minLength={5}
            maxLength={1000}
            placeholder="Explica brevemente qué ocurrió. Lo leerá tu responsable."
            value={motivo}
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </div>

        {error ? (
          <div style={{ marginBottom: 14 }}>
            <Aviso tipo="error">{error}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={
            enviando ||
            motivo.trim().length < 5 ||
            (tipo === 'TIME_CORRECTION' && !fichajeObjetivo)
          }
        >
          {enviando ? 'Enviando…' : 'Enviar solicitud'}
        </button>

        <p className="mini" style={{ marginTop: 14, textAlign: 'center' }}>
          El fichaje solo cambia cuando tu responsable aprueba la solicitud. Todo el proceso queda
          registrado.
        </p>
      </form>
    </Panel>
  );
};

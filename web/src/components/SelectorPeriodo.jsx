/**
 * Selector de periodo (día / semana / mes) con navegación hacia atrás y
 * adelante. No deja avanzar más allá del periodo actual: no tiene sentido
 * consultar horas del futuro.
 */
import { desplazarFecha, fechaLarga, hoyEn } from '../lib/formato.js';
import { IconoAtras, IconoAdelante } from './Iconos.jsx';

const OPCIONES = [
  { valor: 'day', etiqueta: 'Día' },
  { valor: 'week', etiqueta: 'Semana' },
  { valor: 'month', etiqueta: 'Mes' },
];

/** Texto del periodo mostrado, ya calculado por el servidor. */
const describir = (periodo, rango, timezone) => {
  if (!rango) return '';
  if (periodo === 'day') return fechaLarga(rango.startDate, timezone);
  if (periodo === 'month') {
    const texto = new Date(`${rango.startDate}T12:00:00Z`).toLocaleDateString('es-ES', {
      month: 'long',
      year: 'numeric',
      timeZone: timezone,
    });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
  const inicio = new Date(`${rango.startDate}T12:00:00Z`);
  const fin = new Date(`${rango.endDate}T12:00:00Z`);
  const opciones = { day: 'numeric', month: 'short', timeZone: timezone };
  return `${inicio.toLocaleDateString('es-ES', opciones)} – ${fin.toLocaleDateString('es-ES', opciones)}`;
};

export const SelectorPeriodo = ({ periodo, fecha, rango, timezone, onCambiar }) => {
  const hoy = hoyEn(timezone);
  const enElFuturo = desplazarFecha(fecha, 1, periodo) > hoy;

  return (
    <div className="pila">
      <div className="periodos" role="tablist">
        {OPCIONES.map((opcion) => (
          <button
            key={opcion.valor}
            type="button"
            role="tab"
            aria-selected={periodo === opcion.valor}
            className={`periodos__opcion ${periodo === opcion.valor ? 'activo' : ''}`}
            onClick={() => onCambiar(opcion.valor, hoy)}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      <div className="navegador-fecha">
        <button
          type="button"
          aria-label="Periodo anterior"
          onClick={() => onCambiar(periodo, desplazarFecha(fecha, -1, periodo))}
        >
          <IconoAtras width="18" height="18" />
        </button>
        <span className="navegador-fecha__etiqueta">{describir(periodo, rango, timezone)}</span>
        <button
          type="button"
          aria-label="Periodo siguiente"
          disabled={enElFuturo}
          onClick={() => onCambiar(periodo, desplazarFecha(fecha, 1, periodo))}
        >
          <IconoAdelante width="18" height="18" />
        </button>
      </div>
    </div>
  );
};

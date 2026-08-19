/**
 * Descarga de los dos ficheros CSV del periodo.
 *
 * La descarga se hace por fetch en lugar de con un enlace directo para poder
 * mostrar un error legible si la sesión ha caducado: un enlace normal
 * descargaría un fichero con el JSON del error dentro.
 */
import { useState } from 'react';
import { consultaRango } from '../api/client.js';
import { Aviso, Tarjeta } from './Basicos.jsx';

const FICHEROS = [
  {
    clave: 'summary',
    ruta: '/api/team/export/summary.csv',
    etiqueta: 'Horas por persona y día',
    descripcion: 'Resumen para revisar o pasar a nómina.',
  },
  {
    clave: 'entries',
    ruta: '/api/team/export/entries.csv',
    etiqueta: 'Registro de fichajes',
    descripcion: 'Todos los fichajes con su origen, incluidos los anulados.',
  },
];

export const Exportaciones = ({ periodo, fecha, rango }) => {
  const [descargando, setDescargando] = useState(null);
  const [error, setError] = useState(null);

  const descargar = async (fichero) => {
    setDescargando(fichero.clave);
    setError(null);
    try {
      const respuesta = await fetch(
        `${fichero.ruta}${consultaRango({ period: periodo, date: fecha })}`,
        { credentials: 'include' },
      );
      if (!respuesta.ok) {
        const datos = await respuesta.json().catch(() => null);
        throw new Error(datos?.error?.message ?? 'No se ha podido generar el fichero.');
      }

      const blob = await respuesta.blob();
      const nombre =
        respuesta.headers.get('content-disposition')?.match(/filename="(.+?)"/)?.[1] ??
        `${fichero.clave}.csv`;

      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setDescargando(null);
    }
  };

  return (
    <Tarjeta className="ancho-completo" titulo="Exportar">
      <p className="tenue" style={{ marginBottom: 14 }}>
        Del {rango.startDate} al {rango.endDate}. Se abren directamente en Excel.
      </p>

      <div className="pila">
        {FICHEROS.map((fichero) => (
          <button
            key={fichero.clave}
            type="button"
            className="boton boton--secundario"
            style={{ justifyContent: 'flex-start', textAlign: 'left', height: 'auto', padding: '12px 16px' }}
            disabled={Boolean(descargando)}
            onClick={() => descargar(fichero)}
          >
            <span>
              <span style={{ display: 'block', fontWeight: 650 }}>
                {descargando === fichero.clave ? 'Generando…' : fichero.etiqueta}
              </span>
              <span className="mini">{fichero.descripcion}</span>
            </span>
          </button>
        ))}
      </div>

      {error ? (
        <div style={{ marginTop: 12 }}>
          <Aviso tipo="error">{error}</Aviso>
        </div>
      ) : null}
    </Tarjeta>
  );
};

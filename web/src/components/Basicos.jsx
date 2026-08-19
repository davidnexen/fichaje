/**
 * Piezas de interfaz reutilizadas por toda la aplicación.
 */

export const Cargando = ({ texto }) => (
  <div className="cargando">
    <div>
      <div className="girador" />
      {texto ? <p className="tenue" style={{ marginTop: 12 }}>{texto}</p> : null}
    </div>
  </div>
);

export const Aviso = ({ tipo = 'info', children }) =>
  children ? <div className={`aviso aviso--${tipo}`}>{children}</div> : null;

export const Vacio = ({ children }) => <p className="vacio">{children}</p>;

export const Tarjeta = ({ titulo, extra, children, className = '' }) => (
  <section className={`tarjeta ${className}`}>
    {titulo ? (
      <header className="tarjeta__titulo">
        <h2>{titulo}</h2>
        {extra}
      </header>
    ) : null}
    {children}
  </section>
);

export const Cifra = ({ valor, etiqueta, tono }) => (
  <div className="cifra">
    <div className={`cifra__valor ${tono ? `cifra__valor--${tono}` : ''}`}>{valor}</div>
    <div className="cifra__etiqueta">{etiqueta}</div>
  </div>
);

/**
 * Panel deslizante inferior: formularios sin salir de la pantalla actual.
 *
 * `etiquetaCerrar` importa: "Cancelar" promete deshacer, así que en un panel
 * que solo muestra el resultado de algo ya hecho hay que decir "Cerrar".
 */
export const Panel = ({ titulo, onCerrar, etiquetaCerrar = 'Cancelar', children }) => (
  <div
    className="panel-fondo"
    role="dialog"
    aria-modal="true"
    aria-label={titulo}
    onClick={onCerrar}
  >
    <div className="panel" onClick={(evento) => evento.stopPropagation()}>
      <div className="entre" style={{ marginBottom: 16 }}>
        <h2>{titulo}</h2>
        <button type="button" className="boton boton--enlace" onClick={onCerrar}>
          {etiquetaCerrar}
        </button>
      </div>
      {children}
    </div>
  </div>
);

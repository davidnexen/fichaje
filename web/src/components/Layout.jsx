/**
 * Estructura común de las pantallas con sesión iniciada: cabecera arriba y
 * navegación abajo, al alcance del pulgar.
 */
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  IconoReloj,
  IconoHistorial,
  IconoIncidencia,
  IconoPerfil,
  IconoEquipo,
  IconoEmpresa,
} from './Iconos.jsx';

/** `soloResponsables` marca las secciones que un empleado no llega a ver. */
const SECCIONES = [
  { ruta: '/', etiqueta: 'Fichar', Icono: IconoReloj, exacta: true },
  { ruta: '/equipo', etiqueta: 'Equipo', Icono: IconoEquipo, soloResponsables: true },
  { ruta: '/historial', etiqueta: 'Historial', Icono: IconoHistorial },
  { ruta: '/incidencias', etiqueta: 'Incidencias', Icono: IconoIncidencia },
  { ruta: '/empresa', etiqueta: 'Empresa', Icono: IconoEmpresa, soloAdmin: true },
  { ruta: '/perfil', etiqueta: 'Perfil', Icono: IconoPerfil },
];

const TITULOS = {
  '/': 'Fichar',
  '/equipo': 'Mi equipo',
  '/historial': 'Mi historial',
  '/incidencias': 'Incidencias',
  '/empresa': 'Empresa',
  '/perfil': 'Mi perfil',
};

export const Layout = ({ incidenciasPendientes = 0 }) => {
  const { usuario, empresa, esResponsable, esAdmin } = useAuth();
  const { pathname } = useLocation();
  const secciones = SECCIONES.filter(
    (seccion) =>
      (esResponsable || !seccion.soloResponsables) && (esAdmin || !seccion.soloAdmin),
  );

  return (
    <div className="app">
      <header className="cabecera">
        <div className="cabecera__titulo">
          <h1>{TITULOS[pathname] ?? 'Fichaje'}</h1>
          <div className="cabecera__subtitulo">
            {usuario.fullName}
            {usuario.team ? ` · ${usuario.team.name}` : ''}
            {empresa ? ` · ${empresa.name}` : ''}
          </div>
        </div>
      </header>

      <main className="contenido">
        <Outlet />
      </main>

      <nav
        className={`nav ${secciones.length > 5 ? 'nav--compacta' : ''}`}
        aria-label="Secciones"
      >
        {secciones.map(({ ruta, etiqueta, Icono, exacta }) => (
          <NavLink
            key={ruta}
            to={ruta}
            end={exacta}
            className={({ isActive }) => `nav__item ${isActive ? 'activo' : ''}`}
          >
            <span style={{ position: 'relative', display: 'grid', placeItems: 'center' }}>
              <Icono />
              {ruta === '/incidencias' && incidenciasPendientes > 0 ? (
                <span className="nav__punto">{incidenciasPendientes}</span>
              ) : null}
            </span>
            {etiqueta}
          </NavLink>
        ))}
      </nav>
    </div>
  );
};

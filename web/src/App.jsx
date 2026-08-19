/**
 * Rutas de la aplicación y guardia de sesión.
 */
import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';
import { Cargando } from './components/Basicos.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ClockPage } from './pages/ClockPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { IncidentsPage } from './pages/IncidentsPage.jsx';
import { TeamPage } from './pages/TeamPage.jsx';
import { CompanyPage } from './pages/CompanyPage.jsx';
import { ProfilePage, CambioContrasena } from './pages/ProfilePage.jsx';
import { api } from './api/client.js';

/** Si la contraseña es temporal, no se puede usar la app hasta cambiarla. */
const PantallaContrasenaObligatoria = () => {
  const { usuario, refrescar, salir } = useAuth();

  return (
    <div className="app">
      <header className="cabecera">
        <div className="cabecera__titulo">
          <h1>Cambia tu contraseña</h1>
          <div className="cabecera__subtitulo">{usuario.fullName}</div>
        </div>
      </header>
      <main className="contenido" style={{ paddingBottom: 24 }}>
        <CambioContrasena obligatorio onHecho={refrescar} />
        <button type="button" className="boton boton--secundario boton--bloque" onClick={salir}>
          Cerrar sesión
        </button>
      </main>
    </div>
  );
};

const Aplicacion = () => {
  const { usuario, sesion, cargando, esResponsable, esAdmin } = useAuth();
  const [pendientes, setPendientes] = useState(0);

  // Contador del distintivo de la pestaña de incidencias.
  const contarPendientes = useCallback(async () => {
    try {
      // Un responsable ve el pendiente de su equipo; un empleado, el suyo.
      const alcance = esResponsable ? 'team' : 'mine';
      const datos = await api.get(`/incidents?scope=${alcance}&status=PENDING`);
      const relevantes = esResponsable
        ? datos.incidents.filter((i) => i.subjectUserId !== usuario?.id)
        : datos.incidents;
      setPendientes(relevantes.length);
    } catch {
      setPendientes(0);
    }
  }, [esResponsable, usuario?.id]);

  useEffect(() => {
    if (usuario) contarPendientes();
  }, [usuario, contarPendientes]);

  if (cargando) return <Cargando texto="Abriendo sesión…" />;

  if (!usuario) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (sesion?.mustChangePassword) return <PantallaContrasenaObligatoria />;

  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout incidenciasPendientes={pendientes} />}>
        <Route path="/" element={<ClockPage />} />
        {esResponsable ? <Route path="/equipo" element={<TeamPage />} /> : null}
        {esAdmin ? <Route path="/empresa" element={<CompanyPage />} /> : null}
        <Route path="/historial" element={<HistoryPage />} />
        <Route path="/incidencias" element={<IncidentsPage onCambio={setPendientes} />} />
        <Route path="/perfil" element={<ProfilePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <Aplicacion />
    </AuthProvider>
  </BrowserRouter>
);

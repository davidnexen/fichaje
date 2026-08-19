/**
 * Edición de un equipo: su nombre y quién lo gestiona.
 *
 * Solo pueden ser responsables de un equipo las personas con rol de manager o
 * administrador; el desplegable no ofrece a nadie más para evitar un intento
 * que el servidor rechazaría de todos modos.
 */
import { useState } from 'react';
import { api } from '../api/client.js';
import { Aviso, Panel } from './Basicos.jsx';

export const GestionEquipo = ({ equipo, usuarios, onCerrar, onGuardado }) => {
  const esAlta = !equipo;
  const [nombre, setNombre] = useState(equipo?.name ?? '');
  const [responsables, setResponsables] = useState(
    () => new Set((equipo?.managers ?? []).map((manager) => manager.id)),
  );
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);

  const candidatos = usuarios.filter(
    (usuario) =>
      usuario.status === 'ACTIVE' &&
      ['MANAGER', 'COMPANY_ADMIN', 'SUPER_ADMIN'].includes(usuario.role),
  );

  const alternar = (id) => {
    setResponsables((actual) => {
      const siguiente = new Set(actual);
      if (siguiente.has(id)) siguiente.delete(id);
      else siguiente.add(id);
      return siguiente;
    });
  };

  const guardar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setGuardando(true);
    try {
      let id = equipo?.id;
      if (esAlta) {
        const datos = await api.post('/admin/teams', { name: nombre.trim() });
        id = datos.team.id;
      } else if (nombre.trim() !== equipo.name) {
        await api.patch(`/admin/teams/${id}`, { name: nombre.trim() });
      }
      await api.put(`/admin/teams/${id}/managers`, { userIds: [...responsables] });
      onGuardado();
    } catch (fallo) {
      setError(fallo.details?.[0]?.message ?? fallo.message);
      setGuardando(false);
    }
  };

  return (
    <Panel titulo={esAlta ? 'Nuevo equipo' : `Editar ${equipo.name}`} onCerrar={onCerrar}>
      <form onSubmit={guardar}>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="nombreEquipo">
            Nombre del equipo
          </label>
          <input
            id="nombreEquipo"
            required
            minLength={2}
            maxLength={60}
            value={nombre}
            onChange={(evento) => setNombre(evento.target.value)}
          />
        </div>

        <div className="campo">
          <span className="campo__etiqueta">Responsables</span>
          {candidatos.length === 0 ? (
            <Aviso tipo="info">
              Todavía no hay nadie con rol de manager o administrador. Cambia el rol de alguien
              desde la pestaña Personas.
            </Aviso>
          ) : (
            <div className="pila" style={{ gap: 10, marginTop: 4 }}>
              {candidatos.map((candidato) => (
                <label key={candidato.id} className="casilla">
                  <input
                    type="checkbox"
                    checked={responsables.has(candidato.id)}
                    onChange={() => alternar(candidato.id)}
                  />
                  <span>
                    {candidato.fullName}
                    <span className="mini" style={{ display: 'block' }}>
                      {candidato.role === 'MANAGER' ? 'Manager' : 'Administrador'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <span className="campo__ayuda">
            Un responsable ve los fichajes y las incidencias de todos los equipos que gestiona.
          </span>
        </div>

        {error ? (
          <div style={{ marginBottom: 14 }}>
            <Aviso tipo="error">{error}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={guardando || nombre.trim().length < 2}
        >
          {guardando ? 'Guardando…' : esAlta ? 'Crear equipo' : 'Guardar cambios'}
        </button>
      </form>
    </Panel>
  );
};

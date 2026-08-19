/**
 * Pantalla de acceso.
 *
 * La casilla "Recordar mi usuario" guarda SOLO el nombre de usuario en este
 * navegador. La contraseña no se guarda nunca, ni aquí ni en ningún sitio.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, leerUsuarioRecordado } from '../context/AuthContext.jsx';
import { Aviso } from '../components/Basicos.jsx';

export const LoginPage = () => {
  const { entrar } = useAuth();
  const navegar = useNavigate();
  const campoContrasena = useRef(null);

  const recordado = leerUsuarioRecordado();
  const [username, setUsername] = useState(recordado);
  const [password, setPassword] = useState('');
  const [recordar, setRecordar] = useState(Boolean(recordado));
  const [error, setError] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Si ya sabemos quién es, el cursor va directo a la contraseña.
  useEffect(() => {
    if (recordado) campoContrasena.current?.focus();
  }, [recordado]);

  const enviar = async (evento) => {
    evento.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await entrar(username.trim(), password, recordar);
      navegar('/', { replace: true });
    } catch (fallo) {
      setError(fallo.message);
      setPassword('');
      campoContrasena.current?.focus();
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="login">
      <div className="login__marca">
        <img src="/icon-192.png" alt="" width="76" height="76" />
        <h1>Fichaje</h1>
        <p>Control horario del equipo</p>
      </div>

      <form onSubmit={enviar} noValidate>
        <div className="campo">
          <label className="campo__etiqueta" htmlFor="username">
            Usuario
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck="false"
            required
            value={username}
            onChange={(evento) => setUsername(evento.target.value)}
            placeholder="nombre.apellido"
          />
        </div>

        <div className="campo">
          <label className="campo__etiqueta" htmlFor="password">
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            ref={campoContrasena}
            value={password}
            onChange={(evento) => setPassword(evento.target.value)}
          />
        </div>

        <label className="casilla" style={{ marginBottom: 20 }}>
          <input
            type="checkbox"
            checked={recordar}
            onChange={(evento) => setRecordar(evento.target.checked)}
          />
          Recordar mi usuario en este dispositivo
        </label>

        {error ? (
          <div style={{ marginBottom: 16 }}>
            <Aviso tipo="error">{error}</Aviso>
          </div>
        ) : null}

        <button
          type="submit"
          className="boton boton--primario boton--bloque"
          disabled={enviando || !username.trim() || !password}
        >
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <p className="mini" style={{ textAlign: 'center', marginTop: 24 }}>
        Solo se guarda tu nombre de usuario en este dispositivo, nunca tu contraseña.
      </p>
    </div>
  );
};

// Sesión: el usuario SOLO se borra cuando el servidor dice de verdad que no hay
// sesión (401 al leer el perfil, o refresh rechazado). Cualquier otro fallo
// (red caída, 502/503, timeout, 500) conserva al usuario que ya estaba: antes un
// solo error al pedir el perfil lo mandaba al login.
import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import * as authApi from '../api/auth';
import { setModoPortal, setSessionExpiredHandler } from '../api/client';

const AuthContext = createContext(null);
const REINTENTO_MS = 5000;

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(true);
  // true = no se pudo leer el perfil por un fallo de conexión/servidor (no por
  // falta de sesión): la UI muestra "reintentar" en vez de mandar al login.
  const [errorConexion, setErrorConexion] = useState(false);
  // Modo de acceso del servidor (off | optional | required) y, si el portal acepta a la persona pero Cartera no, el motivo (403).
  const [modo, setModo] = useState('off');
  const [bloqueo, setBloqueo] = useState(null);
  // true = había una sesión y el servidor la dio por terminada (refresh rechazado): ProtectedRoute muestra "Tu sesión terminó".
  const [sesionTerminada, setSesionTerminada] = useState(false);
  const usuarioRef = useRef(null);
  usuarioRef.current = usuario;

  const cargarPerfil = useCallback(() => {
    return authApi
      .getMe()
      .then((res) => {
        setUsuario(res.data);
        setSesionTerminada(false);
        setBloqueo(null);
        setErrorConexion(false);
      })
      .catch((err) => {
        if (err.status === 401) {
          setUsuario(null);
          setBloqueo(null);
          setErrorConexion(false);
        } else if (err.status === 403) {
          // Sesion del portal valida, pero sin acceso a Cartera o sin usuario en Cartera: se explica en vez de mandar al login.
          setUsuario(null);
          setBloqueo(err.message);
          setErrorConexion(false);
        } else {
          setErrorConexion(true);
        }
      });
  }, []);

  // Primero el modo (decide como se renueva la sesion), luego el perfil. Un servidor sin /auth/modo (version anterior) cuenta como `off`;
  // si el modo no se pudo leer por un fallo de conexion se conserva el que habia y se vuelve a pedir en el reintento (si el servidor
  // estaba caido al abrir la app, reintentar solo el perfil la dejaba en `off` por error).
  const iniciar = useCallback(() => {
    return authApi
      .getModo()
      .then((res) => res.data?.modo ?? 'off')
      .catch((err) => (err.status === 0 || err.status >= 500 ? null : 'off'))
      .then((m) => {
        if (m) {
          setModoPortal(m);
          setModo(m);
        }
        return cargarPerfil();
      });
  }, [cargarPerfil]);

  useEffect(() => {
    iniciar().finally(() => setCargando(false));
  }, [iniciar]);

  // Reintenta solo mientras haya un error de conexión. Sin usuario, la pantalla "No se pudo conectar" (SinConexionArranque)
  // lleva su propia cuenta regresiva y reintenta ella.
  useEffect(() => {
    if (!errorConexion || !usuario) return undefined;
    const id = setInterval(iniciar, REINTENTO_MS);
    return () => clearInterval(id);
  }, [errorConexion, usuario, iniciar]);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      // Sin usuario previo (alguien que aún no entró) no hay sesión que "terminó": va al login sin aviso.
      if (usuarioRef.current) setSesionTerminada(true);
      setUsuario(null);
    });
    return () => setSessionExpiredHandler(null);
  }, []);

  async function login(email, password) {
    const res = await authApi.login(email, password);
    await cargarPerfil();
    return res.data;
  }

  async function logout() {
    // Con el portal activo tambien se cierra la sesion del portal (cierra la de TODAS las apps); si falla no debe impedir salir.
    if (modo !== 'off') await authApi.logoutPortal().catch(() => {});
    try {
      await authApi.logout();
    } catch {
      // Aunque el servidor no responda, el usuario pidió salir.
    }
    setBloqueo(null);
    setSesionTerminada(false);
    // Con el portal activo y detras del gateway la pantalla se abandona navegando al login del portal (UserMenu): borrar `usuario` aqui
    // haria que ProtectedRoute redirigiera antes y con `next`, y la persona volveria a esta app en lugar de a la landing.
    if (modo === 'off' || import.meta.env.BASE_URL === '/') setUsuario(null);
  }

  return (
    <AuthContext.Provider value={{ usuario, cargando, errorConexion, modo, bloqueo, sesionTerminada, setSesionTerminada, login, logout, reintentar: iniciar, refrescarPerfil: cargarPerfil }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}

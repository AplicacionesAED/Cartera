# Estados del sistema (kit del portal)

Implementación de referencia del estándar aprobado "Estados del sistema · estándar del portal" (20 mockups). Bases
Presupuestales es la primera app; Contrataciones, Recursos Humanos, Siger y AED Companion copian esta carpeta.

El kit no depende de la app: el nombre, el logo y la dirección del portal salen de **`src/config/app.js`**
(`NOMBRE_APP`, `LOGO_APP`, `URL_PORTAL`). Los iconos van en SVG en línea (sin `lucide-react`) y los estilos usan los
tokens de la familia con el valor del mockup como respaldo.

## Piezas

| Archivo | Exporta | Para qué |
| --- | --- | --- |
| `PantallaEstado.jsx` | `PantallaEstado`, `ArranqueCarga`, `SinConexionArranque`, `SesionTerminada`, `SinAccesoApp`, `SinUsuarioApp`, `CuentaDesactivada`, `NoPudoValidar`, `ContrasenaPendiente`, `AbrirDesdePortal` | Pantallas completas (fuera del marco): una tarjeta con logo + nombre, ícono 48 px con tono, título, texto y botones de 44 px. |
| `EstadosEnMarco.jsx` | `SinPermiso`, `PaginaNoEncontrada`, `RegistroNoEncontrado`, `ErrorCarga`, `VacioSinDatos`, `VacioSinResultados`, `FilaEstado` | Dentro del marco (menú y encabezado se quedan). `FilaEstado` mete cualquiera en una fila de `<tbody>`. |
| `Carga.jsx` | `CargaPantalla`, `CargaDetalle` | Esqueletos: fallback de Suspense dentro del marco y detalle. El lector de pantalla oye "Cargando…". |
| `ErrorBoundary.jsx` | `ErrorBoundary` | Error al dibujar una pantalla: tarjeta en el marco, Reintentar / Ir al inicio (inicio de la app por el router) y "Ver detalle técnico". Se limpia al cambiar de ruta. |
| `Avisos.jsx` | `AvisosProvider`, `useAvisos()` | Toasts: `exito`/`info` 5 s, `error` 8 s, máx. 3, abajo a la derecha (abajo al centro en el celular), "×" con aria "Cerrar aviso". Atrapa las promesas rechazadas de la API sin `catch` y las muestra como error (ignora 401). |
| `Confirmar.jsx` | `ConfirmarProvider`, `useConfirmar()` | Reemplaza `window.confirm`: `await confirmar({ titulo, texto, boton, tono })` → `true/false`. `tono: 'peligro'` (defecto) u `'normal'`. |
| `SinConexionUso.jsx` | `SinConexionUso` | Franja no bloqueante mientras las peticiones no obtienen respuesta; prueba cada 5 s con `probar` y se va sola. |
| `mensajes.js` | `MENSAJES`, `mensajeDeEstadoHttp`, `tipoBloqueo` | Textos de las peticiones fallidas y lectura de los 403 del portal. |
| `conexion.js` | `reportarConexion`, `useSinConexion` | Estado de conexión que reporta `api/client.js`. |
| `portal.js` | `detrasDelPortal`, `urlPortal`, `urlLoginPortal`, `urlCambiarPasswordPortal`, `rutaActual` | Direcciones del portal (relativas detrás del gateway, `URL_PORTAL` si la app abre por su dominio). |
| `index.js` | todo lo anterior | Importar siempre desde aquí. |

## Textos ({App} = `NOMBRE_APP`)

| Estado | Título | Texto | Botones |
| --- | --- | --- | --- |
| Arranque | — | Cargando {App}… | — |
| Sin conexión al arrancar | No se pudo conectar con el servidor | Tu sesión sigue abierta. Estamos reintentando automáticamente. · "Próximo intento en N s" | Reintentar ahora |
| Sesión terminada | Tu sesión terminó | Vuelve a entrar para seguir donde ibas. | Entrar de nuevo |
| Sin acceso a la app | No puedes entrar a {App} | Tu cuenta del portal no tiene esta aplicación asignada. · Si la necesitas, pide acceso a TI. | Volver al portal / Cerrar sesión |
| Sin usuario en la app | Aún no tienes usuario en {App} | Tienes acceso en el portal, pero falta crear tu usuario en {App}. Pide a un administrador de la app que lo cree. | Volver al portal / Cerrar sesión |
| Cuenta desactivada | Tu cuenta de {App} está desactivada | Un administrador de {App} desactivó tu usuario. Si crees que es un error, pídele que la reactive. | Volver al portal / Cerrar sesión |
| No pudo validar | {App} no pudo validar tu sesión | Tu sesión del portal es válida, pero {App} no pudo verificarla. Intenta de nuevo en unos minutos; si sigue igual, avisa a TI. | Reintentar / Volver al portal |
| Contraseña pendiente | Cambia tu contraseña para continuar | Por seguridad, crea una contraseña nueva en el portal antes de entrar a {App}. | Ir a cambiar contraseña |
| Abrir desde el portal | {App} se abre desde el portal | Entra por portal.aed-it.com para usarla. | Ir al portal |
| Error en una pantalla | Algo salió mal en esta pantalla | Tu sesión sigue abierta. Puedes reintentar o volver al inicio de {App}. | Reintentar / Ir al inicio · Ver detalle técnico |
| Sin permiso | No tienes permiso para ver esta pantalla | Si crees que deberías verla, pide a un administrador de {App} que revise tu rol. | Ir al inicio |
| Página no encontrada | 404 · No encontramos esta página | Puede que el enlace esté mal o que la página ya no exista. | Ir al inicio |
| Registro no encontrado | Este/Esta X no existe o fue eliminado/a | Revisa el enlace o búscalo en la lista. | Volver a X |
| Error al cargar | No se pudo cargar la lista de X. | (mensaje de la petición) | Reintentar |
| Vacío sin datos | Todavía no hay X | Cuando crees uno, aparecerá aquí. | + Nuevo X (si tiene permiso) |
| Vacío sin resultados | Ningún X coincide con estos filtros | Prueba con otro término o quita algún filtro. | Limpiar filtros |
| Franja sin conexión | Sin conexión con el servidor. Reintentando… | — | Reintentar |
| Confirmar | ¿Eliminar …? | Esta acción no se puede deshacer. | Cancelar / Eliminar |

Mensajes de las peticiones (`MENSAJES`): sin conexión "No se pudo conectar con el servidor. Revisa tu conexión e intenta
de nuevo." · tiempo agotado "El servidor tardó demasiado en responder. Intenta de nuevo." · 502/503/504 "El servidor no
está disponible en este momento. Intenta de nuevo en unos segundos." · otro 5xx "El servidor tuvo un problema. Intenta de
nuevo."

## Adoptarlo en otra app

1. **Copiar** `src/components/estados/` completa y `src/config/app.js`; cambiar **solo** `NOMBRE_APP` (y `LOGO_APP` si el
   logo no está en `public/aed-logo.png`). El kit usa `react-router-dom` v6.
2. **`main.jsx`**: envolver la app (dentro de `BrowserRouter`) con `<AvisosProvider><ConfirmarProvider>…</ConfirmarProvider></AvisosProvider>`.
   Quitar el `AvisoErrores` propio si existía (el provider ya atrapa los rechazos no atendidos).
3. **`App.jsx`**: `<ErrorBoundary>` alrededor de todo; `Suspense fallback={<ArranqueCarga />}` fuera del marco; dentro del
   marco, como última ruta, `<Route path="*" element={<PaginaNoEncontrada />} />`.
4. **`api/client.js`**: timeout de 30 s (`TIMEOUT_LARGO_MS` = 120 s para exportar/subir); `reportarConexion(true)` en cada
   respuesta y `false` si no hubo respuesta; rechazar con `Error` de mensaje amable (`MENSAJES`/`mensajeDeEstadoHttp`; un
   5xx nunca muestra el texto del servidor), más `status` (0 sin respuesta) y `details`; refresh con tres resultados
   `ok | invalid | error`: solo `invalid` llama al manejador de sesión vencida, `error` rechaza como sin conexión.
   `invalid` = **cualquier 4xx salvo 408 y 429** (no solo 401/403): fuera del gateway `/portal/api/auth/refresh` responde
   404 y, si eso contara como `error`, la app se quedaría en "No se pudo conectar" para siempre. `error` = sin respuesta,
   tiempo agotado, 408, 429 o 5xx.
5. **`AuthContext`**: estado `sesionTerminada` (se marca en el manejador de sesión vencida **solo si había usuario**) y
   expuesto con `setSesionTerminada`; guardar el mensaje del 403 de `/me` en `bloqueo`; el reintento automático sin
   usuario lo hace `SinConexionArranque` (no duplicarlo en el contexto). El arranque es una función `iniciar` (primero
   `/auth/modo`, luego `/me`) expuesta como **`reintentar`**: el reintento vuelve a leer el modo, porque si el servidor
   estaba caído al abrir la app el modo no se pudo leer y la app se quedaría en `off` por error. Si `/auth/modo` falla
   sin respuesta o con 5xx se conserva el modo que había (y se pide de nuevo en el siguiente intento); otro 4xx (servidor
   sin `/auth/modo`) cuenta como `off`. El reintento con usuario y error de conexión también llama a `iniciar`.
6. **`ProtectedRoute`**: `cargando` → `ArranqueCarga`; sin usuario y error de conexión → `SinConexionArranque` con
   `onReintentar={reintentar}` (no `refrescarPerfil`, que no relee el modo);
   `sesionTerminada` → `SesionTerminada` ("Entrar de nuevo": con portal `urlLoginPortal()`, sin portal `/login` con
   `state.from`); `bloqueo` → `tipoBloqueo()` → `ContrasenaPendiente` / `CuentaDesactivada` / `SinUsuarioApp` /
   `SinAccesoApp`; contraseña
   temporal propia (modo `off`) → `/cambiar-password` en cualquier ruta; sin permiso → `<SinPermiso />` (nunca redirigir
   en silencio).
7. **`LoginPage`**: `ArranqueCarga` mientras decide; `NoPudoValidar` y `AbrirDesdePortal` en lugar de los textos en línea;
   el `next` del login del portal es la página desde la que se llegó (`location.state.from`), no la raíz; con usuario ya
   cargado, volver a esa página.
8. **`AppShell`**: dentro del área de contenido, `<SinConexionUso probar={…petición liviana…} />` y
   `<ErrorBoundary><Suspense fallback={<CargaPantalla />}><Outlet /></Suspense></ErrorBoundary>`; quitar de aquí cualquier
   redirección por contraseña (ya la hace `ProtectedRoute`).

Luego, por pantalla: los detalles distinguen 404/400 (`RegistroNoEncontrado`) de lo demás (`ErrorCarga` con Reintentar) y
cargan con `CargaDetalle`; las listas muestran `ErrorCarga` (no "Todavía no hay…" junto a un error) y los vacíos
`VacioSinDatos` / `VacioSinResultados`; "guardado/eliminado" va con `useAvisos().exito(...)` (los errores de validación se
quedan en línea); los `window.confirm` y los modales de "¿Eliminar…?" pasan a `useConfirmar()`.

Los 403 del portal se reconocen por los textos de `middlewares/auth.js` (iguales en las apps de la familia): "…contraseña
en el portal…" → contraseña pendiente, "Tu cuenta de {App} está desactivada…" o "Tu cuenta está desactivada…" → cuenta
desactivada, "Tienes acceso en el portal…" → sin usuario, el resto → sin acceso. Si una app cambia esos textos, ajustar
`tipoBloqueo` en `mensajes.js`. Hoy solo AED Companion responde el 403 de cuenta desactivada al leer el perfil; los demás
backends buscan solo usuarios activos y una cuenta desactivada cae en "sin usuario" hasta que su `auth.js` lo distinga.

`body` tiene `overflow: hidden` en la familia: las pantallas completas traen su propio scroll (`height: 100dvh`).

## Cambios

- v2 2026-12-03: el reintento del arranque vuelve a leer `/auth/modo` (`reintentar` del `AuthContext`); nueva pantalla
  `CuentaDesactivada` y variante `'desactivada'` de `tipoBloqueo`; el refresh cuenta como `invalid` cualquier 4xx salvo
  408 y 429. Compatible con v1: las exportaciones de antes no cambian.

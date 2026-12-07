# Cookie Defense: Holiday Siege — NERIUM

Versión web preparada para **Firebase Hosting (Spark)**, con autenticación en **Firebase Authentication** y almacenamiento de cuentas, perfiles, progreso y clasificaciones en **Neon PostgreSQL**.

## Arquitectura

- **Firebase Hosting:** publica los archivos estáticos de Vite en `dist/`, en un sitio exclusivo para Cookie Defense.
- **GitHub Actions:** compila y publica automáticamente al recibir cambios en `main`. Las solicitudes de cambio solo compilan y verifican; no publican en producción.
- **Firebase Authentication:** proyecto `vernal-pilot-vbpf3`; gestiona Google y correo/contraseña.
- **Neon Data API:** expone PostgreSQL mediante REST y valida los ID tokens de Firebase usando su JWKS.
- **Neon PostgreSQL:** conserva `users`, `game_profiles` y `leaderboard_scores`. Las políticas RLS restringen las filas privadas al UID autenticado; las vistas públicas solo exponen nombres y clasificación.

No se utiliza Cloudflare ni un servidor Express en producción. Los archivos `worker/`, `wrangler.jsonc` y `server.ts` se conservan como material de desarrollo anterior, pero Firebase Hosting no los ejecuta.

## Configuración única de Firebase Hosting

Proyecto Firebase: `vernal-pilot-vbpf3`.

Site ID propuesto para Cookie Defense: `nerium-cookie-defense-vbpf3`

URL prevista: `https://nerium-cookie-defense-vbpf3.web.app`

El ID todavía debe crearse desde Firebase Console. No se debe desplegar hasta que exista el sitio.

1. Abre Firebase Console → proyecto `vernal-pilot-vbpf3` → Hosting → **Add another site**.
2. Crea el sitio con el ID exacto `nerium-cookie-defense-vbpf3`. Si Firebase informa que no está disponible, elige otro ID y actualiza la asignación del destino `cookie-defense` en `.firebaserc` antes de publicar.
3. En Google Cloud Console → IAM y administración → Cuentas de servicio, crea una cuenta de servicio dedicada para GitHub Actions. Asígnale estos roles en el proyecto:
   - **Firebase Hosting Admin** (`roles/firebasehosting.admin`)
   - **Service Usage API Keys Viewer** (`roles/serviceusage.apiKeysViewer`)
4. Genera una clave JSON para esa cuenta de servicio.
5. En GitHub → repositorio `canaltelegram666-afk/juegosneriumchannel` → Settings → Secrets and variables → Actions → New repository secret, crea:
   - Nombre: `FIREBASE_SERVICE_ACCOUNT_VERNAL_PILOT_VBPF3`
   - Valor: el contenido completo del archivo JSON.

La clave JSON es secreta: no la subas al repositorio ni la pegues en chats, incidencias o archivos del juego. Solo debe guardarse como secreto de GitHub.

## Activar el inicio de sesión en el nuevo dominio

En Firebase Console → Authentication → Settings → Authorized domains, añade `nerium-cookie-defense-vbpf3.web.app`. Mantén también `vernal-pilot-vbpf3.firebaseapp.com` y los dominios que ya utilizas.

La URL nueva ya está incluida en la lista CORS de Neon Data API.

## Publicación automática (sin comandos)

El workflow `.github/workflows/cookie-defense-build.yml` está preparado para:

- Compilar el juego en cada solicitud de cambio (Pull Request).
- Publicar automáticamente en el canal `live` del sitio `cookie-defense` cuando se integren cambios en `main`.
- Permitir un lanzamiento manual desde GitHub → Actions → **Cookie Defense build and deploy** → Run workflow.

Después de completar la configuración única anterior, ejecuta una vez **Run workflow** desde GitHub para la primera publicación. A partir de ahí, cualquier cambio del juego que llegue a `main` se publica automáticamente. No hace falta estar delante del PC.

Si el secreto de GitHub todavía no existe, el workflow compilará el juego, pero omitirá el paso de publicación y mostrará un aviso.

No actualices el proyecto a Blaze ni crees un backend de App Hosting. Esta aplicación usa Firebase Hosting clásico para archivos estáticos.

## Neon

Proyecto: `COOKIE-DEFENSE-HOLIDAY-SIEGE` (`divine-waterfall-23656605`)

- Región: `aws-eu-west-2`
- Rama: `main` (`br-rough-lab-bj9ai98q`)
- Base de datos: `cookie_defense`
- Data API: habilitada con Firebase Authentication como proveedor JWT externo.
- JWKS: `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
- Audience: `vernal-pilot-vbpf3`

La API usa el claim firmado `firebase.sign_in_provider` para seleccionar los roles PostgreSQL `password` y `google.com`. RLS vincula cada fila privada al claim `sub` del ID token mediante `public.current_firebase_uid()`. La tabla de usuarios no se expone públicamente; la vista `public_usernames` solo permite comprobar disponibilidad de nombres y `public_leaderboard` muestra únicamente datos de clasificación.

La URL de Neon Data API es pública y está configurada en `src/utils/apiClient.ts`. No es una contraseña. Las credenciales de Neon no se incluyen en el frontend. No se necesita `DATABASE_URL` ni `SESSION_SECRET`.

## Desarrollo local

```bash
npm install
npm run dev
```

El acceso a Neon desde `localhost:5173` está permitido por la configuración CORS de la Data API.

## Alcance

Se mantiene el juego original: componentes, arte, sonidos, niveles, torres, mejoras, progresión y reglas. El cambio sustituye las rutas del servidor por consultas autenticadas a Neon Data API, sin cambiar las mecánicas ni las pantallas.

# Cookie Defense: Holiday Siege — NERIUM

Versión web preparada para **Firebase Hosting (Spark)**, con autenticación en **Firebase Authentication** y almacenamiento de cuentas, perfiles, progreso y clasificaciones en un proyecto independiente de **Neon PostgreSQL**.

## Arquitectura

- **Firebase Hosting:** publica únicamente los archivos estáticos de Vite en `dist/`. Usa un sitio Hosting independiente para no sobrescribir los demás juegos de NERIUM.
- **Firebase Authentication:** proyecto `vernal-pilot-vbpf3`; gestiona Google y correo/contraseña.
- **Neon Data API:** expone PostgreSQL mediante REST y valida los ID tokens de Firebase usando su JWKS.
- **Neon PostgreSQL:** conserva `users`, `game_profiles` y `leaderboard_scores`. Las políticas RLS restringen las filas privadas al UID autenticado; las vistas públicas solo exponen nombres y clasificación.

No se utiliza Cloudflare ni un servidor Express en producción. Los archivos `worker/`, `wrangler.jsonc` y `server.ts` se conservan como material de desarrollo anterior, pero Firebase Hosting no los ejecuta.

## Firebase Hosting gratuito

Proyecto Firebase: `vernal-pilot-vbpf3`.

Sitio exclusivo de Cookie Defense:
- Site ID: `nerium-cookie-defense-vbpf3`
- URL prevista: `https://nerium-cookie-defense-vbpf3.web.app`

El `firebase.json` apunta a este sitio concreto, no al sitio Hosting predeterminado del proyecto. Así el despliegue no reemplaza el portal ni otros juegos.

Requisitos: Node.js y npm. Desde la carpeta `cookie-defense_-holiday-siege`, con Firebase CLI autenticado:

```bash
npm install
npx firebase-tools login
npm run firebase:site:create
npm run deploy:firebase
```

El comando `firebase:site:create` se ejecuta una sola vez. Si el sitio ya existe, no hace falta volver a crearlo. Si Firebase indica que el ID ya está ocupado por otro proyecto, elige otro Site ID disponible de hasta 30 caracteres y actualiza el campo `site` de `firebase.json` antes de desplegar.

No actualices el proyecto a Blaze ni crees un backend de App Hosting. Firebase Hosting Spark sirve los archivos estáticos dentro de sus cuotas gratuitas.

## Firebase Authentication

En Firebase Console → Authentication → Sign-in method, activa **Google** y **Correo electrónico/contraseña**. El registro con usuario/contraseña usa internamente un correo técnico con el dominio `accounts.cookie-defense.invalid`; no se muestra al jugador ni requiere que tenga un correo real.

Después de crear el sitio, añade `nerium-cookie-defense-vbpf3.web.app` en Authentication → Settings → Authorized domains. Mantén también `vernal-pilot-vbpf3.firebaseapp.com` y los dominios que ya utilizas.

## Neon

Proyecto: `COOKIE-DEFENSE-HOLIDAY-SIEGE` (`divine-waterfall-23656605`)

- Región: `aws-eu-west-2`
- Rama: `main` (`br-rough-lab-bj9ai98q`)
- Base de datos: `cookie_defense`
- Data API: habilitada con Firebase Authentication como proveedor JWT externo.
- JWKS: `https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`
- Audience: `vernal-pilot-vbpf3`

La API usa el claim firmado `firebase.sign_in_provider` para seleccionar los roles PostgreSQL `password` y `google.com`. RLS vincula cada fila privada al claim `sub` del ID token mediante `public.current_firebase_uid()`. La tabla de usuarios no se expone públicamente; la vista `public_usernames` solo permite comprobar disponibilidad de nombres y `public_leaderboard` muestra únicamente datos de clasificación.

La URL de Neon Data API es pública y está configurada en `src/utils/apiClient.ts`. No es una contraseña. Las credenciales de Neon no se incluyen en el frontend. No se necesita `DATABASE_URL`, `SESSION_SECRET`, Firebase Admin SDK ni una cuenta de servicio en Firebase Hosting.

## Desarrollo local

```bash
npm install
npm run dev
```

El acceso a Neon desde `localhost:5173` está permitido por la configuración CORS de la Data API. Para producción, usa el dominio Firebase del sitio exclusivo.

## Alcance

Se mantiene el juego original: componentes, arte, sonidos, niveles, torres, mejoras, progresión y reglas. El cambio sustituye las rutas del servidor por consultas autenticadas a Neon Data API, sin cambiar las mecánicas ni las pantallas.

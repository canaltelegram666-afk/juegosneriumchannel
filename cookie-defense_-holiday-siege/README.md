# Cookie Defense: Holiday Siege — NERIUM

Versión web del juego preparada para alojarse gratis en **Cloudflare Workers + Workers Static Assets**, con persistencia en su propio proyecto **Neon PostgreSQL** y autenticación de Google mediante el proyecto Firebase Spark ya existente.

## Arquitectura

- **Cloudflare Worker:** `nerium-cookie-defense` sirve el frontend Vite y las rutas `/api/*`.
- **Neon:** proyecto independiente `COOKIE-DEFENSE-HOLIDAY-SIEGE`, base de datos `cookie_defense`.
- **Firebase Authentication:** conserva el proyecto `vernal-pilot-vbpf3` para el inicio de sesión con Google y usuario/contraseña.
- **Neon:** guarda los perfiles, el progreso y las puntuaciones. Firebase gestiona las credenciales de acceso.

El Worker utiliza el endpoint de Firebase Identity Toolkit para validar los ID tokens. No necesita Firebase Admin SDK ni una cuenta de servicio de Google.

## Preparación de secretos

En Cloudflare, en el Worker `nerium-cookie-defense`, configura este secreto:

- `DATABASE_URL`: cadena de conexión del rol `cookie_defense_app` de Neon.

`FIREBASE_API_KEY` y `FIREBASE_PROJECT_ID` son variables públicas de configuración y están definidas en `wrangler.jsonc`, a partir del `firebase-applet-config.json` original. Firebase Authentication gestiona las sesiones y valida los tokens; por eso esta versión no necesita `SESSION_SECRET` ni una clave privada de Firebase Admin.

Para desarrollo local, crea `.dev.vars` a partir de `.dev.vars.example`. No subas `.dev.vars` al repositorio.

## Desarrollo y despliegue

Requisitos: Node.js 22 y npm.

```bash
npm install
npm run dev
```

Compilar el frontend y validar el Worker:

```bash
npm run build
npm run check:worker
```

Desplegar:

```bash
npm run deploy
```

El despliegue requiere que Wrangler esté autenticado en la cuenta Cloudflare y que `DATABASE_URL` esté configurada. En Cloudflare Workers Builds usa `npm run build` como Build command y `npm run deploy` como Deploy command.

## Firebase Authentication

En el proyecto Spark `vernal-pilot-vbpf3`, habilita los proveedores **Google** y **Correo electrónico/contraseña** en Authentication → Sign-in method. El juego conserva el acceso Google y permite que el campo de usuario/contraseña use Firebase Auth con un correo interno técnico `usuario@accounts.cookie-defense.invalid` (no se muestra al jugador ni requiere correo real).

Tras el primer despliegue, copia el dominio `*.workers.dev` asignado al Worker y añádelo en Firebase Console → Authentication → Settings → Authorized domains. Mantén el dominio `vernal-pilot-vbpf3.firebaseapp.com` y los dominios que ya utilizas.

## Base de datos

Las tablas `users`, `game_profiles` y `leaderboard_scores` ya están creadas en Neon. El Worker no ejecuta migraciones automáticas en producción.

## Alcance del cambio

Se mantiene el frontend del ZIP original: componentes, arte, sonidos, niveles, torres, mejoras, progresión y reglas del juego. El cambio sustituye el servidor Express/Node por un Worker compatible con Cloudflare y conecta las mismas rutas HTTP que consume `src/utils/apiClient.ts`.

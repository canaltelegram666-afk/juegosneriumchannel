# Publicación de NERIUM Games en GitHub Pages

## URL prevista

`https://canaltelegram666-afk.github.io/juegosneriumchannel/`

Rutas:

- `/` — menú NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

## Activación inicial

1. Fusiona la rama de migración en `main`.
2. En el repositorio de GitHub, abre **Settings → Pages**.
3. En **Build and deployment**, selecciona **GitHub Actions** como fuente.
4. El workflow `.github/workflows/deploy-pages.yml` publicará el sitio en cada push a `main`.

## API de Cookie Defense

La web estática se comunica con el Worker:

`https://cookie-defense-api.canaltelegram666.workers.dev`

Antes de probar el registro o el inicio de sesión, añade en Cloudflare los secretos `DATABASE_URL` y `SESSION_SECRET`, siguiendo `cloudflare/cookie-defense-api/README.md`.

Las credenciales de Neon no se incluyen en el código ni en GitHub.

## Nota sobre el alojamiento

GitHub Pages sirve los archivos estáticos. No ejecuta `server.ts`, funciones de Netlify ni código de servidor. El registro, las sesiones, los perfiles y las clasificaciones se procesan en Cloudflare Worker; los datos se guardan en Neon.

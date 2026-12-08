# Publicación de NERIUM Games en GitHub Pages

## URL prevista

`https://canaltelegram666-afk.github.io/juegosneriumchannel/`

Rutas:

- `/` — menú NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

## Fuente de NERIUM

La versión maestra es el contenido de `firebase-site` del ZIP V6 original. Para no reconstruir ni sustituir sus funciones, el workflow lo extrae desde:

`migration-source/nerium-v6.tar.xz`

El script `scripts/build-pages.mjs` conserva los HTML y el helper compartido del ZIP y solo cambia los enlaces de regreso al menú para que funcionen bajo el subdirectorio de GitHub Pages.

## Activación

1. Fusiona la rama de migración en `main` después de que pasen las comprobaciones.
2. En **Settings → Pages**, selecciona **GitHub Actions** como fuente.
3. El workflow publicará el sitio en cada push a `main`.

## Datos y autenticación

- GitHub Pages solo sirve archivos estáticos.
- Flor y Dragón siguen llamando a sus Workers originales de Cloudflare. No se cambian sus endpoints, secretos ni bases de datos.
- Cookie Defense se sirve desde `/cookie-defense/` y llama a `cookie-defense-api.canaltelegram666.workers.dev`.
- El progreso y las cuentas de Cookie Defense se guardan en Neon mediante ese Worker. Google/Firebase se conserva únicamente como proveedor de inicio de sesión si el jugador elige Google; no se usa Firebase Hosting.
- Las credenciales privadas no se incluyen en el repositorio.

Antes de probar el registro de Cookie Defense, configura en Cloudflare los secretos `DATABASE_URL` y `SESSION_SECRET` para el Worker.

# Publicación de NERIUM Games en GitHub Pages

## URL prevista

`https://canaltelegram666-afk.github.io/juegosneriumchannel/`

Rutas:

- `/` — menú NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

## Fuente de NERIUM

La versión maestra es el contenido de `firebase-site` del ZIP V6 original. Debe estar en el repositorio en:

`migration-source/NERIUM-GAMES-FLOR-LOGIN-TAB-FIX-V6.zip`

El script `scripts/build-pages.mjs` extrae ese ZIP sin reconstruir sus juegos ni el helper compartido. Solo adapta los enlaces de regreso al menú para que funcionen bajo el subdirectorio de GitHub Pages.

## Activación

1. Sube el ZIP V6 original a la ruta indicada en **Fuente de NERIUM**.
2. Espera a que pasen las comprobaciones del PR y fusiona la rama en `main`.
3. En **Settings → Pages**, selecciona **GitHub Actions** como fuente.
4. El workflow publicará el sitio en cada push a `main`.

## Datos y autenticación

- GitHub Pages solo sirve archivos estáticos.
- Flor y Dragón siguen llamando a sus Workers originales de Cloudflare. No se cambian sus endpoints, secretos ni bases de datos.
- Cookie Defense se sirve desde `/cookie-defense/` y llama a `cookie-defense-api.canaltelegram666.workers.dev`.
- El progreso y las cuentas de Cookie Defense se guardan en Neon mediante ese Worker. Google/Firebase se conserva únicamente como proveedor de inicio de sesión si el jugador elige Google; no se usa Firebase Hosting.
- Las credenciales privadas no se incluyen en el repositorio.

Antes de probar el registro de Cookie Defense, configura en Cloudflare los secretos `DATABASE_URL` y `SESSION_SECRET` para el Worker.

# Publicación de NERIUM Games en GitHub Pages

## URL prevista

`https://canaltelegram666-afk.github.io/juegosneriumchannel/`

Rutas:

- `/` — menú NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

## Fuente de NERIUM

La fuente maestra V6 se tomó del ZIP original disponible en los archivos del proyecto. Su carpeta `firebase-site` se conserva en `migration-source/nerium-v6-01.b64` a `nerium-v6-10.b64` como fragmentos Base64 del archivo comprimido.

El script `scripts/build-pages.mjs` reconstruye y extrae esa fuente durante el workflow. No vuelve a crear los juegos desde cero. Solo adapta los dos enlaces de regreso al menú para el subdirectorio de GitHub Pages.

## Activación

1. Espera a que pasen todas las comprobaciones del PR.
2. Fusiona la rama en `main`.
3. En **Settings → Pages**, selecciona **GitHub Actions** como fuente.
4. El workflow publicará el sitio en cada push a `main`.

## Datos y autenticación

- GitHub Pages solo sirve archivos estáticos.
- Flor y Dragón siguen llamando a sus Workers originales de Cloudflare. No se cambian sus endpoints, secretos ni bases de datos.
- Cookie Defense se sirve desde `/cookie-defense/` y llama a `cookie-defense-api.canaltelegram666.workers.dev`.
- El progreso y las cuentas de Cookie Defense se guardan en Neon mediante ese Worker. Google/Firebase se conserva únicamente como proveedor de inicio de sesión si el jugador elige Google; no se usa Firebase Hosting.
- Las credenciales privadas no se incluyen en el repositorio.

Los secretos `DATABASE_URL` y `SESSION_SECRET` de Cookie Defense ya están configurados directamente en Cloudflare.

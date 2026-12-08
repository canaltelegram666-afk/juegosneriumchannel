# Publicación de NERIUM Games en GitHub Pages

## URL pública prevista

`https://canaltelegram666-afk.github.io/nerium-games-public/`

Rutas:

- `/` — menú NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

## Separación de repositorios

- `juegosneriumchannel` permanece privado y conserva el código fuente, los ZIP originales y las versiones de trabajo.
- `nerium-games-public` es público y aloja únicamente el workflow de publicación. El sitio compilado se entrega a GitHub Pages como artefacto de Actions; no se copia el código fuente al repositorio público.

## Fuente de NERIUM

La fuente maestra V6 se tomó del ZIP original disponible en los archivos del proyecto. Su carpeta `firebase-site` se conserva en `migration-source/nerium-v6-01.b64` a `nerium-v6-10.b64` como fragmentos Base64 del archivo comprimido.

El script `scripts/build-pages.mjs` reconstruye y extrae esa fuente durante el workflow. No vuelve a crear los juegos desde cero. Solo adapta los dos enlaces de regreso al menú para el subdirectorio de GitHub Pages.

Cookie Defense se compila desde el ZIP original. La salida de Vite utiliza la base pública `/nerium-games-public/cookie-defense/`.

## Configuración única del repositorio público

1. En `nerium-games-public`, abre **Settings → Pages**.
2. En **Build and deployment → Source**, selecciona **GitHub Actions**.
3. Crea un fine-grained personal access token de GitHub con acceso únicamente al repositorio privado `juegosneriumchannel` y permiso **Contents: Read-only**.
4. En `nerium-games-public`, abre **Settings → Secrets and variables → Actions → New repository secret**.
5. Guarda el token con este nombre exacto: `NERIUM_SOURCE_TOKEN`.

El token solo permite al workflow público leer el repositorio privado. No se incluye en el código ni en el sitio publicado. No lo compartas en archivos ni mensajes.

## Publicación y actualizaciones

El workflow de `nerium-games-public`:

- Lee la fuente privada en la rama `github-pages-migration` mientras el PR #10 siga sin fusionar.
- Instala y comprueba Cookie Defense.
- Ensambla NERIUM V6 y Cookie Defense.
- Publica el sitio mediante GitHub Pages.
- Se puede ejecutar manualmente desde **Actions → Publish NERIUM Games → Run workflow** y también se programa una comprobación cada hora.

Cuando el PR #10 se fusione en el repositorio privado, se cambiará el workflow público para leer `main`. El workflow del repositorio privado solo valida la compilación; no intenta publicar Pages desde el repositorio privado.

## Datos y autenticación

- GitHub Pages sirve los archivos estáticos del juego.
- Flor y Dragón siguen llamando a sus Workers originales de Cloudflare. No se cambian sus endpoints, secretos ni bases de datos.
- Cookie Defense se sirve desde `/cookie-defense/` y llama a `https://cookie-defense-api.canaltelegram666.workers.dev`.
- El progreso, los perfiles y las cuentas de usuario/contraseña se guardan en Neon mediante ese Worker. Las contraseñas se guardan como hashes, nunca en texto legible.
- El inicio de sesión con Google sigue usando Firebase Authentication, si el jugador elige esa opción. Firebase Hosting no se utiliza.
- Para Google Sign-In, el dominio `canaltelegram666-afk.github.io` debe estar autorizado en Firebase Authentication.

Los secretos `DATABASE_URL` y `SESSION_SECRET` de Cookie Defense se configuran exclusivamente en Cloudflare. No los añadas a GitHub ni a la web.

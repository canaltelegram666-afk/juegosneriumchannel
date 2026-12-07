# Cookie Defense: Holiday Siege — NERIUM

## Despliegue

El juego se publica como sitio estático dentro de GitHub Pages, en:

`https://canaltelegram666-afk.github.io/juegosneriumchannel/cookie-defense/`

La aplicación React/Vite se compila durante GitHub Actions. El navegador no recibe credenciales de Neon.

## Arquitectura

- **GitHub Pages:** sirve la web estática de NERIUM y Cookie Defense.
- **Cloudflare Worker (`cookie-defense-api`):** API de registro, inicio de sesión, perfiles y clasificaciones.
- **Neon PostgreSQL:** almacena cuentas, hashes de contraseñas, progreso y puntuaciones.
- **Sesión:** token firmado por el Worker y guardado en `sessionStorage`; sobrevive a recargas de la pestaña y se elimina al cerrar la pestaña o cerrar sesión.
- **Contraseñas:** PBKDF2-SHA-256 con salt aleatorio. Nunca se guardan en texto legible.

## Endpoints

- `GET /health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/profile`
- `PUT /api/profile`
- `GET /api/leaderboard`
- `POST /api/leaderboard`

## Secretos del Worker

Configurar exclusivamente como secretos de Cloudflare:

- `DATABASE_URL`: conexión de Neon a la base `cookie_defense`.
- `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres.

No añadas estos valores al repositorio ni a variables `VITE_*`.

## GitHub Pages

El workflow `.github/workflows/deploy-pages.yml` compila Cookie Defense y publica en un mismo sitio:

- `/` — menú de NERIUM
- `/flor/` — Flor de la Muerte
- `/mascota/` — Dragón del Grupo
- `/cookie-defense/` — Cookie Defense

La primera vez, en GitHub abre **Settings → Pages** y selecciona **GitHub Actions** como fuente de publicación. Después, cada push a `main` publica el sitio automáticamente.

## Desarrollo local

Desde esta carpeta:

- `npm install`
- `npm run lint`
- `npm run build`
- `npm run dev`

En local, la aplicación utiliza el Worker configurado en `VITE_API_BASE_URL` o la URL de producción por defecto. El Worker permite también el origen local `http://localhost:5173`.

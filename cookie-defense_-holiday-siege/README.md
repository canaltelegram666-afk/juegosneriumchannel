# Cookie Defense — NERIUM

## Arquitectura vigente

- **Frontend:** React + Vite, compilado y publicado en GitHub Pages.
- **Dirección pública:** `https://canaltelegram666-afk.github.io/nerium-games-public/cookie-defense/`
- **API:** Cloudflare Worker `cookie-defense-api` en `https://cookie-defense-api.canaltelegram666.workers.dev`.
- **Base de datos:** Neon PostgreSQL.
- **Autenticación:** nombre de usuario y contraseña; la API emite sesiones Bearer firmadas. El navegador no recibe la cadena de conexión de Neon.

El frontend llama a la API mediante `src/utils/apiClient.ts`. El Worker activo se mantiene en `cloudflare/cookie-defense-api/src/index.js`, con su configuración en `cloudflare/cookie-defense-api/wrangler.jsonc`.

## Secretos del Worker

Configurados directamente en Cloudflare:
- `DATABASE_URL`
- `SESSION_SECRET`
- `SESSION_SECRET_V2`

No se deben guardar estos valores en GitHub, en archivos `.env` ni en variables `VITE_*`.

## Desarrollo y validación

Frontend:

```bash
npm install
npm run lint
npm run build
```

API:

```bash
cd cloudflare/cookie-defense-api
npm install
npm run build
```

`npm run build` valida el empaquetado del Worker con Wrangler sin publicarlo. Para un despliegue intencionado, utilizar `npm run deploy` desde esa misma carpeta, con Wrangler autenticado en la cuenta de producción.

## Publicación

El workflow del repositorio público `nerium-games-public` obtiene esta fuente desde `main`, compila Cookie Defense y publica el resultado en GitHub Pages. El Worker API se despliega de forma independiente en Cloudflare. Neon conserva cuentas, perfiles, puntuaciones e historial.

No hay un segundo backend local para este juego: la API vigente es el Worker de Cloudflare.

# Cookie Defense API — Cloudflare Worker

Código fuente del Worker desplegado como `cookie-defense-api`.

- Entrada: `src/index.js`
- Configuración: `wrangler.jsonc`
- URL de producción: `https://cookie-defense-api.canaltelegram666.workers.dev`
- Base de datos: Neon PostgreSQL

Secretos existentes en Cloudflare:
- `DATABASE_URL`
- `SESSION_SECRET`
- `SESSION_SECRET_V2`

La configuración utiliza `keep_vars: true` para conservar las variables y secretos ya configurados al publicar desde Wrangler.

Validar sin publicar: `npm install && npm run build`.

Desplegar únicamente de forma intencionada: `npm run deploy`, con Wrangler autenticado en la cuenta de producción.

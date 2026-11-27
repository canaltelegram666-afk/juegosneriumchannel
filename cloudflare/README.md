# NERIUM Community + Juegos — Cloudflare Workers

El repositorio queda organizado en **tres Workers independientes**:

| Worker | Carpeta | Responsabilidad |
|---|---|---|
| `nerium-community` | `cloudflare/nerium-community` | Bot de Telegram, comandos comunitarios, búsquedas, GamsGo, reenvío de publicaciones y cron de álbumes |
| `nerium-flor` | `cloudflare/nerium-flor` | Flor de la Muerte: interfaz, autenticación Telegram, riego, perfil y notificaciones |
| `nerium-mascota` (hostname legacy) | `cloudflare/nerium-dragon` | Dragón del Grupo: interfaz, membresía, acciones, puntos, minijuegos, ranking y notificaciones |

## Separación aplicada

- Community ya no tiene acceso a las tablas ni funciones de los juegos.
- Flor solo permite las funciones `flor_*` necesarias y la tabla `flor_users`.
- Dragón solo permite las funciones de puntos/acciones y las tablas `pet_users`, `pet_total` y `pet_minigame_best`.
- Flor y Dragón no llaman a un Worker API compartido ni usan Service Bindings entre sí.
- Cada juego sirve su propia página y API.
- El bot Community muestra botones independientes para abrir Flor de la Muerte y Dragón del Grupo. El Worker del Dragón conserva temporalmente el hostname `nerium-mascota` para reutilizar de forma segura el secreto Telegram ya existente; el nombre visible del juego y su código ya son Dragón del Grupo.

Los nombres históricos de tablas y funciones de Neon (`flor_users`, `pet_users`, `do_action`, etc.) se mantienen deliberadamente para conservar los datos existentes. No se ha ejecutado ninguna migración ni se han modificado registros de Neon.

## Secretos de Cloudflare

### Community
Secreto `DATABASE_URL`; secreto ya existente `TG_TOKEN`; `CRON_SECRET` para el endpoint del cron. Las variables `TG_GROUP`, `TG_SOURCE_CHANNEL` y `TG_FORWARD_ENABLED` están definidas en Wrangler. Para el comando GamsGo `/codigo` también hacen falta `GAMSGO_VIEW_ID` y `GAMSGO_SUBSCRIPTION_ID`.

### Flor de la Muerte
Secreto `DATABASE_URL`; secreto ya existente `TG_TOKEN` y `CRON_SECRET`. `TG_CANAL` está definido en Wrangler.

### Dragón del Grupo
Secreto `DATABASE_URL`; secreto ya existente `TG_TOKEN`. `TG_GROUP` está definido en Wrangler. `CRON_SECRET` solo hace falta si se activa el endpoint de recordatorios.

Usar el rol de Neon `community_app` con privilegios mínimos sobre el esquema `community`. El secreto `DATABASE_URL` debe añadirse en Cloudflare para cada Worker; no se almacena en GitHub. Los allowlists de tablas y funciones del código limitan el acceso de cada Worker a su propio juego o a las funciones comunitarias.

## Construcción y validación

Cada carpeta dispone de su propio `package.json` y `wrangler.jsonc`. El workflow ejecuta por separado instalación de dependencias, comprobación de sintaxis y `wrangler deploy --dry-run`. El dry-run valida el empaquetado, no sustituye una prueba de runtime con secretos configurados.

## Código Vercel histórico\n\nLas rutas raíz `api/`, `flor/` y `mascota/` se conservan como respaldo histórico de Vercel. No son importadas ni utilizadas por los tres Workers Cloudflare; la separación activa está exclusivamente en `cloudflare/nerium-community`, `cloudflare/nerium-flor` y `cloudflare/nerium-dragon`.\n\n## Workers antiguos

El script Cloudflare `nerium-game` se considera **legacy** y queda fuera del código y del workflow. El script `nerium-mascota` se reutiliza temporalmente como runtime del Dragón para no perder su secreto Telegram; el código fuente vive únicamente en `cloudflare/nerium-dragon`. No debe renombrarse ni eliminarse hasta completar el traspaso del secreto y verificar el nuevo hostname.

## Migración y seguridad

- No se cambia el webhook de Telegram ni se realiza un cambio de dominio en esta fase.
- No se modifica la rama `main` ni el despliegue de producción de Vercel.
- La validación se realiza en la rama `cloudflare/preview-verify-2026-11-27`.
- No se guardan tokens ni contraseñas en GitHub.

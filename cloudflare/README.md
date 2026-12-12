# NERIUM Community + Juegos — Cloudflare Workers

El runtime de NERIUM está organizado en tres Workers independientes:

| Worker | Carpeta | Responsabilidad |
|---|---|---|
| `nerium-community` | `cloudflare/nerium-community` | Bot de Telegram, comandos comunitarios, búsquedas, GamsGo, reenvío de publicaciones y cron de álbumes |
| `nerium-flor` | `cloudflare/nerium-flor` | Flor de la Muerte: interfaz, autenticación, riego, perfil y notificaciones |
| `nerium-dragon` | `cloudflare/nerium-dragon` | Dragón del Grupo: interfaz, cuentas, puntos, minijuegos, ranking, duelos y notificaciones |

## Separación

- Community no accede a las tablas ni funciones privadas de los juegos.
- Flor y Dragón utilizan sus propios Workers y sus permisos mínimos en Neon.
- Cada Worker sirve su propia API; los secretos no se almacenan en GitHub.
- Los nombres históricos de tablas y funciones de Neon se mantienen para conservar los datos existentes.

## Secretos de Cloudflare

### Community
Secreto `DATABASE_URL`; secreto existente `TG_TOKEN`; `CRON_SECRET` para el endpoint del cron. Las variables `TG_GROUP`, `TG_SOURCE_CHANNEL` y `TG_FORWARD_ENABLED` están definidas en Wrangler. Para GamsGo también se necesitan `GAMSGO_VIEW_ID` y `GAMSGO_SUBSCRIPTION_ID`.

### Flor de la Muerte
Secretos `DATABASE_URL` y `TG_TOKEN`; `CRON_SECRET` si se activa el endpoint de recordatorios. `TG_CANAL` se configura en Wrangler.

### Dragón del Grupo
Secretos `DATABASE_URL` y `TG_TOKEN`; `TG_GROUP` se configura en Wrangler. `CRON_SECRET` solo es necesario si se activa el endpoint de recordatorios.

Usar el rol de Neon `community_app` con privilegios mínimos sobre el esquema `community`. Cada Worker tiene sus propias listas permitidas de tablas y funciones.

## Construcción y publicación

- La rama única de trabajo es `main`.
- El repositorio público `nerium-games-public` publica el portal mediante GitHub Pages.
- GitHub Actions obtiene la fuente desde `main`, compila GameBoost Dragon y Cookie Defense y publica el portal.
- La carpeta raíz `flor/` se conserva porque el workflow actual la copia a la publicación.
- GameBoost Dragon se construye desde `dragon-gameboost/`; la antigua página raíz `mascota/` ya no forma parte del proyecto.

## Limpieza de proveedores antiguos

Se han eliminado del código fuente las rutas y configuraciones obsoletas de Vercel y Firebase: `vercel.json`, la antigua carpeta `api/`, la copia antigua `mascota/`, `firebase-hosting/`, su documentación y las redirecciones al antiguo dominio Firebase. No forman parte del despliegue actual de GitHub Pages ni de los Workers Cloudflare.

## Workers antiguos

Los scripts Cloudflare `nerium-game` y `nerium-mascota` son servicios legacy de la cuenta y no forman parte del código fuente ni del workflow actual. El Worker vigente del Dragón es `nerium-dragon`. No se han eliminado Workers ni datos de Neon en esta limpieza.

## Seguridad

No se guardan tokens, contraseñas ni claves de base de datos en GitHub. Las credenciales de producción permanecen en los secretos de Cloudflare.

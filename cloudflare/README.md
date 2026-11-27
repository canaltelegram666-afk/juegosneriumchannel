# NERIUM Community + Juegos — Cloudflare Workers

El repositorio queda organizado en **tres Workers independientes**:

| Worker | Carpeta | Responsabilidad |
|---|---|---|
| `nerium-community` | `cloudflare/nerium-community` | Bot de Telegram, comandos comunitarios, búsquedas, GamsGo, reenvío de publicaciones y cron de álbumes |
| `nerium-flor` | `cloudflare/nerium-flor` | Flor de la Muerte: interfaz, autenticación Telegram, riego, perfil y notificaciones |
| `nerium-dragon` | `cloudflare/nerium-dragon` | Dragón del Grupo: interfaz, membresía, acciones, puntos, minijuegos, ranking y notificaciones |

## Separación aplicada

- Community ya no tiene acceso a las tablas ni funciones de los juegos.
- Flor solo permite las funciones `flor_*` necesarias y la tabla `flor_users`.
- Dragón solo permite las funciones de puntos/acciones y las tablas `pet_users`, `pet_total` y `pet_minigame_best`.
- Flor y Dragón no llaman a un Worker API compartido ni usan Service Bindings entre sí.
- Cada juego sirve su propia página y API.
- El bot Community muestra botones independientes para abrir Flor de la Muerte y Dragón del Grupo.

Los nombres históricos de tablas y funciones de Neon (`flor_users`, `pet_users`, `do_action`, etc.) se mantienen deliberadamente para conservar los datos existentes. No se ha ejecutado ninguna migración ni se han modificado registros de Neon.

## Secretos de Cloudflare

### Community
`DATABASE_URL`, `TG_TOKEN`, `TG_GROUP`, `TG_SOURCE_CHANNEL`, `CRON_SECRET`, `GAMSGO_VIEW_ID`, `GAMSGO_SUBSCRIPTION_ID`, `GAMSGO_TOPIC_ID`; variable normal `TG_FORWARD_ENABLED`.

### Flor de la Muerte
`DATABASE_URL`, `TG_TOKEN`, `TG_CANAL`, `CRON_SECRET`.

### Dragón del Grupo
`DATABASE_URL`, `TG_TOKEN`, `TG_GROUP`, `CRON_SECRET`.

Usar el rol de Neon con privilegios mínimos sobre el esquema `community`. Los allowlists de tablas y funciones del código limitan el acceso de cada Worker a su propio juego o a las funciones comunitarias.

## Construcción y validación

Cada carpeta dispone de su propio `package.json` y `wrangler.jsonc`. El workflow ejecuta por separado instalación de dependencias, comprobación de sintaxis y `wrangler deploy --dry-run`. El dry-run valida el empaquetado, no sustituye una prueba de runtime con secretos configurados.

## Workers antiguos

Los scripts Cloudflare `nerium-game` y `nerium-mascota` se consideran **legacy**. Se conservan en la cuenta de Cloudflare como posible rollback, pero ya no forman parte del código fuente ni del workflow de los tres Workers nuevos. No deben eliminarse hasta que Flor y Dragón estén desplegados, tengan sus secretos configurados y superen las pruebas de producción.

## Migración y seguridad

- No se cambia el webhook de Telegram ni se realiza un cambio de dominio en esta fase.
- No se modifica la rama `main` ni el despliegue de producción de Vercel.
- La validación se realiza en la rama `cloudflare/preview-verify-2026-11-27`.
- No se guardan tokens ni contraseñas en GitHub.

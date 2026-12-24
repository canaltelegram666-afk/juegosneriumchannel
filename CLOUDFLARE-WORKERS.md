# Cloudflare Workers del proyecto

Este repositorio mantiene el código fuente de tres Workers de la cuenta Cloudflare:

| Worker | Código fuente | Responsabilidad |
|---|---|---|
| `cookie-defense-api` | `cloudflare/cookie-defense-api` | API de Cookie Defense |
| `nerium-dragon` | `cloudflare/nerium-dragon` | Backend de Dragón del Grupo |
| `nerium-flor` | `cloudflare/nerium-flor` | Backend de Flor de la Muerte |

## Worker pendiente de asignación

La metadata actual de Cloudflare para `game-strategist-api` declara como repositorio de origen `canaltelegram666-afk/STRATEGIST-SUPERCARD`. Ese repositorio no aparece entre los repositorios accesibles de esta conexión de GitHub, y no se encontró su código fuente aquí. Por seguridad, no se modifica esa asociación ni se despliega desde este repositorio hasta verificar el origen correcto.

## Desarrollo y despliegue

Cada uno de los tres Workers listados tiene su propio `package.json` y `wrangler.jsonc`. El workflow `.github/workflows/cloudflare-workers.yml` valida los tres Workers en cambios de código y permite un despliegue manual selectivo. Los pushes no despliegan producción automáticamente.

El Worker `nerium-dragon` utiliza el Service Binding `COMMUNITY`, que apunta al Worker independiente `nerium-community`. No se debe sustituir ni duplicar ese servicio.

Los secretos y credenciales permanecen en Cloudflare y/o en GitHub Actions Secrets. Nunca deben guardarse en archivos versionados. El despliegue conserva las variables existentes mediante la configuración Wrangler `keep_vars`.

## Publicación web

El portal público continúa publicándose mediante el flujo existente hacia `nerium-games-public`. Los sitios estáticos y los Workers son despliegues separados.

# Cloudflare Workers del proyecto

Este repositorio conserva únicamente el código fuente del Worker del juego Dragón:

| Worker | Código fuente | Responsabilidad |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y tareas programadas del juego Dragón |

## Integración con NERIUM COMMUNITY

Dragon y Community tienen repositorios y despliegues independientes. Dragon ya no declara un Service Binding de Cloudflare hacia Community. Cuando necesita compartir un logro, utiliza la API HTTP pública de Community (`/api/internal/dragon-achievement`).

Esta comunicación es una integración entre servicios, no una dependencia de código ni de despliegue: cada repositorio se valida y despliega por separado.

**Pendiente de aislamiento completo de datos:** el backend Dragon todavía consulta y actualiza tablas del esquema PostgreSQL `community` (por ejemplo, `dragon_accounts`, `dragon_game_states` y `dragon_inbox_items`). No se debe eliminar ni renombrar ese esquema hasta migrar los datos, permisos y consultas a un esquema/base de datos propiedad de Dragon y verificarlo en producción.

## Desarrollo y despliegue

El workflow `.github/workflows/cloudflare-workers.yml` valida `nerium-dragon` en los cambios relevantes y permite su despliegue manual. Los pushes no despliegan producción automáticamente.

Los secretos y credenciales permanecen en Cloudflare y GitHub Actions Secrets. Nunca deben guardarse en archivos versionados.

## Publicación web

El portal de juegos y el frontend de Dragon se publican desde este repositorio mediante sus configuraciones de despliegue. El backend del juego es el Worker `nerium-dragon`.

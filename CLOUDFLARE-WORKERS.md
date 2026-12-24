# Cloudflare Workers del proyecto

Este repositorio es la fuente de código del proyecto de juegos NERIUM y queda asociado a estos Workers de la cuenta Cloudflare:

| Worker | Responsabilidad |
|---|---|
| `cookie-defense-api` | API de Cookie Defense |
| `game-strategist-api` | API de Game Strategist |
| `nerium-dragon` | Backend de Dragón del Grupo |
| `nerium-flor` | Backend de Flor de la Muerte |

## Desarrollo y despliegue

El código fuente editable debe mantenerse en las carpetas originales del proyecto. Los Workers se deben construir y desplegar desde su configuración Wrangler correspondiente; no editar directamente los bundles generados en el Dashboard de Cloudflare.

Los secretos y credenciales permanecen en Cloudflare y/o en GitHub Actions Secrets. Nunca deben guardarse en este repositorio.

## Estado de sincronización

Este archivo registra la asociación de los cuatro Workers con el proyecto. No activa por sí mismo un despliegue automático. Antes de habilitar GitHub Actions para cada Worker hay que verificar su punto de entrada, configuración Wrangler, bindings, cron triggers y assets para no cambiar el comportamiento de producción.

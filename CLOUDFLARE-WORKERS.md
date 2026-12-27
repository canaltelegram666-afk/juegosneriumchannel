# Cloudflare Workers del proyecto

Este repositorio conserva el código fuente del Worker de NERIUM que se mantiene aquí:

| Worker | Código fuente | Responsabilidad |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | Backend del juego Dragón del Grupo |

## Dependencia comunitaria

El Worker `nerium-dragon` utiliza el Service Binding `COMMUNITY`, que apunta al Worker independiente `nerium-community`. No se debe sustituir ni duplicar ese servicio.

## Desarrollo y despliegue

El workflow `.github/workflows/cloudflare-workers.yml` valida `nerium-dragon` en los cambios relevantes y permite su despliegue manual. Los pushes no despliegan producción automáticamente.

Los secretos y credenciales permanecen en Cloudflare y GitHub Actions Secrets. Nunca deben guardarse en archivos versionados.

## Publicación web

El portal de juegos se sirve desde Railway. El frontend del Dragón también se sirve desde Railway; su API independiente está en el Worker `nerium-dragon`.

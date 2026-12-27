# Cloudflare Workers del proyecto

Este repositorio conserva únicamente el código fuente del Worker del juego Dragón:

| Worker | Código fuente | Responsabilidad |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y tareas programadas del juego Dragón |

## Integración con NERIUM COMMUNITY

Dragon y Community tienen repositorios y despliegues independientes. Dragon ya no declara un Service Binding de Cloudflare hacia Community. Cuando necesita compartir un logro, utiliza la API HTTP de Community (`/api/internal/dragon-achievement`).

Esta comunicación es una integración entre servicios, no una dependencia de código ni de despliegue: cada repositorio se valida y despliega por separado.

## Base de datos propia de Dragon

Se ha creado el proyecto Neon independiente `NERIUM-DRAGON` (`long-silence-60911204`), en la misma región europea y con PostgreSQL 17. El esquema `dragon` contiene las 13 tablas del juego y sus cinco funciones SQL. Los datos se han copiado y los recuentos se han contrastado con el origen:

- Cuentas: 13; dispositivos: 7; estados de juego: 13.
- Historial de duelos: 86; partidas: 47; regalos: 13; buzón: 26.
- Preguntas: 156; preguntas vistas: 10; códigos de recuperación: 13.
- Noticias: 1; anuncios push: 2; restablecimientos de contraseña: 0.

El origen NERIUM se conserva intacto como respaldo. No se han borrado ni movido tablas de Community.

El Worker ya tiene preparado el enrutamiento de consultas: las operaciones sobre `community.dragon_*` se dirigen al esquema `dragon` del proyecto independiente; las consultas de mascotas y Flor siguen usando `DATABASE_URL` de Community. La integración con Community sigue siendo necesaria para puntos, clasificaciones y funciones compartidas.

**Pendiente antes del cambio en producción:** añadir el secreto `DRAGON_DATABASE_URL` al Worker `nerium-dragon`, usando la conexión del rol limitado `dragon_app` (lectura/escritura únicamente en el esquema `dragon`), y ejecutar el despliegue manual. Hasta completar ambos pasos, el Worker en producción sigue usando la configuración anterior.

## Desarrollo y despliegue

El workflow `.github/workflows/cloudflare-workers.yml` valida `nerium-dragon` en los cambios relevantes y permite su despliegue manual. Los pushes no despliegan producción automáticamente.

Los secretos y credenciales permanecen en Cloudflare y GitHub Actions Secrets. Nunca deben guardarse en archivos versionados.

## Publicación web

El portal de juegos y el frontend de Dragon se publican desde este repositorio mediante sus configuraciones de despliegue. El backend del juego es el Worker `nerium-dragon`.

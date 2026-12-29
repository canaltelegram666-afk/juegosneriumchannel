# Cloudflare Workers del proyecto

Este repositorio conserva el código fuente del Worker del juego Dragón:

| Worker | Código fuente | Responsabilidad |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y tareas programadas del juego Dragón |

## Integración con NERIUM COMMUNITY

Dragon y Community tienen repositorios y despliegues independientes. Dragon no declara un Service Binding de Cloudflare hacia Community en este documento. Cuando necesita compartir un logro, utiliza la API HTTP de Community (`/api/internal/dragon-achievement`).

## Base de datos

El Worker utiliza PostgreSQL en Neon. Las credenciales y variables de entorno deben permanecer configuradas directamente en Cloudflare, nunca en archivos versionados ni en GitHub Actions.

No ejecutar migraciones ni cambiar conexiones de producción como parte de una publicación del frontend.

## Desarrollo y despliegue

GitHub Actions ya no forma parte del proceso: no hay validaciones, publicaciones automáticas ni despliegues de Workers desde Actions.

Para validar localmente:

```bash
cd cloudflare/nerium-dragon
npm install
npm run build
```

El despliegue del Worker, cuando sea necesario y esté autorizado, se realiza directamente mediante Wrangler desde un equipo autorizado o desde el panel de Cloudflare. No se despliega automáticamente al hacer push a GitHub.

## Publicación web

El portal de juegos y el frontend de Dragon se publican mediante GitHub Pages desde la rama `main`, utilizando el contenido de `docs/`. El backend del juego continúa ejecutándose en el Worker `nerium-dragon`.

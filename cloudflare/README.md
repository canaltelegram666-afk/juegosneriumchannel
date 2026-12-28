# NERIUM — Cloudflare Workers

Este repositorio conserva el código fuente de los Workers que siguen activos para NERIUM.

| Worker | Código fuente | Función |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y lógica del juego Dragón |

## Despliegues

GitHub Actions no se utiliza para validar ni desplegar estos Workers. Los cambios en GitHub no publican nada en Cloudflare.

Cuando se autorice un despliegue, se realiza directamente mediante Wrangler desde un equipo autorizado o desde el panel de Cloudflare.

Validación local:

```bash
cd cloudflare/nerium-dragon
npm install
npm run build
```

## Secretos

Las credenciales y variables del Worker permanecen configuradas en Cloudflare. No guardar tokens, claves ni cadenas de conexión en GitHub, archivos versionados o variables de GitHub Actions.

El Worker conserva su configuración y sus conexiones actuales. Esta documentación no autoriza cambios en Neon ni en los servicios de producción.

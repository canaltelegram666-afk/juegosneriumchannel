# NERIUM — Cloudflare Workers

Este repositorio conserva el código fuente de los Workers que siguen activos para NERIUM.

| Worker | Código fuente | Función |
|---|---|---|
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y lógica del juego Dragón del Grupo |

## Dependencia comunitaria

El Worker `nerium-dragon` utiliza el Service Binding `COMMUNITY`, que apunta al Worker desplegado `nerium-community`. Ese servicio se administra fuera de este repositorio y debe conservarse.

## Secretos

No guardar credenciales ni tokens en GitHub. El workflow valida el Worker y permite desplegarlo manualmente desde Actions, con los secretos del entorno `Production`:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

El Worker `nerium-dragon` mantiene sus secretos y variables configurados en Cloudflare. No copiarlos a archivos versionados.

## Validación local

```bash
cd cloudflare/nerium-dragon
npm install
npm run build
```

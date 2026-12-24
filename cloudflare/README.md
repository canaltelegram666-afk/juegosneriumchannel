# NERIUM — Cloudflare Workers

Este repositorio mantiene el código fuente de los Workers de los juegos NERIUM.

| Worker | Código fuente | Función |
|---|---|---|
| `cookie-defense-api` | `cloudflare/cookie-defense-api` | API de Cookie Defense: cuentas, perfiles, partidas y clasificaciones |
| `nerium-flor` | `cloudflare/nerium-flor` | API y lógica de Flor de la Muerte |
| `nerium-dragon` | `cloudflare/nerium-dragon` | API y lógica de Dragón del Grupo |

## Dependencia comunitaria

El Worker `nerium-dragon` utiliza el Service Binding `COMMUNITY`, que apunta al Worker desplegado `nerium-community` para las funciones comunitarias. Ese servicio se administra fuera de este repositorio; aquí se conserva únicamente la referencia de integración. No se debe crear una copia local ni sustituir el Worker comunitario activo.

## Datos y secretos

No se deben guardar credenciales ni tokens en GitHub. El workflow de GitHub Actions valida los tres Workers en cada cambio y permite desplegar manualmente uno o todos ellos desde la pestaña Actions. El despliegue requiere los secretos del entorno `Production`:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

El workflow no despliega producción automáticamente al hacer push; la opción de despliegue está desactivada por defecto.

### Cookie Defense

El Worker `cookie-defense-api` ya tiene estos bindings configurados como secretos en Cloudflare:

- `DATABASE_URL`
- `SESSION_SECRET`
- `SESSION_SECRET_V2`

### Flor de la Muerte

El Worker `nerium-flor` tiene `ACCOUNT_SESSION_SECRET` como secreto. La configuración actual de Cloudflare también contiene `DATABASE_URL` como variable no secreta; debe migrarse a un binding secreto después de rotar la credencial.

### Dragón del Grupo

El Worker `nerium-dragon` tiene `ACCOUNT_SESSION_SECRET` como secreto. La configuración actual de Cloudflare también contiene `DATABASE_URL`, `DRAGON_ACHIEVEMENT_SECRET` y `DRAGON_PUSH_KEYS` como variables no secretas; deben migrarse a bindings secretos después de rotar las credenciales correspondientes.

Las variables de configuración no sensibles, como `TG_GROUP`, pueden permanecer como variables normales. No se deben copiar secretos entre Workers ni añadirlos a archivos versionados.

## Validación local

Cada Worker dispone de su propio `package.json` y `wrangler.jsonc`. Para validar el empaquetado sin publicar:

```bash
cd cloudflare/cookie-defense-api
npm install
npm run build
```

Repite los comandos desde `cloudflare/nerium-dragon` o `cloudflare/nerium-flor` para validar los otros Workers.

## Publicación web

El portal público se compila desde la rama única `main` del repositorio privado `juegosneriumchannel` y se publica mediante GitHub Actions en `nerium-games-public` (GitHub Pages). Las páginas web no alojan APIs ni credenciales.

- Flor: `flor/`
- Dragón GameBoost: generado por `scripts/extract-dragon-gameboost.mjs` y publicado en `mascota/`
- Cookie Defense: compilado desde `cookie-defense_-holiday-siege/` y publicado en `cookie-defense/`

La fuente de GameBoost se conserva en `migration-source/dragon-gameboost.b64` porque el workflow la extrae durante la compilación. No se mantiene una segunda página HTML manual del Dragón.

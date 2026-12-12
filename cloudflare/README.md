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

Los Workers utilizan Neon. Las credenciales se configuran como secretos en Cloudflare y no se guardan en GitHub.

### Cookie Defense

Worker: `cookie-defense-api`

Secretos configurados:
- `DATABASE_URL`
- `SESSION_SECRET`
- `SESSION_SECRET_V2`

### Flor de la Muerte

Secretos configurados en el Worker:
- `DATABASE_URL`
- `TG_TOKEN`
- `CRON_SECRET` solo si se habilitan recordatorios

### Dragón del Grupo

Secretos configurados en el Worker:
- `DATABASE_URL`
- `TG_TOKEN`
- `CRON_SECRET` solo si se habilitan recordatorios

Las variables no secretas de Telegram se mantienen en el `wrangler.jsonc` correspondiente. No se deben copiar secretos entre Workers ni añadirlos a archivos versionados.

## Validación

Cada Worker dispone de su propio `package.json` y `wrangler.jsonc`. Para validar el empaquetado sin publicar:

```bash
npm install
npm run build
```

Para desplegar manualmente un Worker, ejecutar `npm run deploy` desde su carpeta después de autenticar Wrangler en la cuenta correcta. Los secretos existentes permanecen configurados en Cloudflare.

## Publicación web

El portal público se compila desde la rama única `main` del repositorio privado `juegosneriumchannel` y se publica mediante GitHub Actions en `nerium-games-public` (GitHub Pages). Las páginas web no alojan APIs ni credenciales.

- Flor: `flor/`
- Dragón GameBoost: generado por `scripts/extract-dragon-gameboost.mjs` y publicado en `mascota/`
- Cookie Defense: compilado desde `cookie-defense_-holiday-siege/` y publicado en `cookie-defense/`

La fuente de GameBoost se conserva en `migration-source/dragon-gameboost.b64` porque el workflow la extrae durante la compilación. No se mantiene una segunda página HTML manual del Dragón.

# Publicar NERIUM Firebase Hosting desde GitHub Actions

Este flujo permite publicar NERIUM GAMES en Firebase Hosting sin tener que encender el PC ni ejecutar PowerShell.

## Configuración única

1. En Firebase Console, abre el proyecto **nerium-juegos-dbed3**.
2. En **Configuración del proyecto → Cuentas de servicio**, genera una clave privada JSON para una cuenta de servicio.
3. Comprueba en Google Cloud IAM que esa cuenta tenga el rol **Firebase Hosting Admin** (`roles/firebasehosting.admin`). No compartas ni subas el JSON al repositorio.
4. En GitHub abre **Settings → Secrets and variables → Actions → New repository secret**.
5. Crea el secreto con este nombre exacto:

   `FIREBASE_SERVICE_ACCOUNT_NERIUM_JUEGOS_DBED3`

6. Pega el contenido completo del JSON de la cuenta de servicio y guarda.

## Ejecutar una publicación

1. Abre la pestaña **Actions** del repositorio.
2. Selecciona **Deploy NERIUM Firebase Hosting**.
3. Pulsa **Run workflow → Run workflow**.
4. Espera a que el trabajo termine en verde.

Después de guardar el secreto, ejecuta una primera publicación manual desde Actions. A partir de entonces, cualquier cambio en `firebase-hosting/` se publicará automáticamente. El flujo descarga primero las páginas y recursos que ya están publicados en Firebase, modifica únicamente el estado del botón de la ruleta en `/mascota/`, valida el JavaScript y vuelve a publicar el sitio completo. Así no sustituye ni elimina las páginas de Flor, el menú, imágenes u otros recursos.

## Seguridad

- La clave JSON se guarda solo como secreto de GitHub Actions.
- No la pegues en conversaciones, incidencias ni archivos del repositorio.
- El despliegue usa el proyecto fijo `nerium-juegos-dbed3`.
- El flujo no ejecuta migraciones ni modifica Neon o Cloudflare.

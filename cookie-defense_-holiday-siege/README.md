# Cookie Defense: Holiday Siege — NERIUM

Versión web con alojamiento y API en **Netlify** y cuentas/progreso en **Neon PostgreSQL**. Firebase y Cloudflare no forman parte del despliegue.

## Arquitectura

- **GitHub:** repositorio y origen de los despliegues automáticos.
- **Netlify Free:** sirve los archivos estáticos de Vite y ejecuta la función segura de API bajo el mismo dominio.
- **Neon PostgreSQL:** almacena usuarios, hashes de contraseñas, perfiles, progreso y clasificaciones.
- **Autenticación del juego:** nombre de usuario y contraseña, sin exigir correo electrónico. Las contraseñas se derivan con scrypt y nunca se guardan en texto legible.
- **Sesión:** cookie HttpOnly, Secure y SameSite=Lax, firmada con SESSION_SECRET.

No se envía DATABASE_URL al navegador. Solo la función de Netlify puede conectarse a Neon. El rol cookie_defense_app tiene permisos de lectura, alta y actualización limitados a las tablas del juego; las políticas RLS no permiten acceso anónimo.

## Despliegue inicial

1. En Netlify, importa el repositorio canaltelegram666-afk/juegosneriumchannel.
2. Configura el directorio base como cookie-defense_-holiday-siege.
3. Netlify leerá netlify.toml, ejecutará npm run build y publicará dist/ junto con netlify/functions/api.mts.
4. En la configuración del sitio → Environment variables, añade:
   - DATABASE_URL: cadena de conexión de Neon para la base cookie_defense. Usa el endpoint pooled y el rol cookie_defense_app. No la añadas al repositorio ni a variables VITE_.
   - SESSION_SECRET: secreto aleatorio de al menos 32 caracteres. No lo compartas ni lo guardes en el código.
5. Activa los despliegues automáticos desde la rama main.

La función expone /api/auth/register, /api/auth/login, /api/auth/logout, /api/profile, /api/leaderboard y /api/health.

## Neon

Proyecto: COOKIE-DEFENSE-HOLIDAY-SIEGE (divine-waterfall-23656605)

- Región: aws-eu-west-2
- Rama: main (br-rough-lab-bj9ai98q)
- Base de datos: cookie_defense
- Tablas principales: users, game_profiles, leaderboard_scores
- Los usuarios nuevos se guardan con uid = local:<username> y un hash scrypt en users.password_hash.

La base actual no contiene cuentas de jugadores; por eso esta transición no necesita migrar usuarios existentes. El juego conserva sus perfiles, monedas, niveles, mejoras y clasificaciones.

## Cuenta y recuperación

El registro no solicita correo electrónico. Por tanto, no hay recuperación automática por email; si alguien pierde su contraseña, será necesario establecer un proceso de recuperación administrativo antes de producción.

El inicio con Google se retira junto con Firebase. El acceso disponible en esta versión es usuario y contraseña.

## Desarrollo

- Instala dependencias con npm install.
- Inicia el servidor de desarrollo de Vite con npm run dev.

Variables locales en .env:
- DATABASE_URL
- SESSION_SECRET

No uses credenciales reales en archivos versionados.

## Actualizaciones

Netlify publica automáticamente los cambios integrados en main. GitHub Actions ejecuta además la comprobación de TypeScript y la compilación en cada Pull Request y actualización de la rama principal.

El resto de los juegos se migrará por separado, conservando su propio proyecto/base de datos Neon y comprobando cada juego antes de pasar al siguiente.

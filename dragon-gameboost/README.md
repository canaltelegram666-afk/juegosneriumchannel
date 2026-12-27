# Dragón del Grupo · NERIUM

Frontend independiente del juego Dragón, servido por Railway.

## Estructura activa

- `public/`: paquete autónomo publicado: aplicación, estilos, imágenes, iconos, runas, cristales y notificaciones.
- `index.html`: carga exclusivamente el bundle autónomo versionado de `public/`.
- `build-static.js`: copia el paquete autónomo de `public/` a `dist/`.
- `server.js`: sirve únicamente `dist/`.

La compilación de producción usa `npm run build` y ejecuta `node build-static.js`. No hay una segunda aplicación React/Vite en paralelo.

La API activa es `https://nerium-dragon.canaltelegram666.workers.dev`. No introducir secretos en el frontend. Los datos de jugadores permanecen en los servicios de backend.

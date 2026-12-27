# Dragón del Grupo · NERIUM

Frontend independiente del juego Dragón, servido por Railway.

## Estructura

- `src/`: aplicación React/Vite original y componentes editables.
- `public/`: versión publicada y autónoma del juego, con sus imágenes, iconos, runas, cristales y notificaciones.
- `server.js`: servidor HTTP que entrega `dist/`.
- `build-static.js`: copia el paquete autónomo de `public/` a `dist/` sin depender de GitHub Pages.

## Desarrollo

```bash
npm install
npm run lint
npm run build
```

La API activa es `https://nerium-dragon.canaltelegram666.workers.dev`. No introducir secretos en el frontend.

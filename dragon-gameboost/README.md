# Dragón del Grupo · NERIUM

Versión GameBoost del juego del Dragón, publicada como una página web adaptable dentro del portal NERIUM Games.

## Arquitectura

- Frontend: React + Vite + Tailwind CSS.
- Publicación: GitHub Pages en `/nerium-games-public/mascota/`.
- Cuentas: nombre de usuario y contraseña gestionados por el Worker de NERIUM.
- Persistencia: Neon PostgreSQL; el navegador conserva únicamente el token de sesión y una caché local.
- Recuperación: código personal de un solo uso, sin correo electrónico.
- Acceso: enlace web normal; no utiliza Telegram Mini Apps ni requiere Telegram.

## Desarrollo

```bash
npm install
npm run lint
npm run build
```

La API de producción es `https://nerium-dragon.canaltelegram666.workers.dev`. No introducir secretos en el frontend.

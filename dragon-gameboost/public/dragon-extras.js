(() => {
'use strict';
// Ajuste visual del Buzón. No concede desbloqueos desde el navegador.
// Las formas del dragón se conectarán cuando el servidor exponga su progreso y reclamación verificados.
const style = document.createElement('style');
style.textContent = `
.mail .letter{width:min(100%,672px)!important;max-width:672px!important;max-height:92dvh!important;border-radius:1rem!important;border:1px solid #5B212C!important;background:#130B0E!important;padding:clamp(16px,3vw,24px)!important;box-shadow:0 24px 80px #000b!important}
.mail{padding:12px!important;background:#000b!important;backdrop-filter:blur(8px)!important}
`;
document.head.appendChild(style);
})();
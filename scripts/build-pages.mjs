import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const extracted = path.join(root, '.tmp-nerium-v6');
const archive = path.join(extracted, 'nerium-v6.tar.xz');
const source = path.join(extracted, 'firebase-site');
const destination = path.join(root, '_site');
const sourcePartsDir = path.join(root, 'migration-source');

rmSync(extracted, { recursive: true, force: true });
rmSync(destination, { recursive: true, force: true });
mkdirSync(extracted, { recursive: true });
mkdirSync(destination, { recursive: true });

const encodedArchive = Array.from({ length: 10 }, (_, index) => {
  const part = path.join(sourcePartsDir, `nerium-v6-${String(index + 1).padStart(2, '0')}.b64`);
  if (!existsSync(part)) throw new Error(`Falta el fragmento de fuente NERIUM V6: ${path.basename(part)}`);
  return readFileSync(part, 'utf8').trim();
}).join('');

if (!encodedArchive || encodedArchive.length % 4 !== 0) {
  throw new Error('Los fragmentos de la fuente NERIUM V6 están incompletos o dañados.');
}

writeFileSync(archive, Buffer.from(encodedArchive, 'base64'));
execFileSync('tar', ['-xJf', archive, '-C', extracted], { stdio: 'inherit' });

if (!existsSync(path.join(source, 'index.html')) ||
    !existsSync(path.join(source, 'flor', 'index.html')) ||
    !existsSync(path.join(source, 'mascota', 'index.html')) ||
    !existsSync(path.join(source, 'shared', 'nerium-api.js'))) {
  throw new Error('La fuente V6 no contiene la estructura firebase-site esperada.');
}

cpSync(source, destination, { recursive: true });

// Apply the independent Flor and Dragon account UI while keeping the archived V6 game source.
const accountPatchB64 = Array.from({ length: 4 }, (_, index) => {
  const part = path.join(sourcePartsDir, `nerium-account-ui.patch.br.${String(index + 1).padStart(2, '0')}.b64`);
  if (!existsSync(part)) throw new Error(`Falta el fragmento de parche de cuentas: ${path.basename(part)}`);
  return readFileSync(part, 'utf8').trim();
}).join('');
const accountPatchFile = path.join(extracted, 'nerium-account-ui.patch');
writeFileSync(accountPatchFile, brotliDecompressSync(Buffer.from(accountPatchB64, 'base64')));
execFileSync('patch', ['-p1', '-i', accountPatchFile], { cwd: destination, stdio: 'inherit' });
// Remove Telegram/guest entrypoints, pause Flor, and add personal recovery-code UI.
try {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'patch-nerium-account-only.mjs'), destination], { stdio: 'inherit' });
  console.log('[NERIUM] Account-only UI patch applied.');
} catch (error) {
  console.error('[NERIUM] Account-only UI patch failed:', error.message);
  if (error.stderr) console.error(error.stderr.toString());
  throw error;
}

// Adapt only the two menu-return links for GitHub Pages' project subpath.
for (const page of ['flor/index.html', 'mascota/index.html']) {
  const file = path.join(destination, page);
  const html = readFileSync(file, 'utf8').replaceAll('href="/"', 'href="../"');
  writeFileSync(file, html);
}

// Use the maintained responsive NERIUM Games portal instead of the archived Telegram Mini App landing page.
const menuFile = path.join(destination, 'index.html');
const maintainedMenuFile = path.join(root, 'index.html');
if (!existsSync(maintainedMenuFile)) {
  throw new Error('Falta el menú adaptable mantenido en la raíz del repositorio.');
}
writeFileSync(menuFile, readFileSync(maintainedMenuFile, 'utf8'));

// Add Cookie Defense only when the maintained menu does not already contain its card.
let menuHtml = readFileSync(menuFile, 'utf8');
const cookieCard = `
    <a href="./cookie-defense/" class="tarjeta flor">
      <div class="icono">🍪</div>
      <div class="info">
        <div class="titulo">Cookie Defense</div>
        <div class="descripcion">Defiende el taller navideño, mejora tus galletas y guarda tu progreso.</div>
      </div>
      <div class="flecha">→</div>
    </a>
`;
if (!menuHtml.includes('href="./cookie-defense/"')) {
  const menuEnd = '  </div>\n\n  <div class="footer">';
  if (!menuHtml.includes(menuEnd)) {
    throw new Error('No se encontró el cierre de tarjetas del menú NERIUM V6.');
  }
  menuHtml = menuHtml.replace(menuEnd, cookieCard + '\n  </div>\n\n  <div class="footer">');
}
menuHtml = menuHtml.replace(
  "if (juego === 'mascota')\n    window.location.href = './mascota/';",
  "if (juego === 'mascota')\n    window.location.href = './mascota/';\nif (juego === 'cookie' || juego === 'cookie-defense')\n    window.location.href = './cookie-defense/';"
);
writeFileSync(menuFile, menuHtml);

// Firebase Hosting configuration is not needed in a static GitHub Pages artifact.
rmSync(path.join(destination, 'firebase.json'), { force: true });
rmSync(path.join(destination, '.firebaserc'), { force: true });

// Normalize every legacy Firebase game URL in the published artifact to the one official NERIUM Games URL.
// The internal /flor/, /mascota/ and /cookie-defense/ routes remain part of that same official site.
const officialGamesUrl = 'https://canaltelegram666-afk.github.io/nerium-games-public/';
function normalizeLegacyGameLinks(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      normalizeLegacyGameLinks(file);
    } else if (/\.(html?|js|mjs|css|json|txt|md|xml|svg)$/i.test(entry.name)) {
      const original = readFileSync(file, 'utf8');
      const cleaned = original.replace(/https?:\/\/nerium-juegos-dbed3\.web\.app(?:\/[^\s"'<>)]*)?/gi, officialGamesUrl);
      if (cleaned !== original) writeFileSync(file, cleaned);
    }
  }
}
normalizeLegacyGameLinks(destination);

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const archive = path.join(root, 'migration-source', 'NERIUM-GAMES-FLOR-LOGIN-TAB-FIX-V6.zip');
const extracted = path.join(root, '.tmp-nerium-v6');
const source = path.join(extracted, 'NERIUM-GAMES-UPDATED', 'firebase-site');
const destination = path.join(root, '_site');

if (!existsSync(archive)) {
  throw new Error(
    'Falta migration-source/NERIUM-GAMES-FLOR-LOGIN-TAB-FIX-V6.zip. Sube el ZIP V6 original a esa ruta antes de publicar.'
  );
}

rmSync(extracted, { recursive: true, force: true });
rmSync(destination, { recursive: true, force: true });
mkdirSync(extracted, { recursive: true });
mkdirSync(destination, { recursive: true });

execFileSync('unzip', ['-q', archive, '-d', extracted], { stdio: 'inherit' });
if (!existsSync(path.join(source, 'index.html')) ||
    !existsSync(path.join(source, 'flor', 'index.html')) ||
    !existsSync(path.join(source, 'mascota', 'index.html')) ||
    !existsSync(path.join(source, 'shared', 'nerium-api.js'))) {
  throw new Error('El ZIP V6 no contiene la estructura firebase-site esperada.');
}

cpSync(source, destination, { recursive: true });

// Relative parent links work on both Firebase Hosting and the GitHub Pages project subpath.
for (const page of ['flor/index.html', 'mascota/index.html']) {
  const file = path.join(destination, page);
  const html = readFileSync(file, 'utf8').replaceAll('href="/"', 'href="../"');
  writeFileSync(file, html);
}

// Firebase Hosting configuration is not part of the static Pages site.
rmSync(path.join(destination, 'firebase.json'), { force: true });
rmSync(path.join(destination, '.firebaserc'), { force: true });

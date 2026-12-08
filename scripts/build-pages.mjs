import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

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

// Adapt only the two menu-return links for GitHub Pages' project subpath.
for (const page of ['flor/index.html', 'mascota/index.html']) {
  const file = path.join(destination, page);
  const html = readFileSync(file, 'utf8').replaceAll('href="/"', 'href="../"');
  writeFileSync(file, html);
}

// Firebase Hosting configuration is not needed in a static GitHub Pages artifact.
rmSync(path.join(destination, 'firebase.json'), { force: true });
rmSync(path.join(destination, '.firebaserc'), { force: true });

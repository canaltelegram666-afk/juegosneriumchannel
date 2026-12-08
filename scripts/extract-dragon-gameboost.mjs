import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const partsDir = path.join(root, 'migration-source');
const archive = path.join(root, '.tmp-dragon-gameboost.tar');
const encoded = Array.from({ length: 9 }, (_, index) => {
  const part = path.join(partsDir, `dragon-gameboost-${String(index + 1).padStart(2, '0')}.b64`);
  if (!existsSync(part)) throw new Error(`Missing GameBoost Dragon source part: ${path.basename(part)}`);
  return readFileSync(part, 'utf8').trim();
}).join('');

if (!encoded || encoded.length % 4 !== 0) {
  throw new Error('GameBoost Dragon source archive is incomplete or malformed.');
}

writeFileSync(archive, brotliDecompressSync(Buffer.from(encoded, 'base64')));
execFileSync('tar', ['-xf', archive, '-C', root], { stdio: 'inherit' });
rmSync(archive, { force: true });

const app = path.join(root, 'dragon-gameboost');
for (const required of ['package.json', 'index.html', 'vite.config.ts', 'src/App.tsx', 'src/utils/neriumSync.ts']) {
  if (!existsSync(path.join(app, required))) throw new Error(`Extracted GameBoost Dragon source is missing ${required}`);
}
console.log('[NERIUM] GameBoost Dragon source restored.');

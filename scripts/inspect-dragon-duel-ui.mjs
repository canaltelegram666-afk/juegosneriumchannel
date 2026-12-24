import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync } from 'node:zlib';

const root = process.cwd();
const encodedPath = path.join(root, 'migration-source/dragon-gameboost.b64');
if (!existsSync(encodedPath)) throw new Error('Dragon source archive is missing.');
const temp = path.join(os.tmpdir(), 'dragon-duel-inspect');
mkdirSync(temp, { recursive: true });
const archive = path.join(temp, 'source.tar');
writeFileSync(archive, brotliDecompressSync(Buffer.from(readFileSync(encodedPath, 'utf8').trim(), 'base64')));
execFileSync('tar', ['-xf', archive, '-C', temp]);
const sourceRoot = path.join(temp, 'dragon-gameboost', 'src');
const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(file);
  }
}
walk(sourceRoot);
const hits = [];
const matcher = /confirm|confirmar|enviar respuesta|submitAnswer|handleAnswer|onAnswer|answerQuestion|nextQuestion|setAnswer|respuesta/i;
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const indexes = [];
  for (let i = 0; i < lines.length; i++) if (matcher.test(lines[i])) indexes.push(i);
  if (!indexes.length) continue;
  const keep = new Set();
  for (const n of indexes) for (let i = Math.max(0, n - 5); i <= Math.min(lines.length - 1, n + 7); i++) keep.add(i);
  hits.push({ file: path.relative(temp, file), lines: [...keep].sort((a,b)=>a-b).map(i => String(i+1).padStart(4,' ') + ': ' + lines[i]).join('\n') });
}
console.log('DRAGON_DUEL_SOURCE_FILES', files.length);
console.log('DRAGON_DUEL_UI_MATCHES', hits.length);
const duelUi = path.join(sourceRoot, 'components/Inbox.tsx');
console.log('===== FULL DUEL UI: components/Inbox.tsx =====\\n' + readFileSync(duelUi, 'utf8'));
for (const hit of hits) {
  console.log('\\n===== ' + hit.file + ' =====\\n' + hit.lines.slice(0, 10000));
}

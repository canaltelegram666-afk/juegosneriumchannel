import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const partsDir = path.join(root, 'migration-source');
const archive = path.join(root, '.tmp-dragon-gameboost.tar');
const partNames = [
  '01', '02', '03a', '03b', '03c', '03d',
  '04a', '04b', '04c', '04d',
  '05',
  '06a', '06b', '06c', '06d',
  '07', '08', '09',
];
const encoded = partNames.map((name) => {
  const part = path.join(partsDir, `dragon-gameboost-${name}.b64`);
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
const packageFile = path.join(app, 'package.json');
const packageJson = JSON.parse(readFileSync(packageFile, 'utf8'));
// Vite 8.4 requires esbuild 0.27/0.28; the supplied starter zip pinned 0.25.
if (packageJson.devDependencies?.esbuild) {
  packageJson.devDependencies.esbuild = '^0.28.2';
  writeFileSync(packageFile, JSON.stringify(packageJson, null, 2) + '\n');
}

const accountModalFile = path.join(app, 'src/components/AccountSetupModal.tsx');
let accountModal = readFileSync(accountModalFile, 'utf8');
const brokenAvatarBinding = '      avatarId,';
if (accountModal.split(brokenAvatarBinding).length - 1 !== 1) {
  throw new Error('Could not safely apply the GameBoost registration avatar fix.');
}
accountModal = accountModal.replace(brokenAvatarBinding, '      avatarId: avatarIcon,');
writeFileSync(accountModalFile, accountModal);

const leaderboardFile = path.join(app, 'src/components/LeaderboardPanel.tsx');
let leaderboard = readFileSync(leaderboardFile, 'utf8');
const duplicatePlayerRows = '    const all = [...rivals, playerEntry];';
const uniquePlayerRows = `    const normalizeUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase();
    const playerKey = normalizeUsername(playerUsername);
    const seenUsernames = new Set<string>();
    const uniqueRivals = rivals.filter((rival) => {
      const key = normalizeUsername(rival.username);
      if (key && key === playerKey) return false;
      if (key && seenUsernames.has(key)) return false;
      if (key) seenUsernames.add(key);
      return true;
    });
    const all = [...uniqueRivals, playerEntry];`;
if (leaderboard.split(duplicatePlayerRows).length - 1 !== 1) {
  throw new Error('Could not safely remove the duplicate GameBoost Dragon player from the leaderboard.');
}
leaderboard = leaderboard.replace(duplicatePlayerRows, uniquePlayerRows);
writeFileSync(leaderboardFile, leaderboard);
for (const required of ['package.json', 'index.html', 'vite.config.ts', 'src/App.tsx', 'src/utils/neriumSync.ts']) {
  if (!existsSync(path.join(app, required))) throw new Error(`Extracted GameBoost Dragon source is missing ${required}`);
}
console.log('[NERIUM] GameBoost Dragon source restored.');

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
const uniquePlayerRows = [
  "    const normalizeUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase();",
  "    const playerKey = normalizeUsername(playerUsername || '');",
  "    const rivalsByUsername = new Map<string, RivalPlayer>();",
  "    const rivalsWithoutUsername: RivalPlayer[] = [];",
  "    rivals.forEach((rival) => {",
  "      const key = normalizeUsername(rival.username || '');",
  "      if (!key) { rivalsWithoutUsername.push(rival); return; }",
  "      const existing = rivalsByUsername.get(key);",
  "      if (!existing) { rivalsByUsername.set(key, rival); return; }",
  "      const preferred = rival.points > existing.points ? rival : existing;",
  "      rivalsByUsername.set(key, {",
  "        ...preferred,",
  "        points: Math.max(existing.points, rival.points),",
  "        weeklyPoints: Math.max(existing.weeklyPoints, rival.weeklyPoints),",
  "        streak: Math.max(existing.streak, rival.streak),",
  "        duelsWon: Math.max(existing.duelsWon, rival.duelsWon),",
  "        bestCombo: Math.max(existing.bestCombo, rival.bestCombo),",
  "      });",
  "    });",
  "    const uniqueRivals = [...rivalsByUsername.values(), ...rivalsWithoutUsername];",
  "    const existingPlayer = playerKey ? uniqueRivals.find((rival) => normalizeUsername(rival.username || '') === playerKey) : undefined;",
  "    const all = [",
  "      ...uniqueRivals.filter((rival) => !playerKey || normalizeUsername(rival.username || '') !== playerKey),",
  "      {",
  "        ...(existingPlayer || {}),",
  "        ...playerEntry,",
  "        points: Math.max(existingPlayer?.points || 0, playerEntry.points),",
  "        weeklyPoints: Math.max(existingPlayer?.weeklyPoints || 0, playerEntry.weeklyPoints),",
  "        streak: Math.max(existingPlayer?.streak || 0, playerEntry.streak),",
  "        duelsWon: Math.max(existingPlayer?.duelsWon || 0, playerEntry.duelsWon),",
  "        bestCombo: Math.max(existingPlayer?.bestCombo || 0, playerEntry.bestCombo),",
  "      },",
  "    ];",
].join(String.fromCharCode(10));
if (leaderboard.split(duplicatePlayerRows).length - 1 !== 1) {
  throw new Error('Could not safely apply global GameBoost Dragon leaderboard deduplication.');
}
leaderboard = leaderboard.replace(duplicatePlayerRows, uniquePlayerRows);
writeFileSync(leaderboardFile, leaderboard);

const appSourceFile = path.join(app, 'src/App.tsx');
let appSource = readFileSync(appSourceFile, 'utf8');
const oldRemoteMerge = [
  "        if (remoteBoard && remoteBoard.length > 0) {",
  "          const existingIds = new Set(remoteBoard.map((r) => r.username));",
  "          const fallbackRivals = INITIAL_RIVALS.filter((r) => !existingIds.has(r.username));",
  "          updated = { ...updated, rivals: [...remoteBoard, ...fallbackRivals.slice(0, 3)] };",
  "        }",
].join(String.fromCharCode(10));
const newRemoteMerge = [
  "        if (remoteBoard && remoteBoard.length > 0) {",
  "          const normalizeUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase();",
  "          const dedupeRivals = (entries: RivalPlayer[]) => {",
  "            const byUsername = new Map<string, RivalPlayer>();",
  "            const withoutUsername: RivalPlayer[] = [];",
  "            entries.forEach((rival) => {",
  "              const key = normalizeUsername(rival.username || '');",
  "              if (!key) { withoutUsername.push(rival); return; }",
  "              const existing = byUsername.get(key);",
  "              if (!existing) { byUsername.set(key, rival); return; }",
  "              const preferred = rival.points > existing.points ? rival : existing;",
  "              byUsername.set(key, {",
  "                ...preferred,",
  "                points: Math.max(existing.points, rival.points),",
  "                weeklyPoints: Math.max(existing.weeklyPoints, rival.weeklyPoints),",
  "                streak: Math.max(existing.streak, rival.streak),",
  "                duelsWon: Math.max(existing.duelsWon, rival.duelsWon),",
  "                bestCombo: Math.max(existing.bestCombo, rival.bestCombo),",
  "              });",
  "            });",
  "            return [...byUsername.values(), ...withoutUsername];",
  "          };",
  "          const remoteUnique = dedupeRivals(remoteBoard);",
  "          const existingIds = new Set(remoteUnique.map((r) => normalizeUsername(r.username || '')));",
  "          const fallbackRivals = INITIAL_RIVALS.filter((r) => !existingIds.has(normalizeUsername(r.username || '')));",
  "          updated = { ...updated, rivals: dedupeRivals([...remoteUnique, ...fallbackRivals.slice(0, 3)]) };",
  "        }",
].join(String.fromCharCode(10));
if (appSource.split(oldRemoteMerge).length - 1 !== 1) {
  throw new Error('Could not safely apply duplicate removal to the GameBoost Dragon account leaderboard merge.');
}
appSource = appSource.replace(oldRemoteMerge, newRemoteMerge);
writeFileSync(appSourceFile, appSource);
for (const required of ['package.json', 'index.html', 'vite.config.ts', 'src/App.tsx', 'src/utils/neriumSync.ts']) {
  if (!existsSync(path.join(app, required))) throw new Error(`Extracted GameBoost Dragon source is missing ${required}`);
}
console.log('[NERIUM] GameBoost Dragon source restored.');

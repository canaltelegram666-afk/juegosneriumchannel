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
const progressionFile = path.join(app, 'src/data/gameData.ts');
let progressionSource = readFileSync(progressionFile, 'utf8');
const stageStart = progressionSource.indexOf('export function getDragonStage(totalGroupXp: number) {');
const stageEnd = progressionSource.indexOf('\n}', stageStart);
if (stageStart < 0 || stageEnd < 0) {
  throw new Error('Could not safely locate the Dragon group progression formula.');
}
let stageBlock = progressionSource.slice(stageStart, stageEnd + 2);
const hasOldScale = stageBlock.includes('Math.sqrt(safeTotal / 100)') && stageBlock.includes('100 * level * level');
const hasSymbolicScale = stageBlock.includes('Math.sqrt(safeTotal / DRAGON_LEVEL_XP_SCALE)') && stageBlock.includes('DRAGON_LEVEL_XP_SCALE * level * level');
const scale500 = 'const DRAGON_LEVEL_XP_SCALE = 500;';
const scale2000 = 'const DRAGON_LEVEL_XP_SCALE = 2000;';
if (hasOldScale) {
  stageBlock = stageBlock.split('100').join('DRAGON_LEVEL_XP_SCALE');
  progressionSource =
    progressionSource.slice(0, stageStart) +
    stageBlock +
    progressionSource.slice(stageEnd + 2);
  progressionSource = progressionSource.replace(
    'export function getDragonStage(totalGroupXp: number) {',
    scale2000 + ' // Four times the previous 500 XP scale\nexport function getDragonStage(totalGroupXp: number) {'
  );
  writeFileSync(progressionFile, progressionSource);
} else if (hasSymbolicScale && progressionSource.includes(scale500)) {
  progressionSource = progressionSource.replace(scale500, scale2000);
  writeFileSync(progressionFile, progressionSource);
} else if (!hasSymbolicScale || !progressionSource.includes(scale2000)) {
  throw new Error('Dragon progression formula changed unexpectedly; refusing to apply an unsafe balance patch.');
}
console.log('[NERIUM] Dragon group progression scale set to 2000 XP × level².');
const leagueStart = progressionSource.indexOf('export const LEAGUES: LeagueInfo[] = [');
const leagueEnd = progressionSource.indexOf('export const DRAGON_AURAS', leagueStart);
if (leagueStart < 0 || leagueEnd < 0) {
  throw new Error('Could not safely locate competitive league thresholds.');
}
let leagueBlock = progressionSource.slice(leagueStart, leagueEnd);
const leagueThresholds = [
  ['minXp: 250,', 'minXp: 5000,'],
  ['minXp: 650,', 'minXp: 13000,'],
  ['minXp: 1300,', 'minXp: 26000,'],
  ['minXp: 2300,', 'minXp: 46000,'],
  ['minXp: 3800,', 'minXp: 76000,'],
];
for (const [oldValue, newValue] of leagueThresholds) {
  if (leagueBlock.includes(oldValue)) {
    if (leagueBlock.split(oldValue).length - 1 !== 1) {
      throw new Error('Competitive league threshold is ambiguous: ' + oldValue);
    }
    leagueBlock = leagueBlock.replace(oldValue, newValue);
  } else if (!leagueBlock.includes(newValue)) {
    throw new Error('Unexpected competitive league threshold; refusing to overwrite: ' + oldValue);
  }
}
progressionSource =
  progressionSource.slice(0, leagueStart) +
  leagueBlock +
  progressionSource.slice(leagueEnd);
writeFileSync(progressionFile, progressionSource);
console.log('[NERIUM] Competitive league thresholds updated: 0 / 5000 / 13000 / 26000 / 46000 / 76000 XP.');

try {
  const arenaFile = path.join(app, 'src/components/MinigameArena.tsx');
  const arenaLines = readFileSync(arenaFile, 'utf8').split(String.fromCharCode(10));
  const selected = new Set();
  for (let index = 0; index < arenaLines.length; index++) {
    if (/color|rune|runas|reflex|target|round|panel|sequence/i.test(arenaLines[index])) {
      for (let line = Math.max(0, index - 3); line <= Math.min(arenaLines.length - 1, index + 4); line++) selected.add(line);
    }
  }
  console.log('[NERIUM] Minigame source context (' + selected.size + ' lines):');
  for (const line of [...selected].sort((a, b) => a - b).slice(0, 220)) {
    console.log('MinigameArena.tsx:' + (line + 1) + ': ' + arenaLines[line]);
  }
  const meta = readFileSync(progressionFile, 'utf8').split(String.fromCharCode(10));
  console.log('[NERIUM] Minigame metadata source context:');
  console.log('[NERIUM] Minigame rendering source slice (lines 450-660):');
  const arenaFileSource = readFileSync(arenaFile, 'utf8').split(String.fromCharCode(10));
  for (let line = 449; line < Math.min(arenaFileSource.length, 660); line++) {
    console.log('MinigameArena.tsx:' + (line + 1) + ': ' + arenaFileSource[line]);
  }

  for (let line = 378; line < Math.min(meta.length, 435); line++) {
    console.log('gameData.ts:' + (line + 1) + ': ' + meta[line]);
  }
} catch (error) {
  console.log('[NERIUM] Minigame source context unavailable: ' + (error?.message || error));
}


try {
  const src = path.join(app, 'src');
  const files = execFileSync('find', [src, '-maxdepth', '4', '-type', 'f'], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
  console.log('[NERIUM] Source file inventory:');
  for (const line of files.split(String.fromCharCode(10)).filter(Boolean)) console.log(line.replace(app + '/', ''));
  const matches = execFileSync('grep', ['-RniE', '--include=*.ts', '--include=*.tsx', '--include=*.js', 'color|colour|colores|runas|rune|league|minXp|xpBase|Caza', src], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  const lines = matches.split(String.fromCharCode(10)).filter(Boolean);
  console.log('[NERIUM] Color, rune and league source matches (' + lines.length + '):');
  for (const line of lines.slice(0, 180)) console.log(line.slice(0, 1000));
} catch (error) {
  console.log('[NERIUM] Source inventory scan unavailable: ' + (error?.message || error));
}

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


for (const required of ['package.json', 'index.html', 'vite.config.ts', 'src/App.tsx', 'src/utils/neriumSync.ts']) {
  if (!existsSync(path.join(app, required))) throw new Error(`Extracted GameBoost Dragon source is missing ${required}`);
}
console.log('[NERIUM] GameBoost Dragon source restored.');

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


const replaceExact = (source, oldValue, newValue, expectedCount = 1, label = oldValue) => {
  const count = source.split(oldValue).length - 1;
  if (count !== expectedCount) {
    throw new Error('Expected ' + expectedCount + ' occurrence(s) of ' + label + ', found ' + count + '.');
  }
  return source.split(oldValue).join(newValue);
};

progressionSource = replaceExact(
  progressionSource,
  "Cada nivel añade un cristal más y aumenta la recompensa.",
  "Empiezas con secuencias cortas; la dificultad aumenta poco a poco hasta un máximo de 5 pasos.",
  1,
  'memory challenge rules'
);
progressionSource = replaceExact(
  progressionSource,
  "subtitle: 'Localiza múltiples runas objetivo en vivo y bate tu récord en ms.',",
  "subtitle: 'Encuentra todas las runas objetivo dentro del mismo panel.',",
  1,
  'rune hunt subtitle'
);
progressionSource = replaceExact(
  progressionSource,
  "'Debes encontrar 2 o 3 runas exactas en cada ronda mientras cambian de posición.',",
  "'Encuentra 2 o 3 runas iguales en un único panel; el tablero no cambia entre aciertos.',",
  1,
  'rune hunt rules'
);
writeFileSync(progressionFile, progressionSource);

const arenaFile = path.join(app, 'src/components/MinigameArena.tsx');
let arenaSource = readFileSync(arenaFile, 'utf8');
arenaSource = replaceExact(
  arenaSource,
  'const seqLen = Math.min(8, 2 + level);',
  'const seqLen = Math.min(5, 2 + Math.floor((level - 1) / 2));',
  1,
  'memory sequence length'
);
arenaSource = replaceExact(
  arenaSource,
  'const crystalPoolCount = Math.min(6, 4 + Math.floor((level - 1) / 2));',
  'const crystalPoolCount = Math.min(4, 3 + Math.floor((level - 1) / 4));',
  1,
  'memory crystal pool'
);
arenaSource = replaceExact(
  arenaSource,
  'MEMORY_CRYSTALS.slice(0, Math.min(6, 4 + Math.floor((level - 1) / 2)))',
  'MEMORY_CRYSTALS.slice(0, Math.min(4, 3 + Math.floor((level - 1) / 4)))',
  1,
  'memory crystal display pool'
);
arenaSource = replaceExact(
  arenaSource,
  'const stepGapMs = 640;',
  'const stepGapMs = 900;',
  1,
  'memory display interval'
);
arenaSource = replaceExact(
  arenaSource,
  'const litDurationMs = 420;',
  'const litDurationMs = 650;',
  1,
  'memory crystal display duration'
);
arenaSource = replaceExact(
  arenaSource,
  '  const [reflexBoardSeed, setReflexBoardSeed] = useState(0);',
  '  const [reflexFoundPositions, setReflexFoundPositions] = useState<number[]>([]);',
  1,
  'rune board state'
);
arenaSource = replaceExact(
  arenaSource,
  'const count = Math.min(20, 12 + Math.floor((level - 1) / 2) * 4);',
  'const count = Math.min(16, 12 + Math.floor((level - 1) / 3) * 2);',
  1,
  'rune panel size'
);
arenaSource = replaceExact(
  arenaSource,
  'const list: string[] = [reflexTarget];',
  'const list: string[] = Array.from({ length: reflexRequiredHits }, () => reflexTarget);',
  1,
  'rune targets in one panel'
);
arenaSource = replaceExact(
  arenaSource,
  '  }, [reflexTarget, level, reflexBoardSeed, roundNonce]);',
  '  }, [reflexTarget, level, reflexRequiredHits, roundNonce]);',
  1,
  'rune panel dependencies'
);
arenaSource = replaceExact(
  arenaSource,
  '    setReflexHits(0);',
  '    setReflexHits(0);\n    setReflexFoundPositions([]);',
  1,
  'rune round reset'
);
const oldReflexHandler = [
  '  const handleReflexTap = (symbol: string) => {',
  '    if (feedback) return;',
  '    if (symbol !== reflexTarget) {',
  '      triggerFailure(`Tocaste ${symbol} en lugar de ${reflexTarget}.`);',
  '      return;',
  '    }',
  '    const nextHits = reflexHits + 1;',
  "    soundEngine.playTone(680 + nextHits * 110, 0.1, 'triangle', 0.06);",
  '    if (nextHits >= reflexRequiredHits) {',
  '      handleSuccess(reflexRequiredHits * 3);',
  '    } else {',
  '      setReflexHits(nextHits);',
  '      setReflexBoardSeed((s) => s + 1);',
  '    }',
  '  };',
].join(String.fromCharCode(10));
const newReflexHandler = [
  '  const handleReflexTap = (symbol: string, index: number) => {',
  '    if (feedback || reflexFoundPositions.includes(index)) return;',
  '    if (symbol !== reflexTarget) {',
  '      triggerFailure(`Tocaste ${symbol} en lugar de ${reflexTarget}.`);',
  '      return;',
  '    }',
  '    const nextFoundPositions = [...reflexFoundPositions, index];',
  '    const nextHits = nextFoundPositions.length;',
  '    setReflexFoundPositions(nextFoundPositions);',
  '    setReflexHits(nextHits);',
  "    soundEngine.playTone(680 + nextHits * 110, 0.1, 'triangle', 0.06);",
  '    if (nextHits >= reflexRequiredHits) {',
  '      handleSuccess(reflexRequiredHits * 3);',
  '    }',
  '  };',
].join(String.fromCharCode(10));
arenaSource = replaceExact(arenaSource, oldReflexHandler, newReflexHandler, 1, 'rune tap handler');
arenaSource = replaceExact(
  arenaSource,
  'key={`${symbol}-${idx}-${reflexBoardSeed}`}',
  'key={`${symbol}-${idx}`}',
  1,
  'rune panel button key'
);
arenaSource = replaceExact(
  arenaSource,
  'onClick={() => handleReflexTap(symbol)}',
  '                     disabled={reflexFoundPositions.includes(idx)}\n                     onClick={() => handleReflexTap(symbol, idx)}',
  1,
  'rune panel click handler'
);
arenaSource = replaceExact(
  arenaSource,
  'className="flex min-h-[54px] items-center justify-center rounded-xl border border-[#472028] bg-[#211116] text-2xl font-bold text-white transition-transform hover:border-[#E62E3D] hover:bg-[#32151D] active:scale-95"',
  "                     className={`flex min-h-[54px] items-center justify-center rounded-xl border text-2xl font-bold transition-transform ${reflexFoundPositions.includes(idx) ? 'border-[#34D399] bg-[#064E3B] text-[#D1FAE5] cursor-default' : 'border-[#472028] bg-[#211116] text-white hover:border-[#E62E3D] hover:bg-[#32151D] active:scale-95'}`}",
  1,
  'rune found button style'
);
writeFileSync(arenaFile, arenaSource);
console.log('[NERIUM] Crystal memory challenge eased: shorter sequences, fewer colors and slower flashes.');
console.log('[NERIUM] Rune hunt now keeps all target runes in one static panel and marks each found position.');


try {
  const src = path.join(app, 'src');
  const matches = execFileSync('grep', ['-RniE', '--include=*.ts', '--include=*.tsx', 'weeklyPoints|dailyLevel|dailyDone|MINIGAME_META|activeGame|setPoints|setState|points[[:space:]]*\+|completed|Completado|locked|disabled|leaderboard|LEAGUES|weekly', src], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const lines = matches.split(String.fromCharCode(10)).filter(Boolean);
  console.log('[NERIUM] Weekly score and minigame UI audit (' + lines.length + ' matches):');
  for (const line of lines.slice(0, 260)) console.log(line.slice(0, 1200));
} catch (error) {
  console.log('[NERIUM] Weekly score and minigame UI audit unavailable: ' + (error?.message || error));
}

try {
  const appFile = path.join(app, 'src/App.tsx');
  const appLines = readFileSync(appFile, 'utf8').split(String.fromCharCode(10));
  const ranges = [[90,180],[250,425],[425,555],[630,740],[850,965]];
  console.log('[NERIUM] App source contexts:');
  for (const [first,last] of ranges) {
    console.log('[NERIUM] App.tsx lines ' + first + '-' + last);
    for (let line=first-1; line<Math.min(last,appLines.length); line++) console.log('App.tsx:'+(line+1)+': '+appLines[line]);
  }
  for (const file of ['src/components/LeaderboardPanel.tsx','src/components/DragonStage.tsx','src/components/MinigameArena.tsx']) {
    const full=path.join(app,file), source=readFileSync(full,'utf8').split(String.fromCharCode(10));
    console.log('[NERIUM] '+file+' selected source:');
    const chosen=file.includes('LeaderboardPanel')?[[35,100],[130,180],[220,270]]:file.includes('DragonStage')?[[20,50],[165,210]]:[[290,315],[430,520]];
    for (const [first,last] of chosen) for(let line=first-1;line<Math.min(last,source.length);line++) console.log(file+':'+(line+1)+': '+source[line]);
  }
} catch (error) {
  console.log('[NERIUM] App source contexts unavailable: ' + (error?.message || error));
}

try {
  const ranges = {
    'src/App.tsx': [[45,115],[195,255],[285,345],[550,585],[600,685]],
    'src/components/LeaderboardPanel.tsx': [[35,105],[130,180],[220,250]],
    'src/components/DragonStage.tsx': [[20,38]],
    'src/utils/neriumSync.ts': [[150,225]],
    'src/data/gameData.ts': [[100,145],[375,445],[455,490]],
    'src/types/game.ts': [[65,165]],
  };
  console.log('[NERIUM] Score accounting source contexts:');
  for (const [file, blocks] of Object.entries(ranges)) {
    const source=readFileSync(path.join(app,file),'utf8').split(String.fromCharCode(10));
    for (const [first,last] of blocks) {
      console.log('[NERIUM] '+file+' lines '+first+'-'+last);
      for(let line=first-1;line<Math.min(last,source.length);line++) console.log(file+':'+(line+1)+': '+source[line]);
    }
  }
  const matches=execFileSync('grep',['-RniE','--include=*.ts','--include=*.tsx','groupBonusTotal|totalGroupXp|weeklyPoints|points[[:space:]]*=',path.join(app,'src')],{encoding:'utf8',maxBuffer:4*1024*1024});
  console.log('[NERIUM] Score total references:');
  for(const line of matches.split(String.fromCharCode(10)).filter(Boolean).slice(0,160)) console.log(line);
} catch(error) {
  console.log('[NERIUM] Score accounting source contexts unavailable: '+(error?.message||error));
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

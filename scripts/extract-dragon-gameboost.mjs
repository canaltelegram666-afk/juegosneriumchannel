import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { brotliDecompressSync } from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const partsDir = path.join(root, 'migration-source');
const archive = path.join(root, '.tmp-dragon-gameboost.tar');
const sourceArchive = path.join(partsDir, 'dragon-gameboost.b64');
if (!existsSync(sourceArchive)) throw new Error('Missing GameBoost Dragon source archive.');
const encoded = readFileSync(sourceArchive, 'utf8').trim();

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
  'const count = 9;',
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
  "                     className={`flex min-h-[68px] items-center justify-center rounded-xl border text-4xl font-bold transition-transform ${reflexFoundPositions.includes(idx) ? 'border-[#34D399] bg-[#064E3B] text-[#D1FAE5] cursor-default' : 'border-[#472028] bg-[#211116] text-white hover:border-[#E62E3D] hover:bg-[#32151D] active:scale-95'}`}",
  1,
  'rune found button style'
);
writeFileSync(arenaFile, arenaSource);
console.log('[NERIUM] Crystal memory challenge eased: shorter sequences, fewer colors and slower flashes.');
console.log('[NERIUM] Rune hunt now keeps all target runes in one static panel and marks each found position.');

const gameDataFile = path.join(app, 'src/data/gameData.ts');
let gameDataSource = readFileSync(gameDataFile, 'utf8');
gameDataSource = replaceExact(
  gameDataSource,
  "export function utcDateKey(date = new Date()): string {\n  return date.toISOString().slice(0, 10);\n}\n",
  "export function utcDateKey(date = new Date()): string {\n  return date.toISOString().slice(0, 10);\n}\n\nexport function utcWeekStartKey(date = new Date()): string {\n  const daysSinceMonday = (date.getUTCDay() + 6) % 7;\n  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday)).toISOString().slice(0, 10);\n}\n",
  1,
  'UTC weekly window helper'
);
writeFileSync(gameDataFile, gameDataSource);

const typesFile = path.join(app, 'src/types/game.ts');
let typesSource = readFileSync(typesFile, 'utf8');
typesSource = replaceExact(
  typesSource,
  '  weeklyPoints: number;\n  groupBonusTotal: number;',
  '  weeklyPoints: number;\n  weeklyWindowUtcStart: string;\n  groupBonusTotal: number;',
  1,
  'weekly window GameState field'
);
typesSource = replaceExact(
  typesSource,
  '  duelsWonToday: number;\n  actionsDoneToday: number;',
  '  duelsWonToday: number;\n  duelsPlayedToday: number;\n  actionsDoneToday: number;',
  1,
  'daily duel counter type'
);
writeFileSync(typesFile, typesSource);

const syncFile = path.join(app, 'src/utils/neriumSync.ts');
let syncSource = readFileSync(syncFile, 'utf8');
const groupTotalFunction = [
  'export async function fetchNeriumGroupTotal(): Promise<number | null> {',
  '  try {',
  "    const data = await post('/api/game', { game: 'dragon', action: 'leaderboard', offset: 0 });",
  '    if (!data?.ok) return null;',
  '    const total = Number(data.total_points);',
  '    return Number.isFinite(total) && total >= 0 ? total : null;',
  '  } catch {',
  '    return null;',
  '  }',
  '}',
  '',
].join(String.fromCharCode(10));
syncSource = replaceExact(
  syncSource,
  'export async function fetchNeriumLeaderboard()',
  groupTotalFunction + 'export async function fetchNeriumLeaderboard()',
  1,
  'group total API helper insertion'
);
writeFileSync(syncFile, syncSource);

const appFile = path.join(app, 'src/App.tsx');
let appSource = readFileSync(appFile, 'utf8');
appSource = replaceExact(
  appSource,
  "import { clearDragonSession, fetchNeriumLeaderboard, getDragonSession, saveNeriumGameState, syncNeriumProfile } from './utils/neriumSync';",
  "import { clearDragonSession, fetchNeriumGroupTotal, fetchNeriumLeaderboard, getDragonSession, saveNeriumGameState, syncNeriumProfile } from './utils/neriumSync';",
  1,
  'group total import'
);
appSource = replaceExact(
  appSource,
  '  utcDateKey,\n',
  '  utcDateKey,\n  utcWeekStartKey,\n',
  1,
  'weekly UTC helper import'
);
appSource = replaceExact(
  appSource,
  'function createInitialState(): GameState {\n  const today = utcDateKey();',
  'function createInitialState(): GameState {\n  const today = utcDateKey();\n  const weekStart = utcWeekStartKey();',
  1,
  'initial state UTC week'
);
const loadStateStart = appSource.indexOf('function loadState(): GameState {');
const loadDateIndex = appSource.indexOf('const today = utcDateKey();', loadStateStart);
if (loadStateStart < 0 || loadDateIndex < 0) {
  throw new Error('Could not locate local load UTC date.');
}
const loadDateLineStart = appSource.lastIndexOf(String.fromCharCode(10), loadDateIndex) + 1;
const loadDateIndent = appSource.slice(loadDateLineStart, loadDateIndex);
const loadDateText = 'const today = utcDateKey();';
appSource =
  appSource.slice(0, loadDateIndex) +
  appSource.slice(loadDateIndex).replace(
    loadDateText,
    loadDateText + String.fromCharCode(10) + loadDateIndent + 'const weekStart = utcWeekStartKey();'
  );
appSource = replaceExact(
  appSource,
  '    weeklyPoints: 120,\n    groupBonusTotal: 1850,',
  '    weeklyPoints: 120,\n    weeklyWindowUtcStart: weekStart,\n    groupBonusTotal: 0,',
  1,
  'initial weekly score and remove fixed group bonus'
);
appSource = replaceExact(
  appSource,
  '      ...parsed,\n      accountCreated: hasSession,',
  "      ...parsed,\n      weeklyPoints: parsed.weeklyWindowUtcStart && parsed.weeklyWindowUtcStart !== weekStart ? 0 : Number(parsed.weeklyPoints ?? base.weeklyPoints),\n      weeklyWindowUtcStart: weekStart,\n      groupBonusTotal: 0,\n      accountCreated: hasSession,",
  1,
  'preserve current week and normalize old saved state'
);
appSource = replaceExact(
  appSource,
  '  const [state, setState] = useState<GameState>(() => loadState());\n  const [activeGame, setActiveGame] = useState<MinigameId | null>(\'quiz\');',
  "  const [state, setState] = useState<GameState>(() => loadState());\n  const [activeGame, setActiveGame] = useState<MinigameId | null>('quiz');\n  const [groupTotalPoints, setGroupTotalPoints] = useState<number | null>(null);\n\n  useEffect(() => {\n    const openedWeek = utcWeekStartKey();\n    const refreshUtcWindows = () => {\n      const today = utcDateKey();\n      const weekStart = utcWeekStartKey();\n      if (weekStart !== openedWeek) { window.location.reload(); return; }\n      setState((prev) => {\n        const minigames = { ...prev.minigames };\n        let minigamesChanged = false;\n        (Object.keys(minigames) as MinigameId[]).forEach((key) => {\n          const progress = minigames[key];\n          if (progress.dailyWindowUtcDay !== today) {\n            minigames[key] = { ...progress, dailyLevel: 1, dailyWindowUtcDay: today };\n            minigamesChanged = true;\n          }\n        });\n        const dailyMissions = prev.dailyMissions.date === today\n          ? prev.dailyMissions\n          : { date: today, minigamesWonToday: 0, duelsWonToday: 0, actionsDoneToday: 0, maxComboToday: 0, claimedIds: [] };\n        const weeklyChanged = prev.weeklyWindowUtcStart !== weekStart;\n        if (!minigamesChanged && dailyMissions === prev.dailyMissions && !weeklyChanged) return prev;\n        return {\n          ...prev,\n          minigames,\n          dailyMissions,\n          weeklyPoints: weeklyChanged ? 0 : prev.weeklyPoints,\n          weeklyWindowUtcStart: weekStart,\n        };\n      });\n    };\n    refreshUtcWindows();\n    const interval = window.setInterval(refreshUtcWindows, 15000);\n    return () => window.clearInterval(interval);\n  }, []);",
  1,
  'live daily and weekly UTC reset'
);
appSource = replaceExact(
  appSource,
  '  const todayEvent = useMemo(() => getTodayEvent(), []);',
  "  const todayEvent = useMemo(() => getTodayEvent(), []);\n\n  useEffect(() => {\n    if (gameMode === 'daily' && activeGame && state.minigames[activeGame].dailyLevel > 7) {\n      setActiveGame(null);\n    }\n  }, [gameMode, activeGame, state.minigames]);",
  1,
  'close completed daily minigame'
);
appSource = replaceExact(
  appSource,
  "      const remoteBoard = await fetchNeriumLeaderboard();\n      const remoteProfile = await syncNeriumProfile();",
  "      const remoteBoard = await fetchNeriumLeaderboard();\n      const groupTotal = await fetchNeriumGroupTotal();\n      const remoteProfile = await syncNeriumProfile();",
  1,
  'fetch live group total'
);
appSource = replaceExact(
  appSource,
  '      setState((prev) => ({ ...prev, accountCreated: false, neriumConnected: false, rivals: [] }));\n      return () => { active = false; };',
  '      setGroupTotalPoints(null);\n      setState((prev) => ({ ...prev, accountCreated: false, neriumConnected: false, rivals: [] }));\n      return () => { active = false; };',
  1,
  'clear group total without session'
);
appSource = replaceExact(
  appSource,
  '      if (!active) return;\n\n      if (!remoteProfile.ok || !remoteProfile.account) {',
  '      if (!active) return;\n      setGroupTotalPoints(groupTotal);\n\n      if (!remoteProfile.ok || !remoteProfile.account) {',
  1,
  'apply group total after remote load'
);
appSource = replaceExact(
  appSource,
  '        clearDragonSession();\n        setAccountSessionReady(false);',
  '        clearDragonSession();\n        setGroupTotalPoints(null);\n        setAccountSessionReady(false);',
  1,
  'clear group total on invalid session'
);
appSource = replaceExact(
  appSource,
  '      const account = remoteProfile.account;\n      const mergedState: GameState = {',
  "      const account = remoteProfile.account;\n      const today = utcDateKey();\n      const weekStart = utcWeekStartKey();\n      const mergedMinigames = { ...state.minigames, ...(remoteProfile.state?.minigames || {}) };\n      (Object.keys(mergedMinigames) as MinigameId[]).forEach((key) => {\n        const progress = mergedMinigames[key];\n        if (progress.dailyWindowUtcDay !== today) {\n          mergedMinigames[key] = { ...progress, dailyLevel: 1, dailyWindowUtcDay: today };\n        }\n      });\n      const mergedState: GameState = {",
  1,
  'normalize remote daily minigame progress'
);
appSource = replaceExact(
  appSource,
  '        ...(remoteProfile.state || {}),\n        accountCreated: true,',
  "        ...(remoteProfile.state || {}),\n        weeklyPoints: remoteProfile.state?.weeklyWindowUtcStart && remoteProfile.state.weeklyWindowUtcStart !== weekStart ? 0 : Number(remoteProfile.state?.weeklyPoints ?? state.weeklyPoints),\n        weeklyWindowUtcStart: weekStart,\n        groupBonusTotal: 0,\n        minigames: mergedMinigames,\n        dailyMissions: remoteProfile.state?.dailyMissions?.date === today ? remoteProfile.state.dailyMissions : state.dailyMissions,\n        accountCreated: true,",
  1,
  'normalize remote weekly state and group total'
);
appSource = replaceExact(
  appSource,
  '    fetchNeriumLeaderboard().then((board) => {\n      if (!active || !board) return;\n      setState((prev) => {\n        if (JSON.stringify(prev.rivals) === JSON.stringify(board)) return prev;\n        return { ...prev, rivals: board };\n      });\n    });',
  "    Promise.all([fetchNeriumLeaderboard(), fetchNeriumGroupTotal()]).then(([board, groupTotal]) => {\n      if (!active) return;\n      if (groupTotal !== null) setGroupTotalPoints(groupTotal);\n      if (!board) return;\n      setState((prev) => {\n        if (JSON.stringify(prev.rivals) === JSON.stringify(board)) return prev;\n        return { ...prev, rivals: board };\n      });\n    });",
  1,
  'refresh leaderboard and aggregate total'
);
appSource = replaceExact(
  appSource,
  '  const totalGroupXp = state.groupBonusTotal + state.points;\n  const league = useMemo(() => getLeagueForXp(state.points), [state.points]);',
  '  const totalGroupXp = groupTotalPoints ?? state.points;\n  const league = useMemo(() => getLeagueForXp(state.weeklyPoints), [state.weeklyPoints]);',
  1,
  'weekly league and live group XP total'
);
appSource = replaceExact(
  appSource,
  '                const dailyDone = prog.dailyLevel > 7;\n                const isSelected = activeGame === gameId;',
  '                const dailyDone = prog.dailyLevel > 7;\n                const isLocked = gameMode === \'daily\' && dailyDone;\n                const isSelected = activeGame === gameId && !isLocked;',
  1,
  'daily minigame locked state'
);
appSource = replaceExact(
  appSource,
  "                    className={\`flex flex-col justify-between rounded-xl border p-4 transition-colors \${\n                      isSelected\n                        ? 'border-[#E62E3D] bg-[#211015]'\n                        : 'border-[#341A20] bg-[#160E11]'\n                    }\`}",
  "                    className={isLocked ? 'flex flex-col justify-between rounded-xl border border-[#241418] bg-[#0F0A0C] p-4 opacity-60' : isSelected ? 'flex flex-col justify-between rounded-xl border border-[#E62E3D] bg-[#211015] p-4 transition-colors' : 'flex flex-col justify-between rounded-xl border border-[#341A20] bg-[#160E11] p-4 transition-colors'}",
  1,
  'locked daily minigame card style'
);
appSource = replaceExact(
  appSource,
  '                      <button\n                        type="button"\n                        onClick={() => setActiveGame(gameId)}\n                        className="rounded-lg bg-[#E62E3D] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]"\n                      >\n                        {isSelected ? \'En juego\' : \'Jugar\'}',
  "                      <button\n                        type=\"button\"\n                        disabled={isLocked}\n                        onClick={() => setActiveGame(gameId)}\n                        className={isLocked ? 'rounded-lg bg-[#2D2225] px-3.5 py-1.5 text-xs font-bold text-[#9A8C90] cursor-not-allowed' : 'rounded-lg bg-[#E62E3D] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]'}\n                      >\n                        {isLocked ? <><img className='inline h-4 w-4' alt='' src={import.meta.env.BASE_URL+'iconos/1f512.svg'}/> Completado</> : isSelected ? 'En juego' : 'Jugar'}",
  1,
  'disable completed daily minigame button'
);
appSource = replaceExact(
  appSource,
  '              playerXp={state.points}\n              combo={state.combo}',
  '              playerXp={state.weeklyPoints}\n              auraUnlockXp={state.points}\n              combo={state.combo}',
  1,
  'weekly league and permanent aura unlock progress'
);
appSource = replaceExact(
  appSource,
  '              {totalGroupXp} XP',
  "              {groupTotalPoints === null ? '—' : groupTotalPoints.toLocaleString('es-ES') + ' XP'}",
  1,
  'accurate live group total display'
);
appSource = replaceExact(
  appSource,
  '              Cada liga multiplica tus ganancias de XP y desbloquea nuevas auras y marcos.',
  '              Cada lunes a las 00:00 UTC se reinicia todo el progreso del Dragón, incluidos puntos, rachas, logros, marcos y duelos. Conservas tu cuenta y tu perfil. Los demás días solo se reinician los retos y acciones diarios.',
  1,
  'weekly league explanation'
);
appSource = replaceExact(
  appSource,
  '                const reached = state.points >= item.minXp;',
  '                const reached = state.weeklyPoints >= item.minXp;',
  1,
  'weekly league progress rows'
);
writeFileSync(appFile, appSource);

const weeklyLeaguePanelFile = path.join(app, 'src/components/LeaderboardPanel.tsx');
let weeklyLeaguePanelSource = readFileSync(weeklyLeaguePanelFile, 'utf8');
weeklyLeaguePanelSource = replaceExact(
  weeklyLeaguePanelSource,
  '  const currentLeague = getLeagueForXp(playerPoints);\n  const nextLeague = getNextLeague(playerPoints);',
  '  const currentLeague = getLeagueForXp(playerWeekly);\n  const nextLeague = getNextLeague(playerWeekly);',
  1,
  'weekly league header'
);
weeklyLeaguePanelSource = replaceExact(
  weeklyLeaguePanelSource,
  'const league = getLeagueForXp(entry.points);',
  'const league = getLeagueForXp(entry.weeklyPoints);',
  1,
  'weekly league labels in ranking'
);
weeklyLeaguePanelSource = replaceExact(
  weeklyLeaguePanelSource,
  '{nextLeague.minXp - playerPoints} XP',
  '{nextLeague.minXp - playerWeekly} XP',
  1,
  'weekly progress to next league'
);
writeFileSync(weeklyLeaguePanelFile, weeklyLeaguePanelSource);

const dragonStageFile = path.join(app, 'src/components/DragonStage.tsx');
let dragonStageSource = readFileSync(dragonStageFile, 'utf8');
dragonStageSource = replaceExact(
  dragonStageSource,
  '  playerXp: number;',
  '  playerXp: number;\n  auraUnlockXp: number;',
  1,
  'lifetime aura unlock prop'
);
dragonStageSource = replaceExact(
  dragonStageSource,
  '  playerXp,\n  combo,',
  '  playerXp,\n  auraUnlockXp,\n  combo,',
  1,
  'aura unlock prop destructuring'
);
dragonStageSource = replaceExact(
  dragonStageSource,
  '  const league = getLeagueForXp(playerXp);\n  const currentAura = DRAGON_AURAS.find((a) => a.id === selectedAura) || DRAGON_AURAS[0];\n  const leagueRankIndex = LEAGUES.findIndex((l) => l.id === league.id);',
  '  const league = getLeagueForXp(playerXp);\n  const auraUnlockLeague = getLeagueForXp(auraUnlockXp);\n  const currentAura = DRAGON_AURAS.find((a) => a.id === selectedAura) || DRAGON_AURAS[0];\n  const leagueRankIndex = LEAGUES.findIndex((l) => l.id === auraUnlockLeague.id);',
  1,
  'keep previously unlocked auras after weekly reset'
);
dragonStageSource = replaceExact(
  dragonStageSource,
  'Desbloqueables por liga',
  'Desbloqueos permanentes por progreso total',
  1,
  'permanent aura unlock label'
);
writeFileSync(dragonStageFile, dragonStageSource);

console.log('[NERIUM] Weekly league, group totals and locked daily minigames applied.');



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

const weeklyLeaderboardFile = path.join(app, 'src/components/LeaderboardPanel.tsx');
let leaderboard = readFileSync(weeklyLeaderboardFile, 'utf8');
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
leaderboard = replaceExact(
  leaderboard,
  'photoDataUrl={entry.isPlayer ? playerPhotoDataUrl : null}',
  'photoDataUrl={entry.isPlayer ? playerPhotoDataUrl : entry.avatarPhotoDataUrl || null}',
  1,
  'show each rival custom avatar in the shared leaderboard'
);
writeFileSync(weeklyLeaderboardFile, leaderboard);

const rivalTypesFile = path.join(app, 'src/types/game.ts');
let rivalTypesSource = readFileSync(rivalTypesFile, 'utf8');
rivalTypesSource = replaceExact(
  rivalTypesSource,
  '  avatarIcon?: AvatarIconId;\n  avatarFrame?: AvatarFrameId;',
  '  avatarIcon?: AvatarIconId;\n  avatarFrame?: AvatarFrameId;\n  avatarPhotoDataUrl?: string | null;',
  1,
  'remote custom avatar field on RivalPlayer'
);
writeFileSync(rivalTypesFile, rivalTypesSource);

const rivalSyncFile = path.join(app, 'src/utils/neriumSync.ts');
let rivalSyncSource = readFileSync(rivalSyncFile, 'utf8');
rivalSyncSource = replaceExact(
  rivalSyncSource,
  '        avatarFrame: rankFrame,\n        isRemote: true,',
  "        avatarFrame: rankFrame,\n        avatarPhotoDataUrl: typeof row.avatar_data_url === 'string' ? row.avatar_data_url : null,\n        isRemote: true,",
  1,
  'map persisted custom avatar into remote leaderboard entries'
);
writeFileSync(rivalSyncFile, rivalSyncSource);

console.log('[NERIUM] Custom Dragon avatars now flow from Neon through the leaderboard API into every player row.');



const finalAppFile = path.join(app, 'src/App.tsx');
let finalAppSource = readFileSync(finalAppFile, 'utf8');
finalAppSource = replaceExact(finalAppSource, "  const [gameMode, setGameMode] = useState<MinigameMode>('daily');", '', 1, 'remove Contrarreloj state');
const dailyModeEffect = [
  "    if (gameMode === 'daily' && activeGame && state.minigames[activeGame].dailyLevel > 7) {",
  '      setActiveGame(null);',
  '    }',
  '  }, [gameMode, activeGame, state.minigames]);',
].join(String.fromCharCode(10));
const dailyOnlyEffect = [
  '    if (activeGame && state.minigames[activeGame].dailyLevel > 7) {',
  '      setActiveGame(null);',
  '    }',
  '  }, [activeGame, state.minigames]);',
].join(String.fromCharCode(10));
finalAppSource = replaceExact(finalAppSource, dailyModeEffect, dailyOnlyEffect, 1, 'daily-only minigame completion effect');
const arcadeToggleBlock = [
  '              <div className="flex items-center gap-1 rounded-lg bg-[#0A0708] p-1">',
  '                <button',
  '                  type="button"',
  "                  onClick={() => setGameMode('daily')}",
  '                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${',
  "                    gameMode === 'daily'",
  "                      ? 'bg-[#2C1318] text-white'",
  "                      : 'text-[#A89297] hover:text-white'",
  '                  }`}',
  '                >',
  '                  Campaña diaria',
  '                </button>',
  '                <button',
  '                  type="button"',
  "                  onClick={() => setGameMode('arcade')}",
  '                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${',
  "                    gameMode === 'arcade'",
  "                      ? 'bg-[#2C1318] text-white'",
  "                      : 'text-[#A89297] hover:text-white'",
  '                  }`}',
  '                >',
  '                  Contrarreloj',
  '                </button>',
  '              </div>',
].join(String.fromCharCode(10));
finalAppSource = replaceExact(finalAppSource, arcadeToggleBlock, '', 1, 'remove Contrarreloj selector');
finalAppSource = replaceExact(finalAppSource, 'Cuatro retos · Modo Diario y Contrarreloj', 'Cuatro retos · Campaña diaria', 1, 'daily-only minigame heading');
finalAppSource = replaceExact(finalAppSource, "const isLocked = gameMode === 'daily' && dailyDone;", 'const isLocked = dailyDone;', 1, 'always enforce daily minigame limit');
finalAppSource = replaceExact(finalAppSource, "{gameMode === 'daily'", '{true', 1, 'force daily-only progress label');
finalAppSource = replaceExact(finalAppSource, 'mode={gameMode}', 'mode="daily"', 1, 'force daily-only minigame mode');
const arcadeProgressUpdate = [
  "              arcadeWins: mode === 'arcade' ? prevProg.arcadeWins + 1 : prevProg.arcadeWins,",
  '              arcadeBestScore: Math.max(prevProg.arcadeBestScore, totalEarned),',
].join(String.fromCharCode(10));
finalAppSource = replaceExact(finalAppSource, arcadeProgressUpdate, '              arcadeWins: 0,\n              arcadeBestScore: 0,', 1, 'clear removed arcade progress');
const oldMergedMinigames = [
  '      const mergedMinigames = { ...state.minigames, ...(remoteProfile.state?.minigames || {}) };',
  '      (Object.keys(mergedMinigames) as MinigameId[]).forEach((key) => {',
  '        const progress = mergedMinigames[key];',
  '        if (progress.dailyWindowUtcDay !== today) {',
  '          mergedMinigames[key] = { ...progress, dailyLevel: 1, dailyWindowUtcDay: today };',
  '        }',
  '      });',
].join(String.fromCharCode(10));
const cleanMergedMinigames = [
  '      const mergedMinigames = { ...state.minigames, ...(remoteProfile.state?.minigames || {}) };',
  '      (Object.keys(mergedMinigames) as MinigameId[]).forEach((key) => {',
  '        const progress = mergedMinigames[key];',
  '        mergedMinigames[key] = {',
  '          ...progress,',
  '          arcadeWins: 0,',
  '          arcadeBestScore: 0,',
  '          ...(progress.dailyWindowUtcDay !== today ? { dailyLevel: 1, dailyWindowUtcDay: today } : {}),',
  '        };',
  '      });',
].join(String.fromCharCode(10));
finalAppSource = replaceExact(finalAppSource, oldMergedMinigames, cleanMergedMinigames, 1, 'clear old Contrarreloj counters when loading account state');
finalAppSource = replaceExact(finalAppSource, '      duelsWonToday: 0,\n      actionsDoneToday: 0,', '      duelsWonToday: 0,\n      duelsPlayedToday: 0,\n      actionsDoneToday: 0,', 1, 'initialize daily duel counter');
finalAppSource = replaceExact(finalAppSource, 'date: today, minigamesWonToday: 0, duelsWonToday: 0, actionsDoneToday: 0, maxComboToday: 0, claimedIds: []', 'date: today, minigamesWonToday: 0, duelsWonToday: 0, duelsPlayedToday: 0, actionsDoneToday: 0, maxComboToday: 0, claimedIds: []', 1, 'reset daily duel counter at UTC day boundary');
finalAppSource = replaceExact(finalAppSource, "  const handleDuelFinished = (rival: RivalPlayer, won: boolean, xpEarned: number) => {\n    spawnPopup", "  const handleDuelFinished = (rival: RivalPlayer, won: boolean, xpEarned: number) => {\n    if ((state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit) {\n      setDuelRival(null);\n      showToast('Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.');\n      return;\n    }\n    spawnPopup", 1, 'enforce daily duel limit when a duel finishes');
finalAppSource = replaceExact(finalAppSource, '          ...prev.dailyMissions,\n          duelsWonToday:', '          ...prev.dailyMissions,\n          duelsPlayedToday: (prev.dailyMissions.duelsPlayedToday ?? 0) + 1,\n          duelsWonToday:', 1, 'count every completed duel toward daily limit');
finalAppSource = replaceExact(finalAppSource, '              onChallengeRival={(rival) => setDuelRival(rival)}\n            />', '              onChallengeRival={(rival) => {\n                if ((state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit) {\n                  showToast("Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.");\n                  return;\n                }\n                setDuelRival(rival);\n              }}\n            />\n            <p className="mt-2 text-center text-xs text-[#B89FA4]">Duelos de hoy: {Math.min(duelLimit, state.dailyMissions.duelsPlayedToday ?? 0)}/{duelLimit} · {(state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit ? "Límite diario alcanzado" : `${duelLimit - (state.dailyMissions.duelsPlayedToday ?? 0)} disponibles`}</p>', 1, 'respect daily duel bonuses');
finalAppSource = replaceExact(finalAppSource, "import { useCallback, useEffect, useMemo, useRef, useState } from 'react';", "import { useCallback, useEffect, useMemo, useRef, useState } from 'react';\nimport { shareNeriumAchievements } from './utils/neriumSync';", 1, 'import community achievement sharing');
finalAppSource = replaceExact(finalAppSource, '  const [accountSessionReady, setAccountSessionReady] = useState(false);', '  const [accountSessionReady, setAccountSessionReady] = useState(false);\n  const [sharingAchievements, setSharingAchievements] = useState(false);', 1, 'track achievement share request state');
const oldShareHandler = [
  '  const handleShareAchievements = async () => {',
  '    const summary = `🐉 Dragón del Grupo · NERIUM\\nJugador: ${state.playerName} (@${state.username})\\nTítulo: ${state.selectedTitle}\\nLiga: ${league.name} · ${state.points} XP\\nRacha: ${state.streak} días · Duelos ganados: ${state.duelsWon}`;',
  '    try {',
  '      if (navigator.clipboard?.writeText) {',
  '        await navigator.clipboard.writeText(summary);',
  "        showToast('Resumen competitivo copiado al portapapeles.');",
  '        return;',
  '      }',
  '    } catch {',
  '      // Fallback',
  '    }',
  '    showToast(`${state.playerName}: ${state.points} XP · Liga ${league.name}`);',
  '  };',
].join(String.fromCharCode(10));
const newShareHandler = [
  '  const handleShareAchievements = async () => {',
  '    if (sharingAchievements) return;',
  '    setSharingAchievements(true);',
  '    try {',
  '      const result = await shareNeriumAchievements();',
  '      if (result.ok) {',
  "        showToast('¡Tu progreso se ha compartido en Dinámicas!');",
  '        return;',
  '      }',
  '      const shareErrors: Record<string, string> = {',
  '        account_session_required: "Tu sesión ha caducado. Inicia sesión de nuevo.",',
  '        share_service_not_configured: "El servicio de compartir no está configurado.",',
  '        account_state_not_found: "No se encontró tu progreso guardado.",',
  '        community_connection_failed: "No se pudo conectar con COMUNITY.",',
  '        invalid_community_response: "COMUNITY devolvió una respuesta inesperada. El servidor ha registrado el diagnóstico.",',
  '        community_auth_failed: "COMUNITY rechazó la autorización del envío.",',
  '        unauthorized: "La autorización de COMUNITY no es válida.",',
  '        telegram_not_configured: "Falta configurar el envío de Telegram.",',
  '        telegram_send_failed: "Telegram no pudo publicar en Dinámicas.",',
  '        invalid_achievement_payload: "Los datos del logro no son válidos.",',
  '        community_share_failed: "COMUNITY no pudo publicar el mensaje.",',
  '        achievement_share_failed: "COMUNITY no pudo preparar la publicación.",',
  '        database_or_service_unavailable: "El servidor del Dragón no pudo completar la solicitud.",',
  '        connection_failed: "No se pudo conectar con el servidor del Dragón.",',
  '      };',
  '      showToast(shareErrors[result.error || ""] || ("No se pudo compartir (" + (result.error || "error_desconocido") + ")."));',
  '    } catch {',
  "      showToast('No se pudo completar el envío. Inténtalo de nuevo.');",
  '    } finally {',
  '      setSharingAchievements(false);',
  '    }',
  '  };',
].join(String.fromCharCode(10));
finalAppSource = replaceExact(finalAppSource, oldShareHandler, newShareHandler, 1, 'send achievement share through COMUNITY');
finalAppSource = replaceExact(finalAppSource, "              <button\n                type=\"button\"\n                onClick={handleShareAchievements}\n                className=\"mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#6C2432] bg-[#281016] px-4 py-3 text-sm font-bold text-white transition-colors hover:border-[#E62E3D] hover:bg-[#3A141D]\"\n              >\n                <Share2 className=\"h-4 w-4 text-[#FF7A86]\" aria-hidden=\"true\" />\n                Compartir mis logros\n              </button>", "              <button\n                type=\"button\"\n                onClick={handleShareAchievements}\n                disabled={sharingAchievements}\n                aria-busy={sharingAchievements}\n                className=\"mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#6C2432] bg-[#281016] px-4 py-3 text-sm font-bold text-white transition-colors hover:border-[#E62E3D] hover:bg-[#3A141D] disabled:cursor-wait disabled:opacity-60\"\n              >\n                <Share2 className={`h-4 w-4 text-[#FF7A86] ${sharingAchievements ? \"animate-pulse\" : \"\"}`} aria-hidden=\"true\" />\n                {sharingAchievements ? \"Publicando en Dinámicas…\" : \"Compartir mis logros\"}\n              </button>", 1, 'show achievement sharing progress and prevent duplicate taps');
writeFileSync(finalAppFile, finalAppSource);

const finalSyncFile = path.join(app, 'src/utils/neriumSync.ts');
let finalSyncSource = readFileSync(finalSyncFile, 'utf8');

if (!finalSyncSource.includes('export async function shareNeriumAchievements')) {
  finalSyncSource += [
    '',
    'export async function shareNeriumAchievements(): Promise<{ ok: boolean; error?: string }> {',
    '  const webSession = getDragonSession();',
    "  if (!webSession) return { ok: false, error: 'account_session_required' };",
    '  try {',
    "    const data = await post('/api/game', { game: 'dragon', action: 'shareAchievements', webSession });",
    '    return { ok: !!data?.ok, error: data?.error };',
    '  } catch {',
    "    return { ok: false, error: 'connection_failed' };",
    '  }',
    '}',
    ''
  ].join(String.fromCharCode(10));
}
writeFileSync(finalSyncFile, finalSyncSource);
const finalTutorialFile = path.join(app, 'src/components/TutorialOverlay.tsx');
let finalTutorialSource = readFileSync(finalTutorialFile, 'utf8');
finalTutorialSource = replaceExact(finalTutorialSource, 'Usa «Compartir mis logros» para copiar tu tarjeta competitiva de liga y racha.', 'Usa «Compartir mis logros» para publicar tu progreso en el tema Dinámicas.', 1, 'update achievement sharing tutorial');
writeFileSync(finalTutorialFile, finalTutorialSource);
const finalArenaFile = path.join(app, 'src/components/MinigameArena.tsx');
let finalArenaSource = readFileSync(finalArenaFile, 'utf8');
finalArenaSource = replaceExact(finalArenaSource, 'Superaste los 7 niveles de {meta.title} hoy. Cambia a Contrarreloj para seguir sumando puntos.', 'Superaste los 7 niveles de {meta.title} hoy. Vuelve mañana para nuevos retos.', 1, 'remove Contrarreloj completion prompt');
finalArenaSource = replaceExact(finalArenaSource, "text: '¡Campaña diaria completada! Cambia a Contrarreloj para seguir compitiendo sin límite.',", "text: '¡Campaña diaria completada! Vuelve mañana para nuevos retos.',", 1, 'remove unlimited mode completion toast');
finalArenaSource = replaceExact(finalArenaSource, "{mode === 'daily' ? `Campaña · Nivel ${level} de 7` : `Contrarreloj · Ronda ${arcadeRound}`}", '{`Campaña · Nivel ${level} de 7`}', 1, 'remove arcade round label');
finalArenaSource = replaceExact(finalArenaSource, 'onWin(activeGame, mode, totalBonus, reactionMs);', "onWin(activeGame, 'daily', totalBonus, reactionMs);", 1, 'force daily mode scoring callback');
writeFileSync(finalArenaFile, finalArenaSource);

const finalProgressionFile = path.join(app, 'src/data/gameData.ts');
let finalProgressionSource = readFileSync(finalProgressionFile, 'utf8');
finalProgressionSource = replaceExact(finalProgressionSource, "subtitle: 'Deduce el ingrediente secreto por pistas o supera el festín rápido.',", "subtitle: 'Deduce el ingrediente secreto usando las pistas disponibles.',", 1, 'remove unlimited food mode description');
finalProgressionSource = replaceExact(finalProgressionSource, "'En Contrarreloj tendrás un límite de tiempo para alimentar al dragón sin fallar.',", "'Elige la respuesta correcta para completar el reto y ganar XP.',", 1, 'remove Contrarreloj rules');
finalProgressionSource = replaceExact(finalProgressionSource, "  { id: 'first_spark', title: 'Primera Chispa', description: 'Suma tus primeros 150 XP cuidando al dragón.', rewardXp: 40, check: (s) => s.points >= 150 },", "  { id: 'first_spark', title: 'Primera Chispa', description: 'Suma tus primeros 600 XP cuidando al dragón.', rewardXp: 40, check: (s) => s.points >= 600 },", 1, 'adjust first XP achievement to the new ×4 scale');
finalProgressionSource = replaceExact(finalProgressionSource, "  { id: 'silver_ascension', title: 'Ascenso a Plata', description: 'Llega a 250 XP y entra en Liga Plata Templada.', rewardXp: 80, check: (s) => s.points >= 250 },", "  { id: 'silver_ascension', title: 'Ascenso a Plata', description: 'Llega a 5.000 XP y entra en Liga Plata Templada.', rewardXp: 80, check: (s) => s.points >= 5000 },", 1, 'align Silver achievement with the updated league threshold');
finalProgressionSource = replaceExact(finalProgressionSource, "  { id: 'gold_ascension', title: 'Corona Solar', description: 'Alcanza 650 XP y desbloquea el aura Oro Solar.', rewardXp: 130, check: (s) => s.points >= 650 },", "  { id: 'gold_ascension', title: 'Corona Solar', description: 'Alcanza 13.000 XP y desbloquea el aura Oro Solar.', rewardXp: 130, check: (s) => s.points >= 13000 },", 1, 'align Gold achievement with the updated league threshold');
writeFileSync(finalProgressionFile, finalProgressionSource);

const remainingModeRefs = [];
for (const [file, source] of [['App.tsx', finalAppSource], ['MinigameArena.tsx', finalArenaSource], ['gameData.ts', finalProgressionSource]]) {
  const rows = source.split(String.fromCharCode(10));
  rows.forEach((line, index) => {
    if (/Contrarreloj|\bgameMode\b|setGameMode\(/.test(line)) {
      const start = Math.max(0, index - 2);
      const end = Math.min(rows.length, index + 3);
      remainingModeRefs.push(file + ':' + (index + 1) + String.fromCharCode(10) + rows.slice(start, end).map((value, offset) => '  ' + (start + offset + 1) + ': ' + value).join(String.fromCharCode(10)));
    }
  });
}
if (remainingModeRefs.length) {
  console.log('[NERIUM] Remaining Contrarreloj references:\\n' + remainingModeRefs.join('\\n'));
  throw new Error('Contrarreloj references remain in the active GameBoost Dragon interface.');
}
if (!finalAppSource.includes('mode="daily"') || !finalAppSource.includes('arcadeWins: 0')) {
  throw new Error('Daily-only mode or arcade progress reset was not applied correctly.');
}
console.log('[NERIUM] Contrarreloj removed; only the daily minigame campaign remains.');

for (const required of ['package.json', 'index.html', 'vite.config.ts', 'src/App.tsx', 'src/utils/neriumSync.ts']) {
  if (!existsSync(path.join(app, required))) throw new Error(`Extracted GameBoost Dragon source is missing ${required}`);
}
console.log('[NERIUM] GameBoost Dragon source restored.');


// Weekly Dragon duel history UI and server-settled scoring.
const duelTypesFile = path.join(app, 'src/types/game.ts');
let duelTypesSource = readFileSync(duelTypesFile, 'utf8');
duelTypesSource = replaceExact(duelTypesSource, "export type LeaderboardFilter = 'global' | 'weekly' | 'streak';", "export type LeaderboardFilter = 'global' | 'weekly' | 'streak' | 'duels';", 1, 'add weekly duels leaderboard filter');
duelTypesSource = replaceExact(
  duelTypesSource,
  'export interface RivalPlayer {',
  [
    'export interface DuelSettlement {',
    '  playerWon: boolean;',
    '  playerDelta: number;',
    '  rivalDelta: number;',
    '  winnerXpAwarded: number;',
    '  loserXpLost: number;',
    '  playerPoints: number;',
    '  playerWeeklyPoints: number;',
    '  rivalPoints: number;',
    '  rivalWeeklyPoints: number;',
    '  playerDuelsPlayed: number;',
    '  playerDuelsWon: number;',
    '  playerDuelsPlayedToday: number;',
    '  playerDuelsWonToday: number;',
    '  weekStartUtc: string;',
    '}',
    '',
    'export interface DuelHistoryEntry {',
    '  id: number;',
    '  challengerUsername: string;',
    '  challengerDisplayName: string;',
    '  opponentUsername: string;',
    '  opponentDisplayName: string;',
    '  winnerUsername: string;',
    '  winnerDisplayName: string;',
    '  loserUsername: string;',
    '  loserDisplayName: string;',
    '  winnerXpAwarded: number;',
    '  loserXpLost: number;',
    '  createdAt: string;',
    '}',
    '',
    'export interface RivalPlayer {',
  ].join(String.fromCharCode(10)),
  1,
  'add duel settlement and history types'
);
writeFileSync(duelTypesFile, duelTypesSource);

const duelSyncFile = path.join(app, 'src/utils/neriumSync.ts');
let duelSyncSource = readFileSync(duelSyncFile, 'utf8');
duelSyncSource = replaceExact(
  duelSyncSource,
  "import { RivalPlayer, GameState, AvatarIconId, AvatarFrameId } from '../types/game';",
  "import { RivalPlayer, GameState, AvatarIconId, AvatarFrameId, DuelHistoryEntry, DuelSettlement } from '../types/game';",
  1,
  'import duel sync types'
);
duelSyncSource += [
  '',
  'export async function recordNeriumDuel(rivalUsername: string, playerWon: boolean, duelId: string): Promise<DuelSettlement> {',
  '  const webSession = getDragonSession();',
  "  if (!webSession) throw new Error('Tu sesión ha caducado. Vuelve a entrar en el juego.');",
  "  const data = await post('/api/game', { game: 'dragon', action: 'record_duel', webSession, rivalUsername, playerWon, duelId });",
  '  if (!data?.ok) {',
  '    const messages: Record<string, string> = {',
  "      daily_duel_limit_reached: 'Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.',",
  "      rival_not_found: 'No se ha podido localizar la cuenta del rival. Actualiza la clasificación e inténtalo de nuevo.',",
  "      self_duel_not_allowed: 'No puedes desafiarte a ti mismo.',",
  "      duel_id_conflict: 'Este duelo ya fue registrado con otro resultado.',",
  '    };',
  "    throw new Error(messages[String(data?.error)] || 'No se pudo registrar el resultado del duelo. Inténtalo de nuevo.');",
  '  }',
  '  return {',
  '    playerWon: !!data.playerWon,',
  '    playerDelta: Number(data.playerDelta) || 0,',
  '    rivalDelta: Number(data.rivalDelta) || 0,',
  '    winnerXpAwarded: Number(data.winnerXpAwarded) || 0,',
  '    loserXpLost: Number(data.loserXpLost) || 0,',
  '    playerPoints: Number(data.playerPoints) || 0,',
  '    playerWeeklyPoints: Number(data.playerWeeklyPoints) || 0,',
  '    rivalPoints: Number(data.rivalPoints) || 0,',
  '    rivalWeeklyPoints: Number(data.rivalWeeklyPoints) || 0,',
  '    playerDuelsPlayed: Number(data.playerDuelsPlayed) || 0,',
  '    playerDuelsWon: Number(data.playerDuelsWon) || 0,',
  '    playerDuelsPlayedToday: Number(data.playerDuelsPlayedToday) || 0,',
  '    playerDuelsWonToday: Number(data.playerDuelsWonToday) || 0,',
  "    weekStartUtc: String(data.weekStartUtc || ''),",
  '  };',
  '}',
  '',
  'export async function fetchNeriumDuelHistory(): Promise<DuelHistoryEntry[] | null> {',
  '  const webSession = getDragonSession();',
  '  if (!webSession) return null;',
  '  try {',
  "    const data = await post('/api/game', { game: 'dragon', action: 'duel_history', webSession });",
  '    if (!data?.ok || !Array.isArray(data.duels)) return null;',
  '    return data.duels.map((row: any) => ({',
  '      id: Number(row.id) || 0,',
  "      challengerUsername: String(row.challenger_username || ''),",
  "      challengerDisplayName: String(row.challenger_display_name || row.challenger_username || 'Jugador'),",
  "      opponentUsername: String(row.opponent_username || ''),",
  "      opponentDisplayName: String(row.opponent_display_name || row.opponent_username || 'Jugador'),",
  "      winnerUsername: String(row.winner_username || ''),",
  "      winnerDisplayName: String(row.winner_display_name || row.winner_username || 'Jugador'),",
  "      loserUsername: String(row.loser_username || ''),",
  "      loserDisplayName: String(row.loser_display_name || row.loser_username || 'Jugador'),",
  '      winnerXpAwarded: Number(row.winner_xp_awarded) || 0,',
  '      loserXpLost: Number(row.loser_xp_lost) || 0,',
  "      createdAt: String(row.created_at || ''),",
  '    }));',
  '  } catch {',
  '    return null;',
  '  }',
  '}',
  '',
].join(String.fromCharCode(10));
writeFileSync(duelSyncFile, duelSyncSource);

const duelModalFile = path.join(app, 'src/components/DuelModal.tsx');
let duelModalSource = readFileSync(duelModalFile, 'utf8');
duelModalSource = replaceExact(duelModalSource, "import { RivalPlayer } from '../types/game';", "import { DuelSettlement, RivalPlayer } from '../types/game';", 1, 'import duel settlement type');
duelModalSource = replaceExact(duelModalSource, '  onDuelFinished: (rival: RivalPlayer, won: boolean, xpEarned: number) => void;', '  onDuelFinished: (rival: RivalPlayer, won: boolean, duelId: string) => Promise<DuelSettlement>;', 1, 'make duel settlement asynchronous');
duelModalSource = replaceExact(duelModalSource, "const [phase, setPhase] = useState<'ready' | 'playing' | 'round_result' | 'finished'>('ready');", "const [phase, setPhase] = useState<'ready' | 'playing' | 'round_result' | 'settling' | 'settlement_error' | 'finished'>('ready');", 1, 'add duel settlement phases');
duelModalSource = replaceExact(
  duelModalSource,
  '  const [timeLeftMs, setTimeLeftMs] = useState(8000);',
  [
    '  const [timeLeftMs, setTimeLeftMs] = useState(8000);',
    '  const [settlement, setSettlement] = useState<DuelSettlement | null>(null);',
    "  const [settlementError, setSettlementError] = useState('');",
    "  const duelIdRef = useRef('');",
    '  const submittingRef = useRef(false);',
  ].join(String.fromCharCode(10)),
  1,
  'add duel settlement state'
);
duelModalSource = replaceExact(duelModalSource, "    setRoundMessage('');\n  }, [rival]);", "    setRoundMessage('');\n    setSettlement(null);\n    setSettlementError('');\n    duelIdRef.current = '';\n    submittingRef.current = false;\n  }, [rival]);", 1, 'reset settlement state for each rival');
duelModalSource = replaceExact(
  duelModalSource,
  '  if (!rival) return null;\n\n  // Rival difficulty scales mildly with rival points',
  [
    '  if (!rival) return null;',
    '',
    '  const submitDuelResult = async (finalWon: boolean) => {',
    '    if (submittingRef.current) return;',
    '    submittingRef.current = true;',
    '    if (!duelIdRef.current) {',
    "      duelIdRef.current = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'",
    '        ? crypto.randomUUID()',
    "        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => { const random = Math.random() * 16 | 0; return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16); });",
    '    }',
    "    setPhase('settling');",
    '    try {',
    '      const result = await onDuelFinished(rival, finalWon, duelIdRef.current);',
    '      setSettlement(result);',
    "      setPhase('finished');",
    '    } catch (error) {',
    '      submittingRef.current = false;',
    "      setSettlementError(error instanceof Error ? error.message : 'No se pudo registrar el duelo.');",
    "      setPhase('settlement_error');",
    '    }',
    '  };',
    '',
    '  // Rival difficulty scales mildly with rival points',
  ].join(String.fromCharCode(10)),
  1,
  'add idempotent duel submission'
);
duelModalSource = replaceExact(
  duelModalSource,
  [
    '      const finalWon = nextPlayer > nextRival;',
    '      const xpEarned = finalWon ? 85 + Math.round(rival.points * 0.02) : 15;',
    "      setPhase('finished');",
    '      if (finalWon) soundEngine.playCritical();',
    '      onDuelFinished(rival, finalWon, xpEarned);',
  ].join(String.fromCharCode(10)),
  [
    '      const finalWon = nextPlayer > nextRival;',
    '      if (finalWon) soundEngine.playCritical();',
    '      void submitDuelResult(finalWon);',
  ].join(String.fromCharCode(10)),
  1,
  'settle duel through the server'
);
const readyOld = [
"        {phase === 'ready' && (",
'          <div className="mt-5 text-center">',
'            <p className="text-sm text-[#DED0D3]">',
'              Responde con precisión y más rápido que <strong className="text-white">{rival.displayName}</strong>{\' \'}',
'              ({rival.points} XP) para llevarte la victoria y escalar posiciones.',
'            </p>',
'            <button',
'              type="button"',
'              onClick={() => {',
"                soundEngine.playTone(640, 0.14, 'triangle');",
"                setPhase('playing');",
'              }}',
'              className="mt-5 w-full rounded-xl bg-[#E62E3D] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"',
'            >',
'              Iniciar duelo ahora',
'            </button>',
'          </div>',
'        )}',
].join(String.fromCharCode(10));
const readyNew = [
"        {phase === 'ready' && (",
'          <div className="mt-5 text-center">',
'            <p className="text-sm text-[#DED0D3]">',
'              Responde con precisión y más rápido que <strong className="text-white">{rival.displayName}</strong>{\' \'}',
'              ({rival.points} XP) para llevarte la victoria y escalar posiciones.',
'            </p>',
'            <div className="mt-4 rounded-xl border border-[#5B3820] bg-[#21150F] p-3 text-left">',
'              <h3 className="text-xs font-bold uppercase tracking-wide text-[#FDE68A]">Reglas y puntuación del duelo</h3>',
'              <p className="mt-2 text-xs leading-relaxed text-[#F5E7D5]"><strong className="text-[#34D399]"><img className="inline h-5 w-5" alt="" src={import.meta.env.BASE_URL+"iconos/1f3c6.svg"}/> Victoria:</strong> tú ganas +85 XP y el 2 % de los XP actuales del rival; el rival pierde 15 XP.</p>',
'              <p className="mt-2 text-xs leading-relaxed text-[#F5E7D5]"><strong className="text-[#F87171]"><img className="inline h-5 w-5" alt="" src={import.meta.env.BASE_URL+"iconos/1f480.svg"}/> Derrota:</strong> tú pierdes 15 XP; el rival gana +85 XP y el 2 % de tus XP actuales.</p>',
'              <p className="mt-2 text-[11px] text-[#C8B7BA]">El 2 % se calcula sobre los puntos del jugador que pierde. Nadie puede bajar de 0 XP; si tiene menos de 15, solo pierde lo que le quede.</p>',
'            </div>',
'            <button',
'              type="button"',
'              onClick={() => {',
"                soundEngine.playTone(640, 0.14, 'triangle');",
"                setPhase('playing');",
'              }}',
'              className="mt-5 w-full rounded-xl bg-[#E62E3D] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"',
'            >',
'              Aceptar reglas e iniciar duelo',
'            </button>',
'          </div>',
'        )}',
].join(String.fromCharCode(10));
duelModalSource = replaceExact(duelModalSource, readyOld, readyNew, 1, 'show duel rules before start');
duelModalSource = replaceExact(
  duelModalSource,
  "        {phase === 'finished' && (",
  [
    "        {phase === 'settling' && (",
    '          <div className="mt-6 rounded-xl border border-[#3C2630] bg-[#1A1014] p-5 text-center">',
    '            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#5B303A] border-t-[#F59E0B]" />',
    '            <p className="mt-3 text-sm font-semibold text-white">Registrando el resultado y actualizando los puntos...</p>',
    '          </div>',
    '        )}',
    '',
    "        {phase === 'settlement_error' && (",
    '          <div className="mt-5 rounded-xl border border-[#6B2932] bg-[#241015] p-4 text-center">',
    '            <p className="text-sm font-semibold text-[#FCA5A5]">No se ha podido registrar el duelo</p>',
    '            <p className="mt-2 text-xs text-[#E8C9CE]">{settlementError}</p>',
    '            <button type="button" onClick={() => void submitDuelResult(playerWins > rivalWins)} className="mt-4 w-full rounded-xl bg-[#E62E3D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#F43F5E]">Reintentar registro</button>',
    '          </div>',
    '        )}',
    '',
    "        {phase === 'finished' && (",
  ].join(String.fromCharCode(10)),
  1,
  'show duel settlement status'
);
const finishedStart = duelModalSource.indexOf("        {phase === 'finished' && (");
const finishedEnd = duelModalSource.indexOf('\n      </div>\n    </div>\n  );', finishedStart);
if (finishedStart < 0 || finishedEnd < 0) throw new Error('Could not locate finished duel panel.');
const finishedNew = [
"        {phase === 'finished' && settlement && (",
'          <div className="mt-5 text-center">',
'            <Trophy',
'              className={settlement.playerWon ? "mx-auto h-9 w-9 text-[#F59E0B]" : "mx-auto h-9 w-9 text-[#9C8489]"}',
'              aria-hidden="true"',
'            />',
'            <h3 className="font-display mt-2 text-xl font-bold text-white">',
"              {settlement.playerWon ? '¡Victoria en el duelo!' : 'Derrota en el duelo'}",
'            </h3>',
'            <p className="mt-1 text-sm text-[#DED0D3]">{roundMessage}</p>',
'            <div className="mt-3 rounded-xl border border-[#341A20] bg-[#190F12] p-3 text-sm">',
'              <p className="font-semibold text-white">Tu resultado: <span className={settlement.playerDelta >= 0 ? "text-[#34D399]" : "text-[#F87171]"}>{settlement.playerDelta > 0 ? "+" : ""}{settlement.playerDelta} XP</span></p>',
'              <p className="mt-1 text-xs text-[#C8B7BA]">{rival.displayName}: <span className={settlement.rivalDelta >= 0 ? "text-[#34D399]" : "text-[#F87171]"}>{settlement.rivalDelta > 0 ? "+" : ""}{settlement.rivalDelta} XP</span></p>',
'            </div>',
'            <button type="button" onClick={onClose} className="mt-4 w-full rounded-xl border border-[#4D222B] bg-[#221216] px-5 py-2.5 text-sm font-bold text-white hover:border-[#E62E3D]">Volver a la clasificación</button>',
'          </div>',
'        )}',
].join(String.fromCharCode(10));
duelModalSource = duelModalSource.slice(0, finishedStart) + finishedNew + duelModalSource.slice(finishedEnd);
writeFileSync(duelModalFile, duelModalSource);

const duelAppFilePath = path.join(app, 'src/App.tsx');
let duelAppSource = readFileSync(duelAppFilePath, 'utf8');
duelAppSource = replaceExact(duelAppSource, "import { shareNeriumAchievements } from './utils/neriumSync';", "import { fetchNeriumDuelHistory, recordNeriumDuel, shareNeriumAchievements } from './utils/neriumSync';", 1, 'import duel history API helpers');
duelAppSource = replaceExact(
  duelAppSource,
  '  DailyActionId,\n  DailyMissionDef,\n  DragonAuraId,',
  '  DailyActionId,\n  DailyMissionDef,\n  DuelHistoryEntry,\n  DuelSettlement,\n  DragonAuraId,',
  1,
  'import duel history and settlement types'
);
duelAppSource = replaceExact(
  duelAppSource,
  '  const [duelRival, setDuelRival] = useState<RivalPlayer | null>(null);',
  [
    '  const [duelRival, setDuelRival] = useState<RivalPlayer | null>(null);',
    '  const [duelHistory, setDuelHistory] = useState<DuelHistoryEntry[]>([]);',
    '  const [duelHistoryLoading, setDuelHistoryLoading] = useState(false);',
  ].join(String.fromCharCode(10)),
  1,
  'add duel history UI state'
);
duelAppSource = replaceExact(
  duelAppSource,
  '  const toastTimerRef = useRef<number | null>(null);',
  [
    '  const toastTimerRef = useRef<number | null>(null);',
    '',
    '  const refreshDuelHistory = useCallback(async () => {',
    '    setDuelHistoryLoading(true);',
    '    try {',
    '      const records = await fetchNeriumDuelHistory();',
    '      if (records) setDuelHistory(records);',
    '    } finally {',
    '      setDuelHistoryLoading(false);',
    '    }',
    '  }, []);',
  ].join(String.fromCharCode(10)),
  1,
  'add on-demand duel history refresh'
);

const duelHandlerStart = duelAppSource.indexOf('  const handleDuelFinished =');
const duelHandlerEnd = duelAppSource.indexOf('\n  const handleShareAchievements', duelHandlerStart);
if (duelHandlerStart < 0 || duelHandlerEnd < 0) throw new Error('Could not locate handleDuelFinished in App.tsx');
const newDuelHandler = [
  '  const handleDuelFinished = async (rival: RivalPlayer, won: boolean, duelId: string): Promise<DuelSettlement> => {',
  '    if ((state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit) {',
  "      throw new Error('Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.');",
  '    }',
  '    const settlement = await recordNeriumDuel(rival.username, won, duelId);',
  "    spawnPopup(won ? 'Duelo ganado · +' + settlement.winnerXpAwarded + ' XP' : 'Duelo perdido · -' + settlement.loserXpLost + ' XP', 'duel');",
  '    setState((prev) =>',
  '      evaluateAchievements({',
  '        ...prev,',
  '        points: settlement.playerPoints,',
  '        weeklyPoints: settlement.playerWeeklyPoints,',
  '        duelsPlayed: settlement.playerDuelsPlayed,',
  '        duelsWon: settlement.playerDuelsWon,',
  '        fury: Math.min(100, prev.fury + (won ? 35 : 10)),',
  '        dailyMissions: {',
  '          ...prev.dailyMissions,',
  '          duelsPlayedToday: settlement.playerDuelsPlayedToday,',
  '          duelsWonToday: settlement.playerDuelsWonToday,',
  '        },',
  '        rivals: prev.rivals.map((entry) =>',
  '          entry.username.toLowerCase() === rival.username.toLowerCase()',
  '            ? { ...entry, points: settlement.rivalPoints, weeklyPoints: settlement.rivalWeeklyPoints, duelsWon: won ? entry.duelsWon : entry.duelsWon + 1 }',
  '            : entry',
  '        ),',
  '      })',
  '    );',
  '    const board = await fetchNeriumLeaderboard();',
  '    if (board) setState((prev) => ({ ...prev, rivals: board }));',
  '    await refreshDuelHistory();',
  '    return settlement;',
  '  };',
].join(String.fromCharCode(10));
duelAppSource = duelAppSource.slice(0, duelHandlerStart) + newDuelHandler + duelAppSource.slice(duelHandlerEnd);
duelAppSource = replaceExact(
  duelAppSource,
  '              playerBestCombo={state.bestCombo}\n              onChallengeRival=',
  '              playerBestCombo={state.bestCombo}\n              duelHistory={duelHistory}\n              duelHistoryLoading={duelHistoryLoading}\n              onRefreshDuelHistory={refreshDuelHistory}\n              onChallengeRival=',
  1,
  'connect weekly duel history panel'
);
writeFileSync(duelAppFilePath, duelAppSource);

console.log('[NERIUM] Duel settlement API and duel modal rules installed.');


// Weekly Dragon duel ledger panel.
const leaderboardFile = path.join(app, 'src/components/LeaderboardPanel.tsx');
let leaderboardSource = readFileSync(leaderboardFile, 'utf8');
leaderboardSource = replaceExact(
  leaderboardSource,
  "import { AvatarFrameId, AvatarIconId, LeaderboardFilter, RivalPlayer } from '../types/game';",
  "import { AvatarFrameId, AvatarIconId, DuelHistoryEntry, LeaderboardFilter, RivalPlayer } from '../types/game';",
  1,
  'import duel history row type'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  '  playerBestCombo: number;\n  onChallengeRival: (rival: RivalPlayer) => void;',
  '  playerBestCombo: number;\n  duelHistory: DuelHistoryEntry[];\n  duelHistoryLoading: boolean;\n  onRefreshDuelHistory: () => void;\n  onChallengeRival: (rival: RivalPlayer) => void;',
  1,
  'add duel history panel props'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  '  playerBestCombo,\n  onChallengeRival,',
  '  playerBestCombo,\n  duelHistory,\n  duelHistoryLoading,\n  onRefreshDuelHistory,\n  onChallengeRival,',
  1,
  'read duel history panel props'
);

leaderboardSource = replaceExact(
  leaderboardSource,
  '<h2 className="font-display text-xl font-bold text-white">Clasificación en vivo</h2>',
  '<h2 className="font-display text-xl font-bold text-white">{filter === "duels" ? "Duelos de esta semana" : "Clasificación en vivo"}</h2>',
  1,
  'dynamic leaderboard heading'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  '          <span className="font-mono-num text-xs font-semibold text-[#C8B7BA]">\n            Tu puesto: #{playerIndex + 1} de {rankedList.length}\n          </span>',
  '          {filter !== "duels" && (\n            <span className="font-mono-num text-xs font-semibold text-[#C8B7BA]">\n              Tu puesto: #{playerIndex + 1} de {rankedList.length}\n            </span>\n          )}',
  1,
  'hide rank position on duel history tab'
);
const calloutStart = leaderboardSource.indexOf('        <div className="mt-3 rounded-xl border border-[#351B20]');
const calloutEnd = leaderboardSource.indexOf('\n\n        <div className="mt-3 grid grid-cols-3', calloutStart);
if (calloutStart < 0 || calloutEnd < 0) throw new Error('Could not locate leaderboard rank callout.');
const callout = leaderboardSource.slice(calloutStart, calloutEnd);
leaderboardSource = leaderboardSource.slice(0, calloutStart) + "{filter !== 'duels' && (\n" + callout + "\n        )}" + leaderboardSource.slice(calloutEnd);
leaderboardSource = replaceExact(
  leaderboardSource,
  '<div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-[#0A0708] p-1">',
  '<div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-[#0A0708] p-1">',
  1,
  'make room for weekly duels tab'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  "              ['streak', 'Rachas'],",
  "              ['streak', 'Rachas'],\n              ['duels', 'Duelos'],",
  1,
  'add duels tab'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  '                setPage(0);\n              }}',
  "                setPage(0);\n                if (key === 'duels') onRefreshDuelHistory();\n              }}",
  1,
  'load duel history when selected'
);
const duelTable = [
  "          {filter === 'duels' && (",
  '            <div className="space-y-2">',
  '              <p className="text-[11px] text-[#A89297]">Registro semanal · se renueva cada lunes (UTC).</p>',
  '              {duelHistoryLoading ? (',
  '                <p className="py-6 text-center text-xs text-[#A89297]">Cargando duelos...</p>',
  '              ) : duelHistory.length ? (',
  '                <div className="max-h-[340px] overflow-auto rounded-xl border border-[#2D181D]">',
  '                  <table className="w-full min-w-[430px] text-left text-xs">',
  '                    <thead className="sticky top-0 bg-[#211217] text-[#C8B7BA]">',
  '                      <tr>',
  '                        <th className="px-3 py-2 font-semibold">Hora</th>',
  '                        <th className="px-3 py-2 font-semibold">Ganador</th>',
  '                        <th className="px-3 py-2 font-semibold">Perdedor</th>',
  '                        <th className="px-3 py-2 font-semibold">XP (+ / −)</th>',
  '                      </tr>',
  '                    </thead>',
  '                    <tbody>',
  '                      {duelHistory.map((duel) => (',
  '                        <tr key={duel.id} className="border-t border-[#2D181D] text-[#E8DADD]">',
  "                          <td className='whitespace-nowrap px-3 py-2 text-[#A89297]'>{new Date(duel.createdAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>",
  '                          <td className="px-3 py-2 font-semibold text-[#34D399]">{duel.winnerDisplayName}</td>',
  '                          <td className="px-3 py-2">{duel.loserDisplayName}</td>',
  '                          <td className="whitespace-nowrap px-3 py-2 font-mono-num"><span className="text-[#34D399]">+{duel.winnerXpAwarded}</span><span className="text-[#A89297]"> / </span><span className="text-[#F87171]">−{duel.loserXpLost}</span></td>',
  '                        </tr>',
  '                      ))}',
  '                    </tbody>',
  '                  </table>',
  '                </div>',
  '              ) : (',
  '                <p className="rounded-xl border border-[#2D181D] bg-[#160F11] px-3 py-6 text-center text-xs text-[#A89297]">Todavía no hay duelos registrados esta semana.</p>',
  '              )}',
  '              <button type="button" onClick={onRefreshDuelHistory} disabled={duelHistoryLoading} className="w-full rounded-lg border border-[#3C1D24] bg-[#1A0F12] px-3 py-2 text-xs font-semibold text-[#D9C4C8] hover:border-[#E62E3D] disabled:opacity-50">Actualizar registro</button>',
  '            </div>',
  '          )}',
].join(String.fromCharCode(10));
leaderboardSource = replaceExact(
  leaderboardSource,
  '        <div className="mt-3 space-y-2">\n          {visibleRows.map((entry, idx) => {',
  '        <div className="mt-3 space-y-2">\n' + duelTable + "\n          {filter !== 'duels' && visibleRows.map((entry, idx) => {",
  1,
  'render weekly duel history table'
);
leaderboardSource = replaceExact(
  leaderboardSource,
  '            {nextLeague ? (',
  "            {filter === 'duels' ? (\n              <span className=\"text-[#B89FA4]\">Registro semanal · reinicio automático cada lunes (UTC).</span>\n            ) : nextLeague ? (",
  1,
  'show weekly reset note for duel history'
);
leaderboardSource = replaceExact(leaderboardSource, '              disabled={safePage === 0}', "              disabled={filter === 'duels' || safePage === 0}", 1, 'disable duel history pagination previous');
leaderboardSource = replaceExact(leaderboardSource, '              disabled={safePage >= totalPages - 1}', "              disabled={filter === 'duels' || safePage >= totalPages - 1}", 1, 'disable duel history pagination next');
writeFileSync(leaderboardFile, leaderboardSource);

console.log('[NERIUM] Weekly Dragon duel ledger panel installed.');


import {
  AchievementDef,
  AvatarFrameDef,
  AvatarIconDef,
  DailyMissionDef,
  DragonAura,
  LeagueInfo,
  MinigameId,
  RivalPlayer,
  WheelSector,
} from '../types/game';

export const AVATAR_ICONS: AvatarIconDef[] = [
  { id: 'dragon', name: 'Dragón', bgHex: '#3B0D16', accentHex: '#FF5F6E' },
  { id: 'phoenix', name: 'Fénix', bgHex: '#3A180B', accentHex: '#FB923C' },
  { id: 'knight', name: 'Caballero', bgHex: '#1D2234', accentHex: '#93C5FD' },
  { id: 'mage', name: 'Alquimista', bgHex: '#27133B', accentHex: '#C084FC' },
  { id: 'wolf', name: 'Lobo Ígneo', bgHex: '#2C1414', accentHex: '#FCA5A5' },
  { id: 'crown', name: 'Soberano', bgHex: '#332209', accentHex: '#FDE047' },
  { id: 'blade', name: 'Duelista', bgHex: '#0F2929', accentHex: '#2DD4BF' },
  { id: 'shield', name: 'Centinela', bgHex: '#132A1B', accentHex: '#4ADE80' },
];

export const AVATAR_FRAMES: AvatarFrameDef[] = [
  {
    id: 'iron',
    name: 'Hierro Volcánico',
    requirementText: 'Disponible desde el inicio',
    borderGradient: 'linear-gradient(135deg, #64748B, #334155)',
    glowHex: 'rgba(100,116,139,0.28)',
    checkUnlocked: () => true,
  },
  {
    id: 'bronze',
    name: 'Bronce Forjado',
    requirementText: 'Alcanza 250 XP (Liga Plata)',
    borderGradient: 'linear-gradient(135deg, #F59E0B, #92400E)',
    glowHex: 'rgba(245,158,11,0.35)',
    checkUnlocked: (s) => s.points >= 250,
  },
  {
    id: 'solar',
    name: 'Corona Solar',
    requirementText: 'Alcanza 650 XP (Liga Oro)',
    borderGradient: 'linear-gradient(135deg, #FEF08A, #D97706, #F59E0B)',
    glowHex: 'rgba(250,204,21,0.45)',
    checkUnlocked: (s) => s.points >= 650,
  },
  {
    id: 'crimson_duel',
    name: 'Sangre de Duelo',
    requirementText: 'Gana 3 duelos directos',
    borderGradient: 'linear-gradient(135deg, #FF5F6E, #9F1239, #FB7185)',
    glowHex: 'rgba(230,46,61,0.5)',
    checkUnlocked: (s) => s.duelsWon >= 3,
  },
  {
    id: 'obsidian_rune',
    name: 'Obsidiana Rúnica',
    requirementText: 'Combo ×5 o 2.300 XP',
    borderGradient: 'linear-gradient(135deg, #C084FC, #581C87, #E879F9)',
    glowHex: 'rgba(168,85,247,0.5)',
    checkUnlocked: (s) => s.bestCombo >= 5 || s.points >= 2300,
  },
  {
    id: 'ancestral',
    name: 'Llama Ancestral',
    requirementText: 'Racha de 7 días o 3.800 XP',
    borderGradient: 'linear-gradient(135deg, #38BDF8, #FDE047, #E62E3D)',
    glowHex: 'rgba(56,189,248,0.55)',
    checkUnlocked: (s) => s.streak >= 7 || s.points >= 3800,
  },
  {
    id: 'rank_gold',
    name: 'Podio · Oro',
    requirementText: 'Quedar 1.º en la clasificación global',
    borderGradient: 'linear-gradient(135deg, #FFF1A8, #E5A900, #9A5A00)',
    glowHex: 'rgba(245,197,66,0.62)',
    checkUnlocked: (s) => s.unlockedRankFrames.includes('gold'),
  },
  {
    id: 'rank_silver',
    name: 'Podio · Plata',
    requirementText: 'Quedar 2.º en la clasificación global',
    borderGradient: 'linear-gradient(135deg, #FFFFFF, #AAB7C5, #64748B)',
    glowHex: 'rgba(203,213,225,0.58)',
    checkUnlocked: (s) => s.unlockedRankFrames.includes('silver'),
  },
  {
    id: 'rank_bronze',
    name: 'Podio · Bronce',
    requirementText: 'Quedar 3.º en la clasificación global',
    borderGradient: 'linear-gradient(135deg, #F7C39A, #B86B35, #743B1D)',
    glowHex: 'rgba(196,122,69,0.58)',
    checkUnlocked: (s) => s.unlockedRankFrames.includes('bronze'),
  },
];

export const PLAYER_TITLES = [
  { id: 'Aprendiz del Nido', minXp: 0, minDuels: 0 },
  { id: 'Domador de Brasas', minXp: 250, minDuels: 0 },
  { id: 'Gladiador Carmesí', minXp: 0, minDuels: 1 },
  { id: 'Cazador de Runas', minXp: 650, minDuels: 0 },
  { id: 'Campeón del Grupo', minXp: 1300, minDuels: 3 },
  { id: 'Leyenda Ancestral', minXp: 3800, minDuels: 5 },
];

export const LEAGUES: LeagueInfo[] = [
  { id: 'bronze', name: 'Bronce Ígneo', minXp: 0, multiplier: 1.0, accentHex: '#CD7F32', unlocksAura: 'crimson' },
  { id: 'silver', name: 'Plata Templada', minXp: 5000, multiplier: 1.15, accentHex: '#CBD5E1' },
  { id: 'gold', name: 'Oro Solar', minXp: 13000, multiplier: 1.3, accentHex: '#F59E0B', unlocksAura: 'solar' },
  { id: 'ruby', name: 'Rubí Carmesí', minXp: 26000, multiplier: 1.45, accentHex: '#EF4444' },
  { id: 'obsidian', name: 'Obsidiana Abisal', minXp: 46000, multiplier: 1.65, accentHex: '#A855F7', unlocksAura: 'abyss' },
  { id: 'legend', name: 'Leyenda NERIUM', minXp: 76000, multiplier: 2.0, accentHex: '#38BDF8', unlocksAura: 'arcane' },
];

export const DRAGON_AURAS: DragonAura[] = [
  {
    id: 'crimson',
    name: 'Fuego Carmesí',
    description: 'Llamas volcánicas clásicas de NERIUM.',
    primaryHex: '#E62E3D',
    secondaryHex: '#FF8A65',
    glowHex: '#D91B2C',
    requiredLeague: 'bronze',
  },
  {
    id: 'solar',
    name: 'Oro Solar',
    description: 'Desbloqueada al alcanzar la Liga Oro Solar.',
    primaryHex: '#F59E0B',
    secondaryHex: '#FDE68A',
    glowHex: '#D97706',
    requiredLeague: 'gold',
  },
  {
    id: 'abyss',
    name: 'Sombra Abisal',
    description: 'Desbloqueada en la Liga Obsidiana Abisal.',
    primaryHex: '#9333EA',
    secondaryHex: '#E879F9',
    glowHex: '#7E22CE',
    requiredLeague: 'obsidian',
  },
  {
    id: 'arcane',
    name: 'Escarcha Arcana',
    description: 'Aura suprema de la Liga Leyenda NERIUM.',
    primaryHex: '#0EA5E9',
    secondaryHex: '#A5F3FC',
    glowHex: '#0284C7',
    requiredLeague: 'legend',
  },
];

export const INITIAL_RIVALS: RivalPlayer[] = [
  {
    id: 'rival-1',
    username: 'Kael_Fuego',
    displayName: 'Kael Ignis',
    points: 2950,
    weeklyPoints: 740,
    streak: 14,
    duelsWon: 19,
    bestCombo: 9,
    aura: 'abyss',
    avatarIcon: 'dragon',
    avatarFrame: 'obsidian_rune',
  },
  {
    id: 'rival-2',
    username: 'Valkiria_N',
    displayName: 'Valkiria N.',
    points: 2180,
    weeklyPoints: 610,
    streak: 11,
    duelsWon: 14,
    bestCombo: 7,
    aura: 'solar',
    avatarIcon: 'phoenix',
    avatarFrame: 'crimson_duel',
  },
  {
    id: 'rival-3',
    username: 'Drako_99',
    displayName: 'Drako 99',
    points: 1420,
    weeklyPoints: 480,
    streak: 8,
    duelsWon: 10,
    bestCombo: 6,
    aura: 'solar',
    avatarIcon: 'blade',
    avatarFrame: 'solar',
  },
  {
    id: 'rival-4',
    username: 'Lyra_Ceniza',
    displayName: 'Lyra Ceniza',
    points: 890,
    weeklyPoints: 340,
    streak: 6,
    duelsWon: 7,
    bestCombo: 5,
    aura: 'crimson',
    avatarIcon: 'mage',
    avatarFrame: 'solar',
  },
  {
    id: 'rival-5',
    username: 'Soren_Ash',
    displayName: 'Soren Ash',
    points: 460,
    weeklyPoints: 215,
    streak: 4,
    duelsWon: 4,
    bestCombo: 4,
    aura: 'crimson',
    avatarIcon: 'knight',
    avatarFrame: 'bronze',
  },
  {
    id: 'rival-6',
    username: 'Nyx_Ember',
    displayName: 'Nyx Ember',
    points: 210,
    weeklyPoints: 130,
    streak: 3,
    duelsWon: 2,
    bestCombo: 3,
    aura: 'crimson',
    avatarIcon: 'wolf',
    avatarFrame: 'iron',
  },
  {
    id: 'rival-7',
    username: 'Tarek_Pyro',
    displayName: 'Tarek Pyro',
    points: 95,
    weeklyPoints: 95,
    streak: 2,
    duelsWon: 1,
    bestCombo: 2,
    aura: 'crimson',
    avatarIcon: 'shield',
    avatarFrame: 'iron',
  },
];

export const DAILY_EVENTS_BY_WEEKDAY = [
  { title: 'Domingo Ancestral', bonusLabel: '+35% XP en todos los retos', xpMultiplier: 1.35, focusGame: 'quiz' as MinigameId },
  { title: 'Lunes de Impulso', bonusLabel: 'Doble carga de Furia al acertar', xpMultiplier: 1.15, focusGame: 'memory' as MinigameId },
  { title: 'Martes de Reflejos', bonusLabel: '+30% XP en Caza de Runas', xpMultiplier: 1.2, focusGame: 'reflex' as MinigameId },
  { title: 'Miércoles de Fortuna', bonusLabel: '+1 tirada extra al completar misiones', xpMultiplier: 1.15, focusGame: 'memory' as MinigameId },
  { title: 'Jueves de Duelos', bonusLabel: 'Gloria extra en duelos directos', xpMultiplier: 1.2, focusGame: 'quiz' as MinigameId },
  { title: 'Viernes de Furia', bonusLabel: 'Combos escalan más rápido', xpMultiplier: 1.25, focusGame: 'reflex' as MinigameId },
  { title: 'Sábado del Tesoro', bonusLabel: '+40% XP en Campaña Diaria', xpMultiplier: 1.4, focusGame: 'memory' as MinigameId },
];

export function getTodayEvent() {
  const day = new Date().getUTCDay();
  return DAILY_EVENTS_BY_WEEKDAY[day] || DAILY_EVENTS_BY_WEEKDAY[0];
}

export const STREAK_CALENDAR_REWARDS = [
  { day: 1, label: '+25 XP', xp: 25, spins: 0, fury: 15 },
  { day: 2, label: '+35 XP', xp: 35, spins: 0, fury: 25 },
  { day: 3, label: '+1 tirada', xp: 20, spins: 1, fury: 20 },
  { day: 4, label: '+50 XP', xp: 50, spins: 0, fury: 35 },
  { day: 5, label: 'Furia 100%', xp: 40, spins: 0, fury: 100 },
  { day: 6, label: '+1 tirada ×2', xp: 60, spins: 1, fury: 40 },
  { day: 7, label: 'Cofre +140 XP', xp: 140, spins: 1, fury: 100 },
];

export const DAILY_MISSIONS: DailyMissionDef[] = [
  { id: 'daily_3_wins', title: 'Racha de victorias', target: 3, rewardXp: 45, rewardSpins: 1, metric: 'minigames_won' },
  { id: 'daily_combo_3', title: 'Alcanza combo ×3', target: 3, rewardXp: 40, rewardSpins: 1, metric: 'combo_reached' },
  { id: 'daily_duel_1', title: 'Gana 1 duelo directo', target: 1, rewardXp: 60, rewardSpins: 1, metric: 'duels_won' },
  { id: 'daily_care_3', title: 'Cuida al dragón 3 veces', target: 3, rewardXp: 35, rewardSpins: 0, metric: 'actions_done' },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_spark', title: 'Primera Chispa', description: 'Suma tus primeros 600 XP cuidando al dragón.', rewardXp: 40, check: (s) => s.points >= 600 },
  { id: 'combo_5', title: 'Furia Encadenada', description: 'Alcanza un combo de 5 aciertos seguidos.', rewardXp: 70, check: (s) => s.bestCombo >= 5 },
  { id: 'duel_victor', title: 'Gladiador del Nido', description: 'Gana tu primer duelo directo contra un rival.', rewardXp: 90, check: (s) => s.duelsWon >= 1 },
  { id: 'silver_ascension', title: 'Ascenso a Plata', description: 'Llega a 5.000 XP y entra en Liga Plata Templada.', rewardXp: 80, check: (s) => s.points >= 5000 },
  { id: 'gold_ascension', title: 'Corona Solar', description: 'Alcanza 13.000 XP y desbloquea el aura Oro Solar.', rewardXp: 130, check: (s) => s.points >= 13000 },
  { id: 'streak_master', title: 'Llama Eterna', description: 'Consigue 5 victorias en duelos directos.', rewardXp: 160, check: (s) => s.duelsWon >= 5 },
];

export const WHEEL_SECTORS: WheelSector[] = [
  { label: '+75', shortDesc: 'Bote Dorado +75 XP', kind: 'jackpot', value: 75, color: '#D97706', textColor: '#FFFBEB' },
  { label: '+15', shortDesc: '+15 XP', kind: 'xp', value: 15, color: '#166534' },
  { label: '×2', shortDesc: 'Siguiente tirada ×2 + Giro gratis', kind: 'multiplier', value: 0, color: '#7C3AED' },
  { label: '−10', shortDesc: 'Trampa −10 XP', kind: 'penalty', value: -10, color: '#991B1B' },
  { label: '+35', shortDesc: '+35 XP', kind: 'xp', value: 35, color: '#1D4ED8' },
  { label: 'DUELO', shortDesc: '+1 duelo hoy', kind: 'extra_duel', value: 1, color: '#BE123C' },
  { label: '+25', shortDesc: '+25 XP', kind: 'xp', value: 25, color: '#0F766E' },
  { label: 'COFRE', shortDesc: 'Cofre misterioso (+30 a +90 XP)', kind: 'chest', value: 50, color: '#B45309' },
  { label: '−5', shortDesc: 'Chispa perdida −5 XP', kind: 'penalty', value: -5, color: '#7F1D1D' },
  { label: '+45', shortDesc: '+45 XP', kind: 'xp', value: 45, color: '#0369A1' },
  { label: '+1', shortDesc: '+1 Tirada Extra Gratis', kind: 'extra_spin', value: 1, color: '#4338CA' },
  { label: '+20', shortDesc: '+20 XP', kind: 'xp', value: 20, color: '#15803D' },
];

export const MEMORY_CRYSTALS = [
  { id: 'ruby', name: 'Rubí', hex: '#EF4444', noteHz: 523.25 },
  { id: 'sapphire', name: 'Zafiro', hex: '#3B82F6', noteHz: 587.33 },
  { id: 'emerald', name: 'Esmeralda', hex: '#10B981', noteHz: 659.25 },
  { id: 'amber', name: 'Ámbar', hex: '#F59E0B', noteHz: 783.99 },
  { id: 'amethyst', name: 'Amatista', hex: '#A855F7', noteHz: 880.0 },
  { id: 'cyan', name: 'Cian', hex: '#06B6D4', noteHz: 987.77 },
];

export const REFLEX_SHAPES = ['triángulo lleno','triángulo hueco','triángulo invertido lleno','triángulo invertido hueco','rombo lleno','rombo hueco','cuadrado lleno','cuadrado hueco','círculo lleno','círculo hueco','estrella','destello'];

export const MINIGAME_META: Record<
  MinigameId,
  {
    title: string;
    subtitle: string;
    xpBase: number;
    rulesIntro: string;
    rulesSteps: string[];
  }
> = {
  quiz: {
    title: 'Quiz Relámpago',
    subtitle: 'Contesta antes del límite y usa tu comodín 50/50 estratégico.',
    xpBase: 22,
    rulesIntro: 'Tienes 10 segundos en los niveles 1 y 2, 12 en los niveles 3 a 5 y 15 en los dos últimos.',
    rulesSteps: [
      'Responde en menos de 3 segundos para obtener +15 XP de bonus relámpago.',
      'En preguntas de cuatro opciones tienes un comodín 50/50 que elimina dos opciones incorrectas.',
      'Encadena aciertos para subir tu multiplicador de combo hasta ×2.5.',
    ],
  },
  food: {
    title: 'Cocina del Dragón',
    subtitle: 'Gira los rodillos y descubre el juego de hoy.',
    xpBase: 24,
    rulesIntro: 'Una tirada gratuita revela el mismo reto para todo el grupo. Completa sus siete niveles antes del reinicio diario.',
    rulesSteps: [
      'Receta secreta · Memoriza cuatro ingredientes en seis segundos y elígelos entre nueve.',
      'El ingrediente perdido · Lee la pista y toca el alimento que falta en la receta.',
      'Pedidos contrarreloj · Prepara cinco parejas en 30 segundos. Cada error resta tres segundos.',
      'Cocina mágica · Descifra la pista, elige tres ingredientes y prepara la poción.',
    ],
  },
  memory: {
    title: 'Memoria de Cristales',
    subtitle: 'Observa los cristales iluminarse con sonido y tócalos en orden.',
    xpBase: 26,
    rulesIntro: 'Memoriza la secuencia luminosa y reprodúcela paso a paso.',
    rulesSteps: [
      'Observa qué cristales se iluminan en secuencia antes de tocar.',
      'Toca los cristales exactamente en el mismo orden.',
      'Empiezas con secuencias cortas; la dificultad aumenta poco a poco hasta un máximo de 5 pasos.',
    ],
  },
  reflex: {
    title: 'Caza de Runas',
    subtitle: 'Encuentra todas las runas objetivo dentro del mismo panel.',
    xpBase: 24,
    rulesIntro: 'Encuentra todas las runas objetivo antes de que el reloj llegue a cero.',
    rulesSteps: [
      'Encuentra 2 o 3 runas iguales en un único panel; el tablero no cambia entre aciertos.',
      'Tu mejor marca en milisegundos queda guardada en el ranking.',
      'Un fallo en una runa incorrecta reinicia tu combo activo.',
    ],
  },
};

export function utcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function utcWeekStartKey(date = new Date()): string {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday)).toISOString().slice(0, 10);
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const result = items.slice();
  let state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function getLeagueForXp(xp: number): LeagueInfo {
  let current = LEAGUES[0];
  for (const league of LEAGUES) {
    if (xp >= league.minXp) {
      current = league;
    }
  }
  return current;
}

export function getNextLeague(xp: number): LeagueInfo | null {
  for (const league of LEAGUES) {
    if (xp < league.minXp) return league;
  }
  return null;
}

const DRAGON_LEVEL_XP_SCALE = 2000; // Four times the previous 500 XP scale
export function getDragonStage(totalGroupXp: number) {
  const safeTotal = Math.max(0, Number(totalGroupXp) || 0);
  let level = Math.max(1, Math.floor(Math.sqrt(safeTotal / DRAGON_LEVEL_XP_SCALE)) + 1);
  while (DRAGON_LEVEL_XP_SCALE * level * level <= safeTotal) level++;
  while (level > 1 && DRAGON_LEVEL_XP_SCALE * (level - 1) * (level - 1) > safeTotal) level--;

  const start = level <= 1 ? 0 : DRAGON_LEVEL_XP_SCALE * (level - 1) * (level - 1);
  const end = DRAGON_LEVEL_XP_SCALE * level * level;
  const current = Math.max(0, safeTotal - start);
  const needed = Math.max(1, end - start);

  let stageIndex = 1;
  let stageName = 'Huevo de Magma';
  if (level >= 21) {
    stageIndex = 5;
    stageName = 'Dragón Ancestral';
  } else if (level >= 16) {
    stageIndex = 4;
    stageName = 'Dragón Alado Alfa';
  } else if (level >= 11) {
    stageIndex = 3;
    stageName = 'Dragón Joven';
  } else if (level >= 6) {
    stageIndex = 2;
    stageName = 'Cría de Ceniza';
  }

  return {
    level,
    stageIndex,
    stageName,
    current,
    needed,
    remaining: Math.max(0, end - safeTotal),
    progressPct: Math.min(DRAGON_LEVEL_XP_SCALE, (current / needed) * DRAGON_LEVEL_XP_SCALE),
  };
}

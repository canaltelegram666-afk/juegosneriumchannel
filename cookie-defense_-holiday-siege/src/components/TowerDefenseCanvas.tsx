import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Clock,
  HelpCircle,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  CAMPAIGN_LEVEL_TUTORIALS,
  CORE_ACTIVE_COOKIES,
  ELF_SKINS,
  ENEMY_STATS,
  getDailyGrinchChallengeConfig,
  getUnlockedTowersForMatch,
  LEGENDARY_COOKIES,
  SYNERGY_COMBOS,
  TOWER_UNLOCK_LEVEL,
  TOWERS,
  WORLDS,
} from '../data/gameData';
import {
  ActiveCookieId,
  ElfSkinId,
  EnemyKind,
  GameMode,
  MatchSummary,
  PlayerProfile,
  TowerType,
} from '../types/game';
import { audioEngine } from '../utils/audio';
import {
  drawEnemySprite,
  drawFlyingSleigh,
  drawProjectileSprite,
  drawRudolphLaser,
  drawSpecialMapTile,
  drawTowerSprite,
} from '../utils/canvasSprites';
import { CounterattackMiniGame } from './CounterattackMiniGame';
import {
  ActiveCookieBadgeSvg,
  CookieArtSvg,
  ElfMentorSvg,
  TowerBadgeSvg,
} from './IconsAndArt';
import { TutorialSectionId } from './ManualAndTutorials';

interface TowerDefenseCanvasProps {
  mode: GameMode;
  levelNumber: number;
  profile: PlayerProfile;
  seenTutorials: Record<string, boolean>;
  onDismissTutorial: (section: TutorialSectionId) => void;
  onReopenTutorial: (section: TutorialSectionId) => void;
  onOpenManual: () => void;
  onNextLevel?: () => void;
  onMatchComplete: (
    summary: MatchSummary,
    dailyDeltas: { trapMice: number; noCookieSec: number; forestScore: number }
  ) => void;
  onCounterattackReward: (coins: number, unlockedSkin?: ElfSkinId) => void;
  onExit: () => void;
}

interface PlacedTower {
  id: number;
  type: TowerType;
  x: number;
  y: number;
  level: number;
  cooldown: number;
  chargeAnim: number; // 0..1 bow draw / charge
  frozen: boolean;
  shotCounter: number;
  synergies: string[];
}

interface ActiveEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  reward: number;
  radius: number;
  waypointIdx: number;
  frozenTimer: number;
  stunTimer: number;
  scaredTimer: number;
  blindTimer: number;
  burnTimer: number;
  poisonTimer: number;
  hidden: boolean;
  isBoss: boolean;
  onIce?: boolean;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  color: string;
  sourceType: TowerType;
  pierce: boolean;
  aoeRadius: number;
  isLaser?: boolean;
  targetX?: number;
  targetY?: number;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  isConfetti?: boolean;
}

interface DroppedCoin {
  id: number;
  x: number;
  y: number;
  value: number;
  age: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
}

export const TowerDefenseCanvas: React.FC<TowerDefenseCanvasProps> = ({
  mode,
  levelNumber,
  profile,
  seenTutorials,
  onDismissTutorial,
  onOpenManual,
  onNextLevel,
  onMatchComplete,
  onCounterattackReward,
  onExit,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const dailyConfig = useMemo(
    () => (mode === 'daily_grinch' ? getDailyGrinchChallengeConfig() : null),
    [mode]
  );

  const world = useMemo(() => {
    if (mode === 'daily_grinch' && dailyConfig) {
      return WORLDS[dailyConfig.worldIndex] || WORLDS[0];
    }
    if (mode === 'campaign') {
      const idx = Math.min(4, Math.max(0, Math.floor((levelNumber - 1) / 10)));
      return WORLDS[idx];
    }
    if (mode === 'event_mice') return WORLDS[2];
    if (mode === 'event_blizzard' || mode === 'flash') return WORLDS[3];
    if (mode === 'event_grinch' || mode === 'chaos') return WORLDS[4];
    if (mode === 'event_epic') return WORLDS[4];
    return WORLDS[0];
  }, [mode, levelNumber, dailyConfig]);

  const equippedCookie = useMemo(
    () => LEGENDARY_COOKIES.find((c) => c.id === profile.equippedLegendaryId) || LEGENDARY_COOKIES[0],
    [profile.equippedLegendaryId]
  );

  const unlockedTowers = useMemo(
    () => getUnlockedTowersForMatch(mode, levelNumber),
    [mode, levelNumber]
  );

  const levelTutorial = useMemo(
    () => (mode === 'campaign' ? CAMPAIGN_LEVEL_TUTORIALS[levelNumber] ?? null : null),
    [mode, levelNumber]
  );

  const tutorialStorageKey = `level_${levelNumber}` as TutorialSectionId;

  const [selectedTool, setSelectedTool] = useState<TowerType>(
    levelTutorial ? levelTutorial.newTower : 'elf'
  );
  const [coachStepIndex, setCoachStepIndex] = useState<number | null>(() =>
    levelTutorial && !seenTutorials[tutorialStorageKey] ? 0 : null
  );
  const coachActiveRef = useRef<boolean>(coachStepIndex !== null);
  const coachSpotlightRef = useRef<string>('none');

  useEffect(() => {
    coachActiveRef.current = coachStepIndex !== null;
    coachSpotlightRef.current =
      coachStepIndex !== null && levelTutorial?.steps[coachStepIndex]
        ? levelTutorial.steps[coachStepIndex].spotlight
        : 'none';
  }, [coachStepIndex, levelTutorial]);

  const [selectedTowerId, setSelectedTowerId] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [gameSpeed, setGameSpeed] = useState<1 | 2>(1);
  const gameSpeedRef = useRef<1 | 2>(1);
  useEffect(() => {
    gameSpeedRef.current = gameSpeed;
  }, [gameSpeed]);

  const [muted, setMuted] = useState(audioEngine.isMuted());
  const [showCounterattack, setShowCounterattack] = useState(false);
  const [counterattackUsed, setCounterattackUsed] = useState(false);
  const [activeNotice, setActiveNotice] = useState<string | null>(null);

  const initialCoins = dailyConfig
    ? dailyConfig.startCoins
    : 210 + profile.skillRanks.economy * 40;
  const initialMaxWaves =
    mode === 'campaign'
      ? 8 + ((levelNumber - 1) % 10 >= 7 ? 2 : 0)
      : mode === 'daily_grinch'
        ? 8
        : 999;

  const [hud, setHud] = useState({
    coins: initialCoins,
    lives: 20,
    wave: 1,
    maxWaves: initialMaxWaves,
    score: 0,
    flashTimeLeft: 180,
    flashCookiesUsed: 0,
    waveActive: false,
    prepCountdown: mode === 'flash' ? 3 : 6,
    enemiesLeft: 0,
    counterattackReady: false,
    doubleDmgActive: profile.doubleDamageCharges > 0,
  });

  const [cookieCooldowns, setCookieCooldowns] = useState<Record<ActiveCookieId, number>>({
    gingerbread: 0,
    mint: 0,
    chocolate: 0,
    golden: 0,
  });
  const [activeBuffs, setActiveBuffs] = useState<{
    haste: number;
    doubleDamage: number;
    freezeAll: number;
    rudolphBeam: number;
  }>({
    haste: 0,
    doubleDamage: 0,
    freezeAll: 0,
    rudolphBeam: 0,
  });

  const [endSummary, setEndSummary] = useState<MatchSummary | null>(null);

  // Mutable simulation state inside ref for 60fps loop
  const simRef = useRef<{
    towers: PlacedTower[];
    enemies: ActiveEnemy[];
    projectiles: Projectile[];
    particles: Particle[];
    droppedCoins: DroppedCoin[];
    floatingTexts: FloatingText[];
    snowflakes: Snowflake[];
    cornerSnowLeft: number;
    cornerSnowRight: number;
    shakeTime: number;
    coins: number;
    lives: number;
    wave: number;
    maxWaves: number;
    score: number;
    waveActive: boolean;
    prepTimer: number;
    spawnQueue: EnemyKind[];
    spawnTimer: number;
    nextId: number;
    flashTimeLeft: number;
    flashNextBoss: number;
    flashWaveScaleTimer: number;
    blizzardTimer: number;
    infiniteCookieTimer: number;
    hasteTimer: number;
    damageTimer: number;
    freezeTimer: number;
    rudolphTimer: number;
    rudolphY: number;
    chaosSpeedFlip: number;
    cooldowns: Record<ActiveCookieId, number>;
    flashCookiesUsed: number;
    usedAnyCookieThisMatch: boolean;
    noCookieSeconds: number;
    trapMiceKills: number;
    totalKills: number;
    durationSeconds: number;
    hoverPos: { x: number; y: number } | null;
    flyingSleigh: { x: number; y: number; vx: number; dir: 1 | -1 } | null;
    sleighSpawnTimer: number;
    finished: boolean;
  } | null>(null);
  const towerDragRef = useRef<{ towerId: number; pointerId: number; startX: number; startY: number; moved: boolean } | null>(null);
  const suppressNextClickRef = useRef(false);

  const initSim = useCallback(() => {
    const startCoins = dailyConfig
      ? dailyConfig.startCoins
      : 210 + profile.skillRanks.economy * 40;
    const maxW =
      mode === 'campaign'
        ? 8 + ((levelNumber - 1) % 10 >= 7 ? 2 : 0)
        : mode === 'daily_grinch'
          ? 8
          : 999;
    const initialPrep = mode === 'flash' ? 3 : 6;
    const flakes: Snowflake[] = Array.from({ length: 65 }, () => ({
      x: Math.random() * 880,
      y: Math.random() * 500,
      r: 1.2 + Math.random() * 2.4,
      vy: 24 + Math.random() * 34,
      vx: -12 + Math.random() * 24,
    }));

    simRef.current = {
      towers: [],
      enemies: [],
      projectiles: [],
      particles: [],
      droppedCoins: [],
      floatingTexts: [],
      snowflakes: flakes,
      cornerSnowLeft: 18,
      cornerSnowRight: 18,
      shakeTime: 0,
      coins: startCoins,
      lives: 20,
      wave: 1,
      maxWaves: maxW,
      score: 0,
      waveActive: false,
      prepTimer: initialPrep,
      spawnQueue: [],
      spawnTimer: 0,
      nextId: 1,
      flashTimeLeft: 180,
      flashNextBoss: 30,
      flashWaveScaleTimer: 15,
      blizzardTimer: 10,
      infiniteCookieTimer: 30,
      hasteTimer: 0,
      damageTimer: profile.doubleDamageCharges > 0 && mode !== 'daily_grinch' ? 9999 : 0,
      freezeTimer: 0,
      rudolphTimer: 0,
      rudolphY: 250,
      chaosSpeedFlip: 0,
      cooldowns: { gingerbread: 0, mint: 0, chocolate: 0, golden: 0 },
      flashCookiesUsed: 0,
      usedAnyCookieThisMatch: false,
      noCookieSeconds: 0,
      trapMiceKills: 0,
      totalKills: 0,
      durationSeconds: 0,
      hoverPos: null,
      flyingSleigh: null,
      sleighSpawnTimer: 14,
      finished: false,
    };

    setHud({
      coins: startCoins,
      lives: 20,
      wave: 1,
      maxWaves: maxW,
      score: 0,
      flashTimeLeft: 180,
      flashCookiesUsed: 0,
      waveActive: false,
      prepCountdown: initialPrep,
      enemiesLeft: 0,
      counterattackReady: false,
      doubleDmgActive: profile.doubleDamageCharges > 0 && mode !== 'daily_grinch',
    });
    setCookieCooldowns({ gingerbread: 0, mint: 0, chocolate: 0, golden: 0 });
    setEndSummary(null);
    setSelectedTowerId(null);
    setCounterattackUsed(false);
    setSelectedTool(levelTutorial ? levelTutorial.newTower : 'elf');
    setCoachStepIndex(levelTutorial && !seenTutorials[tutorialStorageKey] ? 0 : null);
  }, [
    mode,
    levelNumber,
    dailyConfig,
    profile.skillRanks.economy,
    profile.doubleDamageCharges,
    levelTutorial,
    seenTutorials,
    tutorialStorageKey,
  ]);

  useEffect(() => {
    initSim();
    audioEngine.setIntense(false);
    audioEngine.startMusic();
    return () => {
      audioEngine.stopMusic();
    };
  }, [initSim]);

  const showToast = useCallback((msg: string) => {
    setActiveNotice(msg);
    window.setTimeout(() => {
      setActiveNotice((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  const buildWaveQueue = useCallback(
    (waveNum: number): EnemyKind[] => {
      const count = mode === 'flash' ? 10 + waveNum * 3 : 7 + waveNum * 3;
      const list: EnemyKind[] = [];

      if (mode === 'event_mice') {
        for (let i = 0; i < count + 5; i++) list.push('choco_mouse');
        return list;
      }

      if (mode === 'event_grinch' && waveNum % 3 === 0) {
        list.push('grinch_boss');
      }

      if (mode === 'daily_grinch' && dailyConfig?.bossWaves.includes(waveNum)) {
        list.push('grinch_boss');
      }

      const pool = mode === 'event_epic' ? (['squirrel', 'fox', 'goblin', 'robot', 'choco_mouse', 'penguin', 'polar_bear'] as EnemyKind[]) : world.enemies;

      for (let i = 0; i < count; i++) {
        list.push(pool[i % pool.length]);
      }

      if (mode === 'campaign' && waveNum === (simRef.current?.maxWaves || 8)) {
        list.push(world.boss);
        if (levelNumber === 50) {
          list.push('grinch_boss');
        }
      } else if (waveNum % 5 === 0) {
        list.push('lightning_boss');
      }

      return list;
    },
    [mode, world, levelNumber, dailyConfig]
  );

  const startNextWave = useCallback(() => {
    const sim = simRef.current;
    if (!sim || sim.waveActive || sim.finished) return;
    sim.spawnQueue = buildWaveQueue(sim.wave);
    sim.spawnTimer = 0.2;
    sim.waveActive = true;
    audioEngine.setIntense(sim.wave >= 4 || mode === 'chaos' || mode === 'flash');
    audioEngine.startMusic();
  }, [buildWaveQueue, mode]);

  const recomputeSynergies = useCallback((towers: PlacedTower[]) => {
    for (const t of towers) {
      t.synergies = [];
    }
    for (let i = 0; i < towers.length; i++) {
      for (let j = i + 1; j < towers.length; j++) {
        const a = towers[i];
        const b = towers[j];
        if (Math.hypot(a.x - b.x, a.y - b.y) <= 145) {
          for (const combo of SYNERGY_COMBOS) {
            if (
              (a.type === combo.pair[0] && b.type === combo.pair[1]) ||
              (a.type === combo.pair[1] && b.type === combo.pair[0])
            ) {
              if (!a.synergies.includes(combo.name)) a.synergies.push(combo.name);
              if (!b.synergies.includes(combo.name)) b.synergies.push(combo.name);
            }
          }
        }
      }
    }
  }, []);

  const activateCookie = useCallback(
    (cookieId: ActiveCookieId) => {
      const sim = simRef.current;
      if (!sim || sim.finished || paused) return;
      if (sim.cooldowns[cookieId] > 0) return;

      if (mode === 'flash' && sim.flashCookiesUsed >= 3) {
        showToast('En Modo Flash solo puedes usar 3 galletas sagradas por partida.');
        return;
      }

      const def = CORE_ACTIVE_COOKIES.find((c) => c.id === cookieId);
      if (!def) return;

      const magicBonus = profile.skillRanks.magic * 5;
      const hasteReduce = equippedCookie.mechanicTag === 'turbo_haste' ? 0.85 : 1;
      sim.cooldowns[cookieId] = Math.round(def.cooldownSec * hasteReduce);
      sim.usedAnyCookieThisMatch = true;
      if (mode === 'flash') sim.flashCookiesUsed += 1;

      audioEngine.playHoHoHo();
      sim.shakeTime = cookieId === 'golden' ? 0.65 : 0.3;

      let chosenEffect: ActiveCookieId = cookieId;
      if (mode === 'chaos' || equippedCookie.mechanicTag === 'rainbow_random') {
        const pool: ActiveCookieId[] = ['gingerbread', 'mint', 'chocolate', 'golden'];
        if (mode === 'chaos' && Math.random() < 0.25) {
          // Hilarious chaos twist: enemies dash briefly but towers drop bonus coins!
          sim.chaosSpeedFlip = 4;
          sim.coins += 120;
          showToast('¡Caos Dulce! Enemigos aceleran 4s pero ganas +120 Monedas.');
          return;
        }
        chosenEffect = pool[Math.floor(Math.random() * pool.length)];
      }

      if (chosenEffect === 'gingerbread') {
        sim.hasteTimer = 10 + magicBonus;
        showToast('Galleta de Jengibre: ¡Torres x2 velocidad!');
      } else if (chosenEffect === 'mint') {
        const extraFrost = equippedCookie.mechanicTag === 'eternal_frost' ? 2 : 0;
        const freezeDur = 6 + magicBonus * 0.5 + extraFrost;
        sim.freezeTimer = freezeDur;
        for (const e of sim.enemies) {
          e.frozenTimer = Math.max(e.frozenTimer, freezeDur);
        }
        showToast('Galleta de Menta: ¡Enemigos congelados!');
      } else if (chosenEffect === 'chocolate') {
        sim.damageTimer = Math.max(sim.damageTimer, 10 + magicBonus);
        showToast('Galleta de Chocolate: ¡Daño doble!');
      } else if (chosenEffect === 'golden') {
        sim.rudolphTimer = 2.4;
        sim.rudolphY = 80;
        audioEngine.playLaser();
        showToast('Galleta Dorada: ¡Rudolph barre la pantalla con láser!');
      }
    },
    [mode, paused, profile.skillRanks.magic, equippedCookie.mechanicTag, showToast]
  );

  // Hotkeys 1..4 for cookies
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') activateCookie('gingerbread');
      if (e.key === '2') activateCookie('mint');
      if (e.key === '3') activateCookie('chocolate');
      if (e.key === '4') activateCookie('golden');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activateCookie]);

  const finishMatch = useCallback(
    (victory: boolean) => {
      const sim = simRef.current;
      if (!sim || sim.finished) return;
      sim.finished = true;
      audioEngine.stopMusic();
      if (victory) audioEngine.playVictory();
      else audioEngine.playDefeat();

      const coinsEarned = Math.round(sim.score * 0.08) + (victory ? 120 : 35);
      const xpEarned = Math.round(sim.score * 0.06) + (victory ? 90 : 25);
      const starsEarned =
        mode === 'campaign' && victory
          ? sim.lives >= 20
            ? 3
            : sim.lives >= 12
              ? 2
              : 1
          : undefined;

      const summary: MatchSummary = {
        mode,
        levelNumber: mode === 'campaign' ? levelNumber : undefined,
        victory,
        score: sim.score,
        waveReached: sim.wave,
        enemiesDefeated: sim.totalKills,
        coinsEarned,
        xpEarned,
        giftsEarned: Math.floor(sim.score / 500),
        durationSeconds: Math.round(sim.durationSeconds),
        starsEarned,
        livesRemaining: sim.lives,
      };

      setEndSummary(summary);
      onMatchComplete(summary, {
        trapMice: sim.trapMiceKills,
        noCookieSec: Math.floor(sim.noCookieSeconds),
        forestScore: world.id === 1 ? sim.score : 0,
      });
    },
    [mode, levelNumber, onMatchComplete, world.id]
  );

  // Main 60fps simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;
    const pts = world.waypoints.map((p) => ({ x: p.x * W, y: p.y * H }));

    const distToPath = (px: number, py: number): number => {
      let minD = Infinity;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const vx = b.x - a.x;
        const vy = b.y - a.y;
        const len2 = vx * vx + vy * vy || 1;
        const t = Math.max(0, Math.min(1, ((px - a.x) * vx + (py - a.y) * vy) / len2));
        const cx = a.x + t * vx;
        const cy = a.y + t * vy;
        minD = Math.min(minD, Math.hypot(px - cx, py - cy));
      }
      return minD;
    };

    const TOWER_CLEARANCE = 48;
    const isValidTowerPosition = (x: number, y: number, type: TowerType, towers: PlacedTower[], ignoreId?: number) => {
      const pathDistance = distToPath(x, y);
      const validPath = type === 'trap' ? pathDistance <= 46 : pathDistance >= 28;
      const clearOfOtherTowers = !towers.some(
        (tower) => tower.id !== ignoreId && Math.hypot(x - tower.x, y - tower.y) < TOWER_CLEARANCE
      );
      return validPath && clearOfOtherTowers;
    };

    // Deterministic map surprises: warm hearth (+20% tower speed) & slippery ice patch (0.65x speed, +15% dmg)
    const iceA = pts[1] || pts[0];
    const iceB = pts[2] || pts[pts.length - 1];
    const iceSpot = {
      x: (iceA.x + iceB.x) * 0.5,
      y: (iceA.y + iceB.y) * 0.5,
    };

    let hearthSpot = { x: W * 0.45, y: H * 0.25 };
    const anchorH = pts[Math.min(2, pts.length - 1)] || pts[0];
    for (const [ox, oy] of [
      [0, -68],
      [0, 68],
      [-68, -45],
      [68, 45],
      [0, -95],
      [0, 95],
    ]) {
      const cx = Math.max(60, Math.min(W - 60, anchorH.x + ox));
      const cy = Math.max(60, Math.min(H - 60, anchorH.y + oy));
      if (distToPath(cx, cy) >= 42) {
        hearthSpot = { x: cx, y: cy };
        break;
      }
    }

    const spawnParticles = (x: number, y: number, colors: string[], count: number, confetti = false) => {
      const sim = simRef.current;
      if (!sim) return;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 145;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (confetti ? 30 : 0),
          size: confetti ? 3 + Math.random() * 3.5 : 2 + Math.random() * 2.5,
          color: colors[i % colors.length],
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          isConfetti: confetti,
        });
      }
    };

    const onCanvasClick = (e: MouseEvent) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const sim = simRef.current;
      if (!sim || sim.finished || paused) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;

      // 0. Catch Flying Sleigh surprise!
      if (
        sim.flyingSleigh &&
        Math.hypot(x - sim.flyingSleigh.x, y - sim.flyingSleigh.y) <= 44
      ) {
        const sx = sim.flyingSleigh.x;
        const sy = sim.flyingSleigh.y;
        sim.coins += 75;
        for (const cid of ['gingerbread', 'mint', 'chocolate', 'golden'] as ActiveCookieId[]) {
          sim.cooldowns[cid] = Math.max(0, sim.cooldowns[cid] - 6);
        }
        sim.flyingSleigh = null;
        sim.sleighSpawnTimer = 24;
        audioEngine.playGiftOpen();
        spawnParticles(sx, sy, ['#fbbf24', '#ef4444', '#10b981', '#ffffff'], 24, true);
        sim.floatingTexts.push({
          x: sx,
          y: sy,
          text: '+75 Monedas · -6s Galletas',
          color: '#fde047',
          life: 1.4,
        });
        showToast('¡Trineo Fugaz atrapado! +75 Monedas y -6s de recarga en galletas.');
        return;
      }

      // 1. Collect clicked dropped coin
      for (let i = sim.droppedCoins.length - 1; i >= 0; i--) {
        const c = sim.droppedCoins[i];
        if (Math.hypot(x - c.x, y - c.y) <= 28) {
          sim.coins += c.value;
          sim.droppedCoins.splice(i, 1);
          audioEngine.playDing();
          spawnParticles(c.x, c.y, ['#fbbf24', '#fef08a', '#ffffff'], 10);
          sim.floatingTexts.push({ x: c.x, y: c.y - 10, text: `+${c.value}`, color: '#fde047', life: 0.8 });
          return;
        }
      }

      // 2. Check clicking existing tower (defrost or select)
      const hitTower = sim.towers.find((t) => Math.hypot(x - t.x, y - t.y) <= 24);
      if (hitTower) {
        if (hitTower.frozen) {
          hitTower.frozen = false;
          spawnParticles(hitTower.x, hitTower.y, ['#38bdf8', '#ffffff', '#fbbf24'], 14);
          audioEngine.playDing();
          sim.floatingTexts.push({ x: hitTower.x, y: hitTower.y - 18, text: '¡Descongelada!', color: '#7dd3fc', life: 0.9 });
          return;
        }
        setSelectedTowerId(hitTower.id);
        return;
      }

      setSelectedTowerId(null);

      // 3. Place new tower
      const def = TOWERS.find((t) => t.id === selectedTool);
      if (!def) return;
      if (sim.coins < def.cost) {
        showToast('No tienes suficientes Monedas de Chocolate.');
        return;
      }

      const dPath = distToPath(x, y);
      if (selectedTool !== 'trap' && dPath < 28) {
        showToast('Coloca esta defensa fuera del camino.');
        return;
      }
      if (selectedTool === 'trap' && dPath > 46) {
        showToast('La Trampa de Ratones debe colocarse cerca o sobre el camino.');
        return;
      }
      if (sim.towers.some((t) => Math.hypot(x - t.x, y - t.y) < TOWER_CLEARANCE)) {
        showToast('Zona bloqueada: deja más espacio entre defensas.');
        return;
      }

      sim.coins -= def.cost;
      const newTower: PlacedTower = {
        id: sim.nextId++,
        type: selectedTool,
        x,
        y,
        level: 1,
        cooldown: 0,
        chargeAnim: 0,
        frozen: false,
        shotCounter: 0,
        synergies: [],
      };
      sim.towers.push(newTower);
      recomputeSynergies(sim.towers);
      spawnParticles(x, y, [def.color, '#ffffff'], 10);
      audioEngine.playDing();

      // Advance Level 1 Candy Crush placement step automatically!
      if (mode === 'campaign' && levelNumber === 1 && coachSpotlightRef.current === 'canvas_grass') {
        setCoachStepIndex(2);
      }

      if (newTower.synergies.length > 0) {
        showToast(`¡Combo Activado: ${newTower.synergies[0]}!`);
      } else if (selectedTool !== 'trap' && Math.hypot(x - hearthSpot.x, y - hearthSpot.y) <= 34) {
        showToast('¡Hoguera Cálida! Esta defensa dispara +20% más rápido.');
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const sim = simRef.current;
      if (!sim) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      sim.hoverPos = { x, y };

      // Magnetize coin pickup on hover
      for (let i = sim.droppedCoins.length - 1; i >= 0; i--) {
        const c = sim.droppedCoins[i];
        if (Math.hypot(x - c.x, y - c.y) <= 24) {
          sim.coins += c.value;
          sim.droppedCoins.splice(i, 1);
          audioEngine.playDing();
          spawnParticles(c.x, c.y, ['#fbbf24', '#fef08a'], 8);
          sim.floatingTexts.push({ x: c.x, y: c.y - 8, text: `+${c.value}`, color: '#fde047', life: 0.7 });
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const sim = simRef.current;
      if (!sim || sim.finished || paused) return;
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * W;
      const y = ((e.clientY - rect.top) / rect.height) * H;
      const tower = sim.towers.find((t) => Math.hypot(x - t.x, y - t.y) <= 26);
      if (!tower || tower.frozen) return;
      towerDragRef.current = { towerId: tower.id, pointerId: e.pointerId, startX: x, startY: y, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer capture is optional */ }
    };

    const onPointerMove = (e: PointerEvent) => {
      const drag = towerDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const sim = simRef.current;
      if (!sim || sim.finished || paused) return;
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(26, Math.min(W - 26, ((e.clientX - rect.left) / rect.width) * W));
      const y = Math.max(26, Math.min(H - 26, ((e.clientY - rect.top) / rect.height) * H));
      if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < 8) return;
      drag.moved = true;
      sim.hoverPos = { x, y };
      const tower = sim.towers.find((t) => t.id === drag.towerId);
      if (!tower || !isValidTowerPosition(x, y, tower.type, sim.towers, tower.id)) return;
      tower.x = x;
      tower.y = y;
      recomputeSynergies(sim.towers);
      setSelectedTowerId(tower.id);
    };

    const finishPointerDrag = (e: PointerEvent) => {
      const drag = towerDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (drag.moved) {
        suppressNextClickRef.current = true;
        setSelectedTowerId(drag.towerId);
        audioEngine.playDing();
      }
      towerDragRef.current = null;
    };

    canvas.addEventListener('click', onCanvasClick);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', finishPointerDrag);
    canvas.addEventListener('pointercancel', finishPointerDrag);

    let last = performance.now();
    let hudTick = 0;
    let rafId = 0;

    const killEnemy = (e: ActiveEnemy, killedByTrap: boolean) => {
      const sim = simRef.current;
      if (!sim) return;
      sim.totalKills += 1;
      if (killedByTrap && (e.kind === 'choco_mouse' || e.kind === 'squirrel')) {
        sim.trapMiceKills += 1;
      }

      const coinMult =
        (1 + profile.skillRanks.economy * 0.2) *
        (equippedCookie.mechanicTag === 'truffle_gold' ? 1.25 : 1) *
        (equippedCookie.mechanicTag === 'royal_all' ? 1.1 : 1) *
        (equippedCookie.mechanicTag === 'pinata_loot' && Math.random() < 0.35 ? 2 : 1);

      const coinGain = Math.round(e.reward * coinMult);
      sim.score += e.isBoss ? 500 : e.reward * 10;

      // Drop physical collectible coin + confetti & glitter!
      sim.droppedCoins.push({
        id: sim.nextId++,
        x: e.x,
        y: e.y,
        value: coinGain,
        age: 0,
      });

      spawnParticles(
        e.x,
        e.y,
        ['#f43f5e', '#fbbf24', '#10b981', '#38bdf8', '#f472b6', '#ffffff'],
        e.isBoss ? 36 : 16,
        true
      );
      audioEngine.playCrunch();
    };

    const tick = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sim = simRef.current;
      if (!sim) return;

      const elfSkin = ELF_SKINS.find((s) => s.id === profile.equippedElfSkin) || ELF_SKINS[0];
      const substeps = gameSpeedRef.current;
      const dt = rawDt;

      for (let stepIdx = 0; stepIdx < substeps; stepIdx++) {
        if (!paused && !showCounterattack && !sim.finished) {
          sim.durationSeconds += dt;
          if (!sim.usedAnyCookieThisMatch) {
            sim.noCookieSeconds += dt;
          }

        // Update snow
        for (const f of sim.snowflakes) {
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.y > H) {
            if (f.x < W * 0.25) sim.cornerSnowLeft = Math.min(54, sim.cornerSnowLeft + 0.15);
            if (f.x > W * 0.75) sim.cornerSnowRight = Math.min(54, sim.cornerSnowRight + 0.15);
            f.y = -4;
            f.x = Math.random() * W;
          }
          if (f.x < 0) f.x = W;
          if (f.x > W) f.x = 0;
        }

        // Timers
        sim.shakeTime = Math.max(0, sim.shakeTime - dt);
        sim.hasteTimer = Math.max(0, sim.hasteTimer - dt);
        if (sim.damageTimer < 5000) sim.damageTimer = Math.max(0, sim.damageTimer - dt);
        sim.freezeTimer = Math.max(0, sim.freezeTimer - dt);
        sim.chaosSpeedFlip = Math.max(0, sim.chaosSpeedFlip - dt);
        for (const cid of ['gingerbread', 'mint', 'chocolate', 'golden'] as ActiveCookieId[]) {
          sim.cooldowns[cid] = Math.max(0, sim.cooldowns[cid] - dt);
        }

        // Infinite Cookie auto-regen every 30s
        if (equippedCookie.mechanicTag === 'infinite_regen') {
          sim.infiniteCookieTimer -= dt;
          if (sim.infiniteCookieTimer <= 0) {
            sim.infiniteCookieTimer = 30;
            sim.coins += 65;
            for (const cid of ['gingerbread', 'mint', 'chocolate', 'golden'] as ActiveCookieId[]) {
              sim.cooldowns[cid] = Math.max(0, sim.cooldowns[cid] - 8);
            }
            sim.floatingTexts.push({ x: W / 2, y: 60, text: 'Galleta Infinita: +65 Monedas', color: '#38bdf8', life: 1.4 });
          }
        }

        // Rudolph Sweeping Laser
        if (sim.rudolphTimer > 0) {
          sim.rudolphTimer -= dt;
          sim.rudolphY = 40 + ((2.4 - sim.rudolphTimer) / 2.4) * (H - 80);
          const beamDmg = (equippedCookie.mechanicTag === 'reindeer_beam' ? 270 : 180) * dt * 4;
          for (let i = sim.enemies.length - 1; i >= 0; i--) {
            const e = sim.enemies[i];
            if (Math.abs(e.y - sim.rudolphY) < 48) {
              e.hp -= beamDmg;
              if (e.hp <= 0) {
                killEnemy(e, false);
                sim.enemies.splice(i, 1);
              }
            }
          }
        }

        // Automatic wave preparation countdown (paused while tutorial coach is open)
        if (!sim.waveActive && !coachActiveRef.current) {
          sim.prepTimer -= dt;
          if (sim.prepTimer <= 0) {
            startNextWave();
            showToast(`¡Oleada ${sim.wave} en marcha!`);
          }
        }

        // Mode Flash timers
        if (mode === 'flash') {
          sim.flashTimeLeft = Math.max(0, sim.flashTimeLeft - dt);
          if (sim.flashTimeLeft <= 0) {
            finishMatch(true);
            return;
          }
          sim.flashNextBoss -= dt;
          if (sim.flashNextBoss <= 0) {
            sim.flashNextBoss = 30;
            sim.spawnQueue.unshift('lightning_boss');
            showToast('¡Jefe Relámpago ha entrado al campo!');
          }
          sim.flashWaveScaleTimer -= dt;
          if (sim.flashWaveScaleTimer <= 0) {
            sim.flashWaveScaleTimer = 15;
            if (!sim.waveActive) {
              sim.wave += 1;
              startNextWave();
            } else {
              sim.wave += 1;
              sim.spawnQueue.push(...buildWaveQueue(sim.wave).slice(0, 6));
            }
          }
        }

        // Live Event: Tormenta de Nieve
        if ((mode === 'event_blizzard' || mode === 'event_epic') && sim.waveActive && sim.towers.length > 0) {
          sim.blizzardTimer -= dt;
          if (sim.blizzardTimer <= 0) {
            sim.blizzardTimer = 10;
            const unfrozen = sim.towers.filter((t) => !t.frozen);
            const target = unfrozen[Math.floor(Math.random() * unfrozen.length)];
            if (target) {
              target.frozen = true;
              showToast('¡Tormenta de Nieve! Haz clic en la torre congelada para descongelarla.');
            }
          }
        }

        // Flying Sleigh surprise spawner & movement
        if (sim.flyingSleigh) {
          sim.flyingSleigh.x += sim.flyingSleigh.vx * dt;
          if (sim.flyingSleigh.x > W + 75 || sim.flyingSleigh.x < -75) {
            sim.flyingSleigh = null;
            sim.sleighSpawnTimer = 24;
          }
        } else if (sim.waveActive) {
          sim.sleighSpawnTimer -= dt;
          if (sim.sleighSpawnTimer <= 0) {
            const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
            sim.flyingSleigh = {
              x: dir === 1 ? -45 : W + 45,
              y: 50 + Math.random() * 60,
              vx: dir * 130,
              dir,
            };
            showToast('¡Trineo Fugaz a la vista! Haz clic para atrapar monedas y recarga.');
          }
        }

        // Spawning enemies
        if (sim.waveActive) {
          if (sim.spawnQueue.length > 0) {
            sim.spawnTimer -= dt;
            if (sim.spawnTimer <= 0) {
              const kind = sim.spawnQueue.shift()!;
              const st = ENEMY_STATS[kind];
              const levelMult =
                mode === 'campaign'
                  ? 1 + (levelNumber - 1) * 0.08
                  : mode === 'daily_grinch' && dailyConfig
                    ? (1 + sim.wave * 0.14) * dailyConfig.enemyHpMult
                    : 1 + sim.wave * 0.14;
              const speedMult =
                (mode === 'chaos' ? 2 : 1) *
                (mode === 'event_mice' ? 3 : 1) *
                (mode === 'daily_grinch' && dailyConfig ? dailyConfig.speedMult : 1) *
                (equippedCookie.mechanicTag === 'candy_slow' ? 0.85 : 1);

              sim.enemies.push({
                id: sim.nextId++,
                kind,
                x: pts[0].x,
                y: pts[0].y,
                hp: Math.round(st.hp * levelMult),
                maxHp: Math.round(st.hp * levelMult),
                speed: st.speed * speedMult,
                reward: st.reward,
                radius: st.radius,
                waypointIdx: 1,
                frozenTimer: 0,
                stunTimer: 0,
                scaredTimer: 0,
                blindTimer: 0,
                burnTimer: 0,
                poisonTimer: 0,
                hidden: kind === 'fox' && sim.wave >= 3 && equippedCookie.mechanicTag !== 'ghost_pierce',
                isBoss: Boolean(st.isBoss),
                onIce: false,
              });
              sim.spawnTimer = mode === 'chaos' || mode === 'event_mice' ? 0.42 : 0.72;
            }
          } else if (sim.enemies.length === 0) {
            sim.waveActive = false;
            sim.coins += 45 + sim.wave * 8;
            if ((mode === 'campaign' || mode === 'daily_grinch') && sim.wave >= sim.maxWaves) {
              finishMatch(true);
              return;
            }
            sim.wave += 1;
            sim.prepTimer = mode === 'chaos' ? 4 : 5;
            showToast(`Oleada superada · Próxima oleada en ${sim.prepTimer}s`);
          }
        }

        // Update enemies
        for (let i = sim.enemies.length - 1; i >= 0; i--) {
          const e = sim.enemies[i];
          e.frozenTimer = Math.max(0, e.frozenTimer - dt);
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.scaredTimer = Math.max(0, e.scaredTimer - dt);
          e.blindTimer = Math.max(0, e.blindTimer - dt);
          e.onIce = Math.hypot(e.x - iceSpot.x, e.y - iceSpot.y) <= 28;

          if (e.burnTimer > 0) {
            e.burnTimer -= dt;
            e.hp -= 16 * dt;
          }
          if (e.poisonTimer > 0) {
            e.poisonTimer -= dt;
            e.hp -= 14 * dt;
          }

          if (e.hp <= 0) {
            killEnemy(e, false);
            sim.enemies.splice(i, 1);
            continue;
          }

          if (e.stunTimer <= 0 && sim.freezeTimer <= 0) {
            let moveMult = 1;
            if (e.frozenTimer > 0) moveMult *= 0.35;
            if (e.scaredTimer > 0) moveMult *= 0.5;
            if (e.onIce) moveMult *= 0.65;
            if (sim.chaosSpeedFlip > 0) moveMult *= 1.8;

            const target = pts[e.waypointIdx];
            if (target) {
              const dx = target.x - e.x;
              const dy = target.y - e.y;
              const d = Math.hypot(dx, dy);
              const step = e.speed * moveMult * dt;
              if (d <= step) {
                e.x = target.x;
                e.y = target.y;
                e.waypointIdx += 1;
              } else {
                e.x += (dx / d) * step;
                e.y += (dy / d) * step;
              }
            }
          }

          if (e.waypointIdx >= pts.length) {
            // Reached workshop!
            if (equippedCookie.mechanicTag === 'coal_blast') {
              spawnParticles(e.x, e.y, ['#ea580c', '#fbbf24'], 16);
            }
            sim.lives -= e.isBoss ? 5 : 1;
            sim.enemies.splice(i, 1);
            sim.shakeTime = 0.25;
            if (sim.lives <= 0) {
              sim.lives = 0;
              finishMatch(false);
              return;
            }
          }
        }

        // Update towers
        const skillSpeedMult =
          1 +
          (mode === 'daily_grinch' ? 0 : profile.skillRanks.speed * 0.1) +
          (equippedCookie.mechanicTag === 'royal_all' ? 0.1 : 0) +
          (sim.hasteTimer > 0 ? 1 : 0) +
          (mode === 'chaos' ? 1 : 0);

        const skillDmgMult =
          (1 +
            (mode === 'daily_grinch' ? 0 : profile.skillRanks.damage * 0.15) +
            (equippedCookie.mechanicTag === 'cocoa_power' ? 0.12 : 0) +
            (equippedCookie.mechanicTag === 'royal_all' ? 0.1 : 0) +
            (equippedCookie.mechanicTag === 'giant_aura' ? 0.2 : 0)) *
          (sim.damageTimer > 0 ? 2 : 1);

        for (const t of sim.towers) {
          if (t.frozen) continue;
          const def = TOWERS.find((d) => d.id === t.type)!;
          const rangeBonus =
            (equippedCookie.mechanicTag === 'armor_range' ? 15 : 0) +
            (equippedCookie.mechanicTag === 'giant_aura' ? 25 : 0) +
            (t.level - 1) * 18;
          const effectiveRange = def.range + rangeBonus;

          const skinRate = t.type === 'elf' ? elfSkin.fireRateMult : 1;
          const skinDmg = t.type === 'elf' ? elfSkin.damageMult : 1;
          const jingleBonus =
            equippedCookie.mechanicTag === 'jingle_aoe' && (t.type === 'led' || t.type === 'dog') ? 1.12 : 1;
          const hearthBonus = Math.hypot(t.x - hearthSpot.x, t.y - hearthSpot.y) <= 34 ? 1.2 : 1;

          const fireInterval = 1 / (def.fireRate * skillSpeedMult * skinRate * jingleBonus * hearthBonus * (1 + (t.level - 1) * 0.2));
          t.cooldown = Math.max(0, t.cooldown - dt);

          const candidates = sim.enemies.filter((e) => {
            const distance = Math.hypot(e.x - t.x, e.y - t.y);
            if (distance > effectiveRange) return false;

            // Los zorros ocultos no deben dejar completamente inútiles las defensas
            // de una zona: las torres normales los detectan al acercarse; LED y
            // la mejora Ghost Piercing conservan detección a distancia completa.
            if (e.hidden && equippedCookie.mechanicTag !== 'ghost_pierce' && t.type !== 'led') {
              if (distance > effectiveRange * 0.85) return false;
              e.hidden = false;
            }
            return true;
          });

          if (candidates.length > 0) {
            t.chargeAnim = Math.min(1, t.chargeAnim + dt * 3.5);
          } else {
            t.chargeAnim = Math.max(0, t.chargeAnim - dt * 2);
          }

          if (t.cooldown <= 0 && candidates.length > 0) {
            t.cooldown = fireInterval;
            t.chargeAnim = 0;
            t.shotCounter += 1;

            const baseDmg = def.damage * (1 + (t.level - 1) * 0.45) * skillDmgMult * skinDmg;
            const critChance = equippedCookie.mechanicTag === 'star_crit' ? 0.18 : 0.05;
            const isCrit = Math.random() < critChance;
            const dmg = baseDmg * (isCrit ? 1.75 : 1);

            if (t.type === 'dog') {
              audioEngine.playBark();
              spawnParticles(t.x, t.y, ['#fbbf24', '#fef3c7'], 8);
              for (const e of candidates) {
                e.scaredTimer = Math.max(e.scaredTimer, 2.6);
                e.hp -= dmg;
              }
            } else if (t.type === 'bell') {
              audioEngine.playBellStun();
              spawnParticles(t.x, t.y, ['#fbbf24', '#ffffff'], 12);
              const extraStun = equippedCookie.mechanicTag === 'silver_stun' ? 0.8 : 0;
              for (const e of candidates) {
                const comboActive = t.synergies.includes('Deslumbramiento Festivo') && e.blindTimer > 0;
                e.stunTimer = Math.max(e.stunTimer, (comboActive ? 2.5 : 1.1) + extraStun);
                e.hp -= dmg * (comboActive ? 1.4 : 1);
              }
            } else if (t.type === 'trap') {
              const target = candidates[0];
              audioEngine.playSnap();
              const isGlacialCombo =
                t.synergies.includes('Trampa Glacial') && (target.frozenTimer > 0 || sim.freezeTimer > 0);
              if (isGlacialCombo) {
                target.hp -= target.isBoss ? dmg * 4 : target.hp + 999;
                sim.floatingTexts.push({ x: target.x, y: target.y - 14, text: '¡Trampa Glacial!', color: '#38bdf8', life: 0.9 });
              } else {
                target.hp -= dmg;
              }
              if (equippedCookie.mechanicTag === 'holly_poison') {
                target.poisonTimer = 3.5;
              }
              if (target.hp <= 0) {
                const idx = sim.enemies.indexOf(target);
                if (idx >= 0) {
                  killEnemy(target, true);
                  sim.enemies.splice(idx, 1);
                }
              }
            } else {
              // Projectile towers: elf, snowman, led
              const target = candidates[0];
              const dx = target.x - t.x;
              const dy = target.y - t.y;
              const dist = Math.hypot(dx, dy) || 1;
              const finalDmg =
                t.type === 'elf' && t.synergies.includes('Aullido Certero') && target.scaredTimer > 0
                  ? dmg * 1.35
                  : dmg;

              if (t.type === 'elf' && profile.equippedElfSkin === 'mech') {
                // Instant Laser beam!
                target.hp -= finalDmg;
                sim.projectiles.push({
                  x: t.x,
                  y: t.y,
                  vx: 0,
                  vy: 0,
                  damage: 0,
                  color: '#22d3ee',
                  sourceType: 'elf',
                  pierce: false,
                  aoeRadius: 0,
                  isLaser: true,
                  targetX: target.x,
                  targetY: target.y,
                  life: 0.14,
                });
                audioEngine.playLaser();
              } else {
                if (t.type === 'elf') audioEngine.playBow();
                sim.projectiles.push({
                  x: t.x,
                  y: t.y,
                  vx: (dx / dist) * 390,
                  vy: (dy / dist) * 390,
                  damage: finalDmg,
                  color:
                    t.type === 'elf'
                      ? elfSkin.color
                      : t.type === 'snowman'
                        ? '#bae6fd'
                        : '#e879f9',
                  sourceType: t.type,
                  pierce: equippedCookie.mechanicTag === 'ghost_pierce',
                  aoeRadius: t.type === 'elf' && profile.equippedElfSkin === 'mage' ? 52 : 0,
                  life: 1.4,
                });
              }

              // Turrón Relámpago chain
              if (equippedCookie.mechanicTag === 'lightning_chain' && t.shotCounter % 5 === 0) {
                for (const extra of candidates.slice(0, 2)) {
                  extra.hp -= finalDmg * 0.6;
                }
              }
            }
          }
        }

        // Update projectiles
        for (let i = sim.projectiles.length - 1; i >= 0; i--) {
          const p = sim.projectiles[i];
          p.life -= dt;
          if (p.life <= 0) {
            sim.projectiles.splice(i, 1);
            continue;
          }
          if (p.isLaser) continue;

          p.x += p.vx * dt;
          p.y += p.vy * dt;

          let hit = false;
          for (let j = sim.enemies.length - 1; j >= 0; j--) {
            const e = sim.enemies[j];
            if (Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + 7) {
              hit = true;
              if (p.aoeRadius > 0) {
                spawnParticles(p.x, p.y, ['#a855f7', '#e9d5ff'], 10);
                for (const other of sim.enemies) {
                  if (Math.hypot(other.x - p.x, other.y - p.y) <= p.aoeRadius) {
                    other.hp -= p.damage * (other.onIce ? 1.15 : 1);
                  }
                }
              } else {
                e.hp -= p.damage * (e.onIce ? 1.15 : 1);
              }

              if (p.sourceType === 'snowman') {
                e.frozenTimer = Math.max(e.frozenTimer, 2.3);
              }
              if (p.sourceType === 'led') {
                e.blindTimer = Math.max(e.blindTimer, 2.8);
                e.hidden = false;
              }
              if (equippedCookie.mechanicTag === 'fire_burn') {
                e.burnTimer = 3.0;
              }

              if (e.hp <= 0) {
                killEnemy(e, false);
                sim.enemies.splice(j, 1);
              }
              if (!p.pierce) break;
            }
          }

          if (hit && !p.pierce) {
            sim.projectiles.splice(i, 1);
          }
        }

        // Dropped coins auto-collect after 5s
        for (let i = sim.droppedCoins.length - 1; i >= 0; i--) {
          const c = sim.droppedCoins[i];
          c.age += dt;
          if (c.age >= 5) {
            sim.coins += c.value;
            sim.droppedCoins.splice(i, 1);
            audioEngine.playDing();
          }
        }

        // Particles & Floating text
        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const pt = sim.particles[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          if (pt.isConfetti) pt.vy += 120 * dt;
          pt.life -= dt;
          if (pt.life <= 0) sim.particles.splice(i, 1);
        }

        for (let i = sim.floatingTexts.length - 1; i >= 0; i--) {
          const ft = sim.floatingTexts[i];
          ft.y -= 28 * dt;
          ft.life -= dt;
          if (ft.life <= 0) sim.floatingTexts.splice(i, 1);
        }
        }
      }

      // ================= RENDER =================
      ctx.save();
      if (sim.shakeTime > 0) {
        const mag = 6 * sim.shakeTime;
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Ground
      ctx.fillStyle = world.groundColor;
      ctx.fillRect(0, 0, W, H);

      // Subtle snow patches
      ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
      for (let gx = 40; gx < W; gx += 120) {
        for (let gy = 50; gy < H; gy += 110) {
          ctx.beginPath();
          ctx.ellipse(gx, gy, 42, 22, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Path outer border & inner surface
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = world.pathBorder;
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();

      ctx.strokeStyle = world.pathColor;
      ctx.lineWidth = 38;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();

      // Special Map Tiles: Ice Patch on path + Hearth on grass
      drawSpecialMapTile(ctx, 'ice_patch', iceSpot.x, iceSpot.y, now);
      drawSpecialMapTile(ctx, 'hearth', hearthSpot.x, hearthSpot.y, now);

      // Workshop Gate / Cabin at end of path
      const endPt = pts[pts.length - 1];
      ctx.save();
      ctx.translate(endPt.x - 18, endPt.y);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-16, -12, 32, 26);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-20, -10);
      ctx.lineTo(0, -26);
      ctx.lineTo(20, -10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(-6, 0, 12, 14);
      ctx.restore();

      // Synergy Tether Lines between paired towers
      for (let i = 0; i < sim.towers.length; i++) {
        for (let j = i + 1; j < sim.towers.length; j++) {
          const a = sim.towers[i];
          const b = sim.towers[j];
          if (Math.hypot(a.x - b.x, a.y - b.y) <= 145) {
            const combo = SYNERGY_COMBOS.find(
              (c) =>
                (a.type === c.pair[0] && b.type === c.pair[1]) ||
                (a.type === c.pair[1] && b.type === c.pair[0])
            );
            if (combo) {
              ctx.save();
              ctx.strokeStyle = combo.badgeColor;
              ctx.lineWidth = 2;
              ctx.setLineDash([5, 5]);
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
              ctx.restore();
            }
          }
        }
      }

      // Hover Placement Preview + red exclusion zones around existing defenses.
      if (sim.hoverPos) {
        const drag = towerDragRef.current;
        const draggedTower = drag ? sim.towers.find((t) => t.id === drag.towerId) : undefined;
        const previewType = draggedTower?.type || selectedTool;
        const def = TOWERS.find((t) => t.id === previewType);
        if (def) {
          for (const tower of sim.towers) {
            if (tower.id === draggedTower?.id) continue;
            ctx.beginPath();
            ctx.arc(tower.x, tower.y, TOWER_CLEARANCE, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.07)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          const valid = isValidTowerPosition(
            sim.hoverPos.x,
            sim.hoverPos.y,
            previewType,
            sim.towers,
            draggedTower?.id
          );
          ctx.save();
          ctx.beginPath();
          ctx.arc(sim.hoverPos.x, sim.hoverPos.y, def.range, 0, Math.PI * 2);
          ctx.fillStyle = valid ? 'rgba(16, 185, 129, 0.07)' : 'rgba(244, 63, 94, 0.10)';
          ctx.fill();
          ctx.strokeStyle = valid ? 'rgba(16, 185, 129, 0.4)' : 'rgba(248, 113, 113, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(sim.hoverPos.x, sim.hoverPos.y, 22, 0, Math.PI * 2);
          ctx.fillStyle = valid ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.28)';
          ctx.fill();
          ctx.strokeStyle = valid ? '#34d399' : '#fb7185';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Candy Crush Tutorial Canvas Target Highlight
      if (
        coachSpotlightRef.current === 'canvas_grass' ||
        coachSpotlightRef.current === 'canvas_path'
      ) {
        const isPathSpot = coachSpotlightRef.current === 'canvas_path';
        const anchor = pts[1] || { x: W * 0.35, y: H * 0.5 };
        const tx = isPathSpot ? anchor.x + 55 : anchor.x;
        const ty = isPathSpot ? anchor.y : Math.max(70, anchor.y - 72);
        const pulse = 22 + Math.sin(now * 0.008) * 5;
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(tx, ty, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
        ctx.beginPath();
        ctx.arc(tx, ty, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isPathSpot ? 'Coloca Trampa aquí' : 'Haz clic aquí para colocar', tx, ty - pulse - 6);
        ctx.restore();
      }

      // Towers (detailed sculpted 2D sprites)
      for (const t of sim.towers) {
        const def = TOWERS.find((d) => d.id === t.type)!;
        const isSelected = selectedTowerId === t.id;
        if (isSelected) {
          ctx.beginPath();
          ctx.arc(t.x, t.y, def.range + (t.level - 1) * 18, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Charge-up glow arc
        if (t.chargeAnim > 0.15) {
          ctx.beginPath();
          ctx.arc(t.x, t.y, 21 + t.chargeAnim * 4, 0, Math.PI * 2 * t.chargeAnim);
          ctx.strokeStyle = def.accent;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        drawTowerSprite(
          ctx,
          t.type,
          t.x,
          t.y,
          t.chargeAnim,
          profile.equippedElfSkin,
          t.synergies.length > 0,
          now,
          t.level
        );

        // Tower level stars
        for (let lv = 0; lv < t.level; lv++) {
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(t.x - 6 + lv * 6, t.y + 21, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Frozen crystal shield overlay (Tormenta de Nieve)
        if (t.frozen) {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.55)';
          ctx.beginPath();
          ctx.moveTo(t.x, t.y - 24);
          ctx.lineTo(t.x + 20, t.y - 6);
          ctx.lineTo(t.x + 14, t.y + 18);
          ctx.lineTo(t.x - 14, t.y + 18);
          ctx.lineTo(t.x - 20, t.y - 6);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#e0f2fe';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Enemies (detailed 2D sprites + cosmetics)
      for (const e of sim.enemies) {
        drawEnemySprite(
          ctx,
          e.kind,
          e.x,
          e.y,
          e.radius,
          e.frozenTimer > 0 || sim.freezeTimer > 0,
          e.stunTimer > 0,
          e.blindTimer > 0,
          e.hidden,
          profile.enabledEnemyCosmetics,
          now
        );

        // HP bar
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(e.x - e.radius, e.y - e.radius - 11, e.radius * 2, 4.5);
        ctx.fillStyle = e.isBoss ? '#facc15' : '#10b981';
        ctx.fillRect(
          e.x - e.radius,
          e.y - e.radius - 11,
          e.radius * 2 * Math.max(0, e.hp / e.maxHp),
          4.5
        );
      }

      // Projectiles (arrows, shurikens, arcane bolts, snowballs)
      for (const p of sim.projectiles) {
        if (p.isLaser && p.targetX !== undefined && p.targetY !== undefined) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.targetX, p.targetY);
          ctx.stroke();
        } else {
          drawProjectileSprite(
            ctx,
            p.x,
            p.y,
            p.vx,
            p.vy,
            p.sourceType,
            profile.equippedElfSkin,
            p.color,
            now
          );
        }
      }

      // Dropped Chocolate Coins (star-embossed coins)
      for (const c of sim.droppedCoins) {
        const pulse = 1 + Math.sin(now * 0.01 + c.id) * 0.14;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(pulse, pulse);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#451a03';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('$', 0, 3.5);
        ctx.restore();
      }

      // Flying Sleigh Surprise
      if (sim.flyingSleigh) {
        drawFlyingSleigh(ctx, sim.flyingSleigh.x, sim.flyingSleigh.y, sim.flyingSleigh.dir, now);
      }

      // Rudolph Sweeping Laser Overlay
      if (sim.rudolphTimer > 0) {
        drawRudolphLaser(ctx, W, sim.rudolphY);
      }

      // Mint Frost Screen Tint
      if (sim.freezeTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fillRect(0, 0, W, H);
      }

      // Confetti & Glitter Particles
      for (const pt of sim.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // Floating texts
      for (const ft of sim.floatingTexts) {
        ctx.globalAlpha = Math.min(1, ft.life);
        ctx.fillStyle = ft.color;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;

      // Falling Snow + Corner Snow Accumulation
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (const f of sim.snowflakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.quadraticCurveTo(40, H - sim.cornerSnowLeft, 130, H);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W, H);
      ctx.quadraticCurveTo(W - 40, H - sim.cornerSnowRight, W - 130, H);
      ctx.fill();

      // Twinkling Border Holiday Lights
      const bulbColors = ['#f43f5e', '#10b981', '#fbbf24', '#38bdf8'];
      const phaseTick = Math.floor(now / 420);
      for (let lx = 24; lx < W; lx += 44) {
        const idx = Math.floor(lx / 44);
        const lit = (idx + phaseTick) % 2 === 0;
        const col = bulbColors[idx % bulbColors.length];
        ctx.fillStyle = col;
        ctx.globalAlpha = lit ? 0.95 : 0.3;
        ctx.beginPath();
        ctx.arc(lx, 7, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lx, H - 7, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // Sync React HUD at ~10Hz
      hudTick += dt;
      if (hudTick >= 0.1) {
        hudTick = 0;
        setHud({
          coins: sim.coins,
          lives: sim.lives,
          wave: sim.wave,
          maxWaves: sim.maxWaves,
          score: sim.score,
          flashTimeLeft: Math.ceil(sim.flashTimeLeft),
          flashCookiesUsed: sim.flashCookiesUsed,
          waveActive: sim.waveActive,
          prepCountdown: Math.max(0, sim.prepTimer),
          enemiesLeft: sim.enemies.length + sim.spawnQueue.length,
          counterattackReady: sim.wave >= 5 && !counterattackUsed,
          doubleDmgActive: sim.damageTimer > 0,
        });
        setCookieCooldowns({ ...sim.cooldowns });
        setActiveBuffs({
          haste: Math.ceil(sim.hasteTimer),
          doubleDamage: sim.damageTimer > 5000 ? 99 : Math.ceil(sim.damageTimer),
          freezeAll: Math.ceil(sim.freezeTimer),
          rudolphBeam: Math.ceil(sim.rudolphTimer),
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('click', onCanvasClick);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', finishPointerDrag);
      canvas.removeEventListener('pointercancel', finishPointerDrag);
      towerDragRef.current = null;
    };
  }, [
    world,
    paused,
    showCounterattack,
    selectedTool,
    selectedTowerId,
    mode,
    levelNumber,
    dailyConfig,
    profile.skillRanks,
    profile.equippedElfSkin,
    profile.enabledEnemyCosmetics,
    equippedCookie.mechanicTag,
    counterattackUsed,
    recomputeSynergies,
    startNextWave,
    buildWaveQueue,
    finishMatch,
    showToast,
  ]);

  const selectedTowerObj = useMemo(() => {
    if (!selectedTowerId || !simRef.current) return null;
    return simRef.current.towers.find((t) => t.id === selectedTowerId) || null;
  }, [selectedTowerId, hud]);

  const upgradeSelectedTower = () => {
    const sim = simRef.current;
    if (!sim || !selectedTowerId) return;
    const t = sim.towers.find((tw) => tw.id === selectedTowerId);
    if (!t || t.level >= 3) return;
    const cost = 55 * t.level;
    if (sim.coins < cost) {
      showToast('Necesitas más Monedas de Chocolate para mejorar.');
      return;
    }
    sim.coins -= cost;
    t.level += 1;
    audioEngine.playDing();
    setSelectedTowerId(t.id);
  };

  const sellSelectedTower = () => {
    const sim = simRef.current;
    if (!sim || !selectedTowerId) return;
    const idx = sim.towers.findIndex((tw) => tw.id === selectedTowerId);
    if (idx === -1) return;
    const t = sim.towers[idx];
    const def = TOWERS.find((d) => d.id === t.type)!;
    sim.coins += Math.round((def.cost + (t.level - 1) * 50) * 0.7);
    sim.towers.splice(idx, 1);
    recomputeSynergies(sim.towers);
    setSelectedTowerId(null);
    audioEngine.playDing();
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
    if (!next) audioEngine.startMusic();
  };

  const currentCoachStep =
    coachStepIndex !== null && levelTutorial ? levelTutorial.steps[coachStepIndex] || null : null;

  const finishCoachTutorial = () => {
    setCoachStepIndex(null);
    onDismissTutorial(tutorialStorageKey);
  };

  const advanceCoachStep = () => {
    if (!levelTutorial || coachStepIndex === null) return;
    if (coachStepIndex + 1 >= levelTutorial.steps.length) {
      finishCoachTutorial();
    } else {
      setCoachStepIndex(coachStepIndex + 1);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-2 py-3 sm:px-4 sm:py-5 pb-5">
      {/* Top Arena HUD */}
      <div
        className={`sticky top-0 z-30 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[#10202d]/95 px-3 py-2 shadow-xl backdrop-blur-md transition-shadow sm:mb-4 sm:gap-4 sm:px-5 sm:py-3 ${
          currentCoachStep?.spotlight === 'hud_wave'
            ? 'border-amber-400 ring-2 ring-amber-400/60'
            : 'border-white/10'
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-5">
          <div>
            <div className="text-xs text-slate-400">
              {mode === 'campaign'
                ? `${world.name} · Nivel ${levelNumber}`
                : mode === 'daily_grinch'
                  ? `Desafío Diario Grinch (${dailyConfig?.displayDate}) · ${world.name}`
                  : mode === 'flash'
                    ? 'Modo Flash · Supervivencia 3 min'
                    : mode === 'chaos'
                      ? 'Modo Caos Total'
                      : mode === 'infinite'
                        ? 'Modo Infinito'
                        : `Evento · ${world.name}`}
            </div>
            <div className="font-mono-num flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold sm:gap-4 sm:text-sm">
              <span className="text-amber-400">{hud.coins} Monedas</span>
              <span className="text-slate-600">·</span>
              <span className="text-rose-400">Taller: {hud.lives}/20</span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400">
                Oleada {hud.wave}
                {hud.maxWaves < 999 ? `/${hud.maxWaves}` : ''}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-white">{hud.score.toLocaleString()} pts</span>
              {mode === 'flash' && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="text-cyan-300">
                    {Math.floor(hud.flashTimeLeft / 60)}:
                    {String(hud.flashTimeLeft % 60).padStart(2, '0')}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {hud.counterattackReady && (
            <button
              onClick={() => setShowCounterattack(true)}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-lime-500 px-2.5 py-2 text-[10px] font-bold text-slate-950 hover:bg-lime-400 transition-colors whitespace-nowrap sm:gap-1.5 sm:px-3.5 sm:text-xs"
            >
              <Swords className="h-4 w-4" />
              Contraataque Ninja
            </button>
          )}
          {!hud.waveActive && !endSummary && (
            <button
              onClick={startNextWave}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-[10px] font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap font-mono-num sm:gap-1.5 sm:px-3.5 sm:text-xs"
            >
              <Clock className="h-3.5 w-3.5" />
              {currentCoachStep
                ? `Preparando Oleada ${hud.wave}`
                : `Oleada ${hud.wave} en ${Math.max(1, Math.ceil(hud.prepCountdown))}s · Adelantar`}
            </button>
          )}
          {levelTutorial && (
            <button
              onClick={() => setCoachStepIndex(0)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 whitespace-nowrap"
            >
              <HelpCircle className="h-4 w-4" />
              Guía Nv.{levelNumber}
            </button>
          )}
          <button
            onClick={onOpenManual}
            aria-label="Abrir Manual de Juego"
            title="Manual de Juego"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 whitespace-nowrap"
          >
            <BookOpen className="h-4 w-4" />
            Manual
          </button>
          <div className="hidden sm:flex items-center rounded-lg border border-slate-700 bg-slate-900 p-0.5 font-mono-num text-xs">
            <button
              type="button"
              onClick={() => setGameSpeed(1)}
              className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                gameSpeed === 1 ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              x1
            </button>
            <button
              type="button"
              onClick={() => setGameSpeed(2)}
              className={`rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                gameSpeed === 2 ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              x2
            </button>
          </div>
          <button
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Reanudar' : 'Pausar'}
            className="hidden sm:inline-flex rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 sm:p-2.5"
          >
            {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </button>
          <button
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={initSim}
            aria-label="Reiniciar partida"
            className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={onExit}
            className="rounded-lg border border-slate-700 px-2.5 py-2 text-[10px] font-medium text-slate-300 hover:bg-slate-800 whitespace-nowrap sm:px-3 sm:text-xs"
          >
            Salir
          </button>
        </div>
      </div>

      {/* Main Arena Grid */}
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={880}
            height={500}
            className="w-full rounded-2xl border border-cyan-300/15 shadow-[0_12px_42px_rgba(0,0,0,.38)] cursor-crosshair touch-none"
          />

          {/* Auto-Wave Preparation Countdown Overlay on Canvas */}
          {!hud.waveActive && !endSummary && !currentCoachStep && (
            <div className="pointer-events-none absolute left-1/2 top-2 z-20 flex max-w-[88%] -translate-x-1/2 items-center gap-1.5 rounded-full border border-emerald-400/35 bg-slate-950/75 px-3 py-1.5 text-[10px] font-semibold text-emerald-100 shadow-lg backdrop-blur-md font-mono-num sm:top-4 sm:gap-2.5 sm:px-4 sm:py-2 sm:text-xs">
              <Clock className="h-3.5 w-3.5 text-emerald-400" />
              <span>
                ¡Prepárate! La Oleada {hud.wave} comienza sola en{' '}
                {Math.max(1, Math.ceil(hud.prepCountdown))}s
              </span>
            </div>
          )}

          {activeNotice && (
            <div className="pointer-events-none absolute left-1/2 top-11 z-20 max-w-[86%] -translate-x-1/2 rounded-full border border-amber-400/35 bg-slate-950/80 px-3 py-1.5 text-center text-[10px] font-semibold text-amber-100 shadow-lg backdrop-blur-md sm:top-14 sm:rounded-lg sm:px-4 sm:py-2 sm:text-xs">
              {activeNotice}
            </div>
          )}

          {/* Candy Crush Style Interactive Mentor Bubble */}
          {currentCoachStep && levelTutorial && (
            <div className="mt-3 rounded-xl border-2 border-amber-400/80 bg-[#102436] p-4 shadow-2xl">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3 shrink-0">
                  <ElfMentorSvg size={60} />
                  {coachStepIndex === 0 && (
                    <TowerBadgeSvg type={levelTutorial.newTower} size={46} />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300">
                      {levelTutorial.unlockBannerTitle} · Paso {(coachStepIndex ?? 0) + 1}/
                      {levelTutorial.steps.length}
                    </span>
                    <button
                      onClick={finishCoachTutorial}
                      className="text-[11px] text-slate-400 hover:text-white underline"
                    >
                      Saltar guía
                    </button>
                  </div>
                  <h4 className="mt-0.5 text-base font-bold text-white">
                    {currentCoachStep.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200">
                    {currentCoachStep.dialogue}
                  </p>
                  {levelTutorial.comboTip && coachStepIndex === levelTutorial.steps.length - 1 && (
                    <div className="mt-1.5 text-[11px] font-semibold text-emerald-300">
                      {levelTutorial.comboTip}
                    </div>
                  )}
                  {currentCoachStep.actionHint && (
                    <div className="mt-1.5 text-[11px] font-medium text-amber-200">
                      {currentCoachStep.actionHint}
                    </div>
                  )}
                </div>

                <div className="flex sm:flex-col items-center justify-end gap-2 shrink-0">
                  <button
                    onClick={advanceCoachStep}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    {coachStepIndex !== null &&
                    coachStepIndex + 1 >= levelTutorial.steps.length
                      ? '¡A defender!'
                      : 'Siguiente'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Active Cookies Hotbar */}
                    {/* Mobile defense dock: compact, touch-friendly and kept below the battlefield */}
          <section className="mt-3 space-y-2.5 rounded-2xl border border-cyan-300/20 bg-gradient-to-b from-[#102b3b] to-[#091722] p-3 shadow-[0_10px_30px_rgba(0,0,0,.3)] lg:hidden">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold tracking-wide text-white">🍪 Defensas del Taller</h3>
                <p className="mt-0.5 text-[10px] text-slate-400">Elige una y toca un espacio libre del mapa.</p>
              </div>
              <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-200">{hud.coins} monedas</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TOWERS.map((tower) => {
                const isUnlocked = unlockedTowers.includes(tower.id);
                const active = selectedTool === tower.id && isUnlocked;
                return (
                  <button
                    key={tower.id}
                    type="button"
                    disabled={!isUnlocked || paused || !!endSummary}
                    onClick={() => isUnlocked && setSelectedTool(tower.id)}
                    className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition-all ${!isUnlocked ? 'border-white/5 bg-slate-950/50 opacity-50' : active ? 'border-amber-300 bg-amber-500/15 ring-1 ring-amber-300/50 shadow-[0_0_16px_rgba(251,191,36,.12)]' : 'border-cyan-200/10 bg-[#142c3c] hover:border-cyan-200/30'}`}
                  >
                    <TowerBadgeSvg type={tower.id} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-bold text-white">{tower.name}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-amber-300">{isUnlocked ? `🪙 ${tower.cost}` : `Nivel ${TOWER_UNLOCK_LEVEL[tower.id]}`}</span>
                    </span>
                    {active && <span className="text-[10px] text-emerald-300">✓</span>}
                  </button>
                );
              })}
            </div>
            {selectedTowerObj && (
              <div className="flex items-center gap-2 rounded-xl border border-amber-300/25 bg-slate-950/60 p-2.5">
                <TowerBadgeSvg type={selectedTowerObj.type} size={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11px] font-bold text-white">{TOWERS.find((tower) => tower.id === selectedTowerObj.type)?.name} · Nv.{selectedTowerObj.level}</p>
                  <p className="truncate text-[10px] text-amber-200">{selectedTowerObj.synergies.length ? selectedTowerObj.synergies.join(' · ') : 'Defensa seleccionada'}</p>
                </div>
                {selectedTowerObj.level < 3 && <button onClick={upgradeSelectedTower} className="rounded-lg bg-emerald-600 px-2.5 py-2 text-[10px] font-bold text-white">Mejorar</button>}
                <button onClick={sellSelectedTower} className="rounded-lg border border-rose-400/40 px-2.5 py-2 text-[10px] font-bold text-rose-200">Vender</button>
                <button onClick={() => setSelectedTowerId(null)} aria-label="Cerrar selección" className="px-1 text-slate-400">×</button>
              </div>
            )}
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
              {hud.counterattackReady ? (
                <button onClick={() => setShowCounterattack(true)} className="rounded-xl border border-lime-300/30 bg-lime-500/15 px-3 py-3 text-[10px] font-extrabold text-lime-200">🥷 Ninja</button>
              ) : (
                <button onClick={toggleMute} aria-label={muted ? 'Activar sonido' : 'Silenciar'} className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-3 text-slate-200">{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
              )}
              <div className="flex items-center justify-center gap-1 rounded-xl border border-white/10 bg-slate-950/70 p-1">
                <button onClick={() => setGameSpeed(1)} className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold ${gameSpeed === 1 ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}>×1</button>
                <button onClick={() => setGameSpeed(2)} className={`flex-1 rounded-lg px-3 py-2 text-xs font-extrabold ${gameSpeed === 2 ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}>×2</button>
              </div>
              <button onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Reanudar' : 'Pausar'} className="rounded-xl border border-cyan-300/20 bg-slate-900/80 px-3 py-3 text-cyan-100">{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}</button>
            </div>
            {!hud.waveActive && !endSummary && (
              <button onClick={startNextWave} className="w-full rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg">⚔️ Adelantar oleada {hud.wave} · {Math.max(1, Math.ceil(hud.prepCountdown))}s</button>
            )}
          </section>

          <div
            className={`mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 rounded-xl transition-all ${
              currentCoachStep?.spotlight === 'cookies'
                ? 'p-1.5 ring-2 ring-amber-400 bg-amber-500/10'
                : ''
            }`}
          >
            {CORE_ACTIVE_COOKIES.map((cookie) => {
              const cd = cookieCooldowns[cookie.id];
              const isFlashMax = mode === 'flash' && hud.flashCookiesUsed >= 3;
              const disabled = cd > 0 || isFlashMax || paused;
              return (
                <button
                  key={cookie.id}
                  onClick={() => activateCookie(cookie.id)}
                  disabled={disabled}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                    disabled
                      ? 'border-white/5 bg-slate-900/50 text-slate-500 cursor-not-allowed'
                      : 'border-amber-500/30 bg-[#152836] text-slate-100 hover:border-amber-400 hover:bg-[#1a3344]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{cookie.name}</div>
                    <div className="truncate text-[11px] text-slate-400 font-mono-num">
                      {cd > 0 ? `Recarga ${Math.ceil(cd)}s` : `Tecla ${cookie.hotkey}`}
                    </div>
                  </div>
                  <ActiveCookieBadgeSvg id={cookie.id} size={28} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Defense Dock */}
        <aside className="hidden lg:flex flex-col gap-4 rounded-xl border border-white/10 bg-[#10202d] p-4">
          <div>
            <h3 className="text-sm font-semibold text-white">Defensas del Taller</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {mode === 'campaign' && levelNumber < 6
                ? 'Desbloqueas una defensa nueva en cada nivel inicial.'
                : 'Coloca torres juntas para activar combos.'}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2">
              {TOWERS.map((t) => {
                const isUnlocked = unlockedTowers.includes(t.id);
                const active = selectedTool === t.id && isUnlocked;
                const isTutorialTarget =
                  currentCoachStep?.spotlight === 'dock_tower' &&
                  levelTutorial?.newTower === t.id;
                return (
                  <button
                    key={t.id}
                    disabled={!isUnlocked}
                    onClick={() => isUnlocked && setSelectedTool(t.id)}
                    className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition-all ${
                      !isUnlocked
                        ? 'border-white/5 bg-slate-950/60 opacity-60 cursor-not-allowed'
                        : isTutorialTarget
                          ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/70'
                          : active
                            ? 'border-amber-400 bg-amber-500/10'
                            : 'border-white/10 bg-slate-900/60 hover:bg-slate-900'
                    }`}
                  >
                    <TowerBadgeSvg type={t.id} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold text-white">
                          {t.name}
                        </span>
                        {isUnlocked ? (
                          <span className="font-mono-num text-xs font-bold text-amber-400">
                            {t.cost}
                          </span>
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                        )}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {isUnlocked
                          ? `Combo: ${t.synergyName}`
                          : `Se desbloquea en Nivel ${TOWER_UNLOCK_LEVEL[t.id]}`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Tower Controls */}
          {selectedTowerObj && (
            <div className="rounded-lg border border-amber-400/30 bg-slate-900/90 p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-white">
                <span>
                  {TOWERS.find((t) => t.id === selectedTowerObj.type)?.name} · Nv.{selectedTowerObj.level}
                </span>
                <button
                  onClick={() => setSelectedTowerId(null)}
                  className="text-slate-400 hover:text-white"
                >
                  Cerrar
                </button>
              </div>
              {selectedTowerObj.synergies.length > 0 && (
                <div className="mt-1 text-[11px] text-amber-300">
                  Sinergia activa: {selectedTowerObj.synergies.join(', ')}
                </div>
              )}
              <div className="mt-2.5 flex gap-2">
                {selectedTowerObj.level < 3 && (
                  <button
                    onClick={upgradeSelectedTower}
                    className="flex-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Mejorar ({55 * selectedTowerObj.level})
                  </button>
                )}
                <button
                  onClick={sellSelectedTower}
                  className="rounded-md border border-rose-500/40 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/10"
                >
                  Vender
                </button>
              </div>
            </div>
          )}

          {/* Equipped Legendary Blessing & Active Buffs */}
          <div className="mt-auto rounded-lg border border-white/10 bg-slate-900/60 p-3">
            <div className="flex items-center gap-2.5">
              <CookieArtSvg cookie={equippedCookie} size={38} />
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-amber-300">
                  {equippedCookie.name}
                </div>
                <div className="text-[11px] text-slate-400 line-clamp-2">
                  {equippedCookie.effectSummary}
                </div>
              </div>
            </div>

            {(activeBuffs.haste > 0 || activeBuffs.doubleDamage > 0 || activeBuffs.freezeAll > 0) && (
              <div className="mt-2.5 flex flex-wrap gap-2 text-[11px] font-mono-num text-emerald-300 border-t border-white/10 pt-2">
                {activeBuffs.haste > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Zap className="h-3 w-3" /> Velocidad {activeBuffs.haste}s
                  </span>
                )}
                {activeBuffs.doubleDamage > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3 w-3" /> Daño x2
                  </span>
                )}
                {activeBuffs.freezeAll > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Shield className="h-3 w-3" /> Hielo {activeBuffs.freezeAll}s
                  </span>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Counterattack Overlay */}
      {showCounterattack && (
        <CounterattackMiniGame
          unlockedSkins={profile.unlockedElfSkins}
          onCancel={() => setShowCounterattack(false)}
          onComplete={({ victory, stolenCoins, unlockedSkin }) => {
            setShowCounterattack(false);
            setCounterattackUsed(true);
            if (simRef.current) {
              simRef.current.coins += stolenCoins;
              simRef.current.score += victory ? 1200 : 300;
            }
            onCounterattackReward(stolenCoins, unlockedSkin);
            showToast(`+${stolenCoins} Monedas robadas al Grinch!`);
          }}
        />
      )}

      {/* Match Over Modal */}
      {endSummary && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#10202d] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-white">
              {endSummary.victory ? '¡Taller Protegido!' : 'El Taller Cayó'}
            </h2>
            {endSummary.victory && endSummary.mode === 'campaign' && endSummary.starsEarned && (
              <div className="mt-3 flex items-center justify-center gap-2">
                {[1, 2, 3].map((st) => (
                  <Star
                    key={st}
                    className={`h-7 w-7 ${
                      st <= (endSummary.starsEarned ?? 0)
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}
            <p className="mt-2 text-sm text-slate-300">
              {endSummary.victory
                ? endSummary.mode === 'daily_grinch'
                  ? '¡Superaste el Desafío Diario del Grinch en condiciones igualadas!'
                  : 'Has rechazado la invasión navideña con maestría.'
                : 'Los enemigos superaron las defensas esta vez.'}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-slate-900/70 p-4 text-left font-mono-num">
              <div>
                <div className="text-[11px] text-slate-400">Puntuación</div>
                <div className="text-lg font-bold text-white">{endSummary.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Monedas Ganadas</div>
                <div className="text-lg font-bold text-amber-400">+{endSummary.coinsEarned}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Experiencia</div>
                <div className="text-lg font-bold text-sky-400">+{endSummary.xpEarned} XP</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Oleada Alcanzada</div>
                <div className="text-lg font-bold text-emerald-400">{endSummary.waveReached}</div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {endSummary.victory && mode === 'campaign' && levelNumber < 50 && onNextLevel && (
                <button
                  onClick={onNextLevel}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
                >
                  Siguiente Nivel (Nv. {levelNumber + 1})
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={initSim}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                Jugar de Nuevo
              </button>
              <button
                onClick={onExit}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
              >
                Volver al Centro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

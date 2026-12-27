import {Inbox} from './components/Inbox'
import { Kitchen } from './components/Kitchen';
import { kitchenStart } from './data/kitchen';
import { playSlots } from './utils/neriumSync';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchNeriumDuelHistory, recordNeriumDuel, shareNeriumAchievements } from './utils/neriumSync';
import {
  Award,
  BookOpen,
  CalendarCheck,
  Dumbbell,
  Flame,
  Gift,
  Heart,
  Music,
  Share2,
  Shield,
  Sparkles,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AccountSetupModal } from './components/AccountSetupModal';
import { AvatarBadge } from './components/AvatarBadge';
import { DailyEngagementSection } from './components/DailyEngagementSection';
import { DragonStage } from './components/DragonStage';
import { DuelModal } from './components/DuelModal';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { MinigameArena } from './components/MinigameArena';
import { ProfileModal } from './components/ProfileModal';
import { TutorialOverlay } from './components/TutorialOverlay';
import { SlotsModal } from './components/SlotsModal';
import {
  ACHIEVEMENTS,
  getLeagueForXp,
  getTodayEvent,
  LEAGUES,
  MINIGAME_META,
  STREAK_CALENDAR_REWARDS,
  utcDateKey,
  utcWeekStartKey,
} from './data/gameData';
import {
  DailyActionId,
  DailyMissionDef,
  DuelHistoryEntry,
  DuelSettlement,
  DragonAuraId,
  FloatingPopup,
  GameState,
  MinigameId,
  MinigameMode,
  RivalPlayer,

} from './types/game';
import { clearDragonSession, fetchNeriumGroupTotal, fetchNeriumLeaderboard, getDragonSession, saveNeriumGameState, syncNeriumProfile } from './utils/neriumSync';
import type { DragonAccountUser } from './utils/neriumSync';
import { soundEngine } from './utils/sound';

const STORAGE_KEY = 'nerium.dragon.competitive.v4';

function createInitialState(): GameState {
  const today = utcDateKey();
  const weekStart = utcWeekStartKey();
  return {
    accountCreated: false,
    tutorialCompleted: false,
    playerName: 'Guardián Ígneo',
    username: 'dragon_player',
    passwordHash: null,
    avatarIcon: 'dragon',
    avatarPhotoDataUrl: null,
    avatarPhotoSizeKb: null,
    selectedFrame: 'iron',
    unlockedRankFrames: [],
    selectedTitle: 'Aprendiz del Nido',
    points: 120,
    weeklyPoints: 120,
    weeklyWindowUtcStart: weekStart,
    groupBonusTotal: 0,
    streak: 1,
    streakCycleDay: 1,
    streakRewardClaimedDate: null,
    feeds: 0,
    combo: 0,
    bestCombo: 0,
    fury: 30,
    duelsWon: 0,
    duelsPlayed: 0,
    selectedAura: 'crimson',
    unlockedAchievements: [],
    dailyActions: {
      checkin: null,
      gift: null,
      feed: null,
      train: null,
      pet: null,
    },
    lastWheelDate: null,
    wheelExtraSpins: 0,
    wheelNextMultiplier: 1,
    dailyMissions: {
      date: today,
      minigamesWonToday: 0,
      duelsWonToday: 0,
      duelsPlayedToday: 0,
      actionsDoneToday: 0,
      maxComboToday: 0,
      claimedIds: [],
    },
    minigames: {
      quiz: { dailyLevel: 1, dailyWindowUtcDay: today, arcadeBestScore: 0, arcadeWins: 0, fastestMs: null },
      food: { dailyLevel: 1, dailyWindowUtcDay: today, arcadeBestScore: 0, arcadeWins: 0, fastestMs: null },
      memory: { dailyLevel: 1, dailyWindowUtcDay: today, arcadeBestScore: 0, arcadeWins: 0, fastestMs: null },
      reflex: { dailyLevel: 1, dailyWindowUtcDay: today, arcadeBestScore: 0, arcadeWins: 0, fastestMs: null },
    },
    rivals: [],
    soundOn: true,
    musicOn: false,
    lastActiveDate: today,
    neriumConnected: false,
    neriumUsername: null,
  };
}

function loadState(): GameState {
  const base = createInitialState();
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem('nerium.dragon.competitive.v3') ||
      localStorage.getItem('nerium.dragon.competitive.v2');
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const today = utcDateKey();
    const weekStart = utcWeekStartKey();

    const mergedMinigames = { ...base.minigames };
    (Object.keys(mergedMinigames) as MinigameId[]).forEach((key) => {
      const saved = parsed.minigames?.[key];
      if (saved) {
        mergedMinigames[key] =
          saved.dailyWindowUtcDay === today
            ? saved
            : { ...saved, dailyLevel: 1, dailyWindowUtcDay: today };
      }
    });

    let streak = Number(parsed.streak ?? base.streak);
    let streakCycleDay = Number(parsed.streakCycleDay ?? 1);
    if (parsed.lastActiveDate && parsed.lastActiveDate !== today) {
      const prev = new Date(parsed.lastActiveDate).getTime();
      const now = new Date(today).getTime();
      const diffDays = Math.round((now - prev) / 86400000);
      if (diffDays === 1) {
        streak += 1;
        streakCycleDay = streakCycleDay >= 7 ? 1 : streakCycleDay + 1;
      } else {
        streak = 1;
        streakCycleDay = 1;
      }
    }

    const missions =
      parsed.dailyMissions && parsed.dailyMissions.date === today
        ? parsed.dailyMissions
        : base.dailyMissions;

    const hasSession = Boolean(localStorage.getItem('nerium.dragon.webSession.v1'));
    return {
      ...base,
      ...parsed,
      weeklyPoints: parsed.weeklyWindowUtcStart && parsed.weeklyWindowUtcStart !== weekStart ? 0 : Number(parsed.weeklyPoints ?? base.weeklyPoints),
      weeklyWindowUtcStart: weekStart,
      groupBonusTotal: 0,
      accountCreated: hasSession,
      passwordHash: null,
      neriumConnected: hasSession,
      streak,
      streakCycleDay,
      dailyMissions: missions,
      lastActiveDate: today,
      minigames: mergedMinigames,
      unlockedRankFrames: Array.isArray(parsed.unlockedRankFrames) ? parsed.unlockedRankFrames : [],
      rivals: [],
    };
  } catch {
    return base;
  }
}

export default function App() {
  const [state, setState] = useState<GameState>(() => loadState());
  const [activeGame, setActiveGame] = useState<MinigameId | null>(null);
  const [groupTotalPoints, setGroupTotalPoints] = useState<number | null>(null);

  useEffect(() => {
    const openedWeek = utcWeekStartKey();
    const refreshUtcWindows = () => {
      const today = utcDateKey();
      const weekStart = utcWeekStartKey();
      if (weekStart !== openedWeek) { window.location.reload(); return; }
      setState((prev) => {
        const minigames = { ...prev.minigames };
        let minigamesChanged = false;
        (Object.keys(minigames) as MinigameId[]).forEach((key) => {
          const progress = minigames[key];
          if (progress.dailyWindowUtcDay !== today) {
            minigames[key] = { ...progress, dailyLevel: 1, dailyWindowUtcDay: today };
            minigamesChanged = true;
          }
        });
        const dailyMissions = prev.dailyMissions.date === today
          ? prev.dailyMissions
          : { date: today, minigamesWonToday: 0, duelsWonToday: 0, duelsPlayedToday: 0, actionsDoneToday: 0, maxComboToday: 0, claimedIds: [] };
        const weeklyChanged = prev.weeklyWindowUtcStart !== weekStart;
        if (!minigamesChanged && dailyMissions === prev.dailyMissions && !weeklyChanged) return prev;
        return {
          ...prev,
          minigames,
          dailyMissions,
          weeklyPoints: weeklyChanged ? 0 : prev.weeklyPoints,
          weeklyWindowUtcStart: weekStart,
        };
      });
    };
    refreshUtcWindows();
    const interval = window.setInterval(refreshUtcWindows, 15000);
    return () => window.clearInterval(interval);
  }, []);

  const [wheelOpen, setWheelOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [rulesGame, setRulesGame] = useState<MinigameId | null>(null);
  const [duelRival, setDuelRival] = useState<RivalPlayer | null>(null);
  const [duelHistory, setDuelHistory] = useState<DuelHistoryEntry[]>([]);
  const [duelHistoryLoading, setDuelHistoryLoading] = useState(false);
  const [hitTrigger, setHitTrigger] = useState(0);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [toastMsg, setToastMsg] = useState('');
  const [accountSessionReady, setAccountSessionReady] = useState(false);
  const [sharingAchievements, setSharingAchievements] = useState(false);
  const tapCountRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const refreshDuelHistory = useCallback(async () => {
    setDuelHistoryLoading(true);
    try {
      const records = await fetchNeriumDuelHistory();
      if (records) setDuelHistory(records);
    } finally {
      setDuelHistoryLoading(false);
    }
  }, []);

  const today = utcDateKey();
  const todayEvent = useMemo(() => getTodayEvent(), []);

  useEffect(() => {
    if (activeGame && state.minigames[activeGame].dailyLevel > 7) {
      setActiveGame(null);
    }
  }, [activeGame, state.minigames]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  useEffect(() => {
    soundEngine.soundEnabled = state.soundOn;
  }, [state.soundOn]);

  useEffect(() => {
    let active = true;
    if (!getDragonSession()) {
      setGroupTotalPoints(null);
      setState((prev) => ({ ...prev, accountCreated: false, neriumConnected: false, rivals: [] }));
      return () => { active = false; };
    }

    (async () => {
      const remoteBoard = await fetchNeriumLeaderboard();
      const groupTotal = await fetchNeriumGroupTotal();
      const remoteProfile = await syncNeriumProfile();
      if (!active) return;
      setGroupTotalPoints(groupTotal);

      if (!remoteProfile.ok || !remoteProfile.account) {
        clearDragonSession();
        setGroupTotalPoints(null);
        setAccountSessionReady(false);
        setState((prev) => ({ ...prev, accountCreated: false, neriumConnected: false, rivals: [] }));
        return;
      }

      const account = remoteProfile.account;
      const today = utcDateKey();
      const weekStart = utcWeekStartKey();
      const mergedMinigames = { ...state.minigames, ...(remoteProfile.state?.minigames || {}) };
      (Object.keys(mergedMinigames) as MinigameId[]).forEach((key) => {
        const progress = mergedMinigames[key];
        mergedMinigames[key] = {
          ...progress,
          arcadeWins: 0,
          arcadeBestScore: 0,
          ...(progress.dailyWindowUtcDay !== today ? { dailyLevel: 1, dailyWindowUtcDay: today } : {}),
        };
      });
      const mergedState: GameState = {
        ...state,
        ...(remoteProfile.state || {}),
        duelBalance:Number(remoteProfile.state?.duelBalance||0),
        weeklyPoints: remoteProfile.state?.weeklyWindowUtcStart && remoteProfile.state.weeklyWindowUtcStart !== weekStart ? 0 : Number(remoteProfile.state?.weeklyPoints ?? state.weeklyPoints),
        weeklyWindowUtcStart: weekStart,
        groupBonusTotal: 0,
        minigames: mergedMinigames,
        dailyMissions: remoteProfile.state?.dailyMissions?.date === today ? remoteProfile.state.dailyMissions : state.dailyMissions,
        accountCreated: true,
        neriumConnected: true,
        neriumUsername: account.username,
        playerName: account.displayName,
        username: account.username,
        passwordHash: null,
        avatarIcon: account.avatarId,
        avatarPhotoDataUrl: account.avatarDataUrl,
        avatarPhotoSizeKb: null,
        unlockedRankFrames: account.unlockedRankFrames,
        selectedFrame: account.equippedRankFrame
          ? (`rank_${account.equippedRankFrame}` as GameState['selectedFrame'])
          : ((remoteProfile.state?.selectedFrame as GameState['selectedFrame']) || state.selectedFrame),
        rivals: remoteBoard || [],
      };
      setState(mergedState);
      setAccountSessionReady(true);
      if (!remoteProfile.state) {
        await saveNeriumGameState(mergedState);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!accountSessionReady || !state.accountCreated) return;
    const snapshot = { ...state, passwordHash: null };
    const timer = window.setTimeout(() => {
      void saveNeriumGameState(snapshot);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [state, accountSessionReady]);

  useEffect(() => {
    if (!accountSessionReady || !state.accountCreated) return;
    let active = true;
    Promise.all([fetchNeriumLeaderboard(), fetchNeriumGroupTotal()]).then(([board, groupTotal]) => {
      if (!active) return;
      if (groupTotal !== null) setGroupTotalPoints(groupTotal);
      if (!board) return;
      setState((prev) => {
        if (JSON.stringify(prev.rivals) === JSON.stringify(board)) return prev;
        return { ...prev, rivals: board };
      });
    });
    return () => { active = false; };
  }, [state.points, state.weeklyPoints, state.streak, accountSessionReady]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(''), 2800);
  }, []);

  const spawnPopup = useCallback((text: string, tone: FloatingPopup['tone'] = 'xp') => {
    const id = Date.now() + Math.random();
    setPopups((prev) => [...prev.slice(-4), { id, text, tone }]);
    setHitTrigger((c) => c + 1);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 1100);
  }, []);

  const evaluateAchievements = useCallback(
    (nextState: GameState): GameState => {
      const newlyUnlocked = ACHIEVEMENTS.filter(
        (ach) => !nextState.unlockedAchievements.includes(ach.id) && ach.check(nextState)
      );
      if (newlyUnlocked.length === 0) return nextState;

      const bonus = newlyUnlocked.reduce((acc, a) => acc + a.rewardXp, 0);
      showToast(`Logro desbloqueado: ${newlyUnlocked[0].title} (+${bonus} XP)`);
      soundEngine.playCritical();
      return {
        ...nextState,
        points: nextState.points + bonus,
        weeklyPoints: nextState.weeklyPoints + bonus,
        unlockedAchievements: [
          ...nextState.unlockedAchievements,
          ...newlyUnlocked.map((a) => a.id),
        ],
      };
    },
    [showToast]
  );

  const totalGroupXp = groupTotalPoints ?? state.points;
  const league = useMemo(() => getLeagueForXp(state.weeklyPoints), [state.weeklyPoints]);

  const handleDragonTap = () => {
    tapCountRef.current += 1;
    soundEngine.playTone(540 + (tapCountRef.current % 5) * 45, 0.08, 'triangle', 0.04);
    const givesXp = tapCountRef.current % 8 === 0;
    setState((prev) => {
      const nextFury = Math.min(100, prev.fury + 6);
      const addedXp = givesXp ? 2 : 0;
      return evaluateAchievements({
        ...prev,
        fury: nextFury,
        points: prev.points + addedXp,
        weeklyPoints: prev.weeklyPoints + addedXp,
      });
    });
    spawnPopup(givesXp ? '+2 XP · +6% Furia' : '+6% Furia', 'xp');
  };

  const dailyActionConfig: Array<{
    id: DailyActionId;
    label: string;
    xp: number;
    icon: typeof CalendarCheck;
  }> = [
    { id: 'checkin', label: 'Check-in', xp: 25, icon: CalendarCheck },
    { id: 'gift', label: 'Regalo diario', xp: 30, icon: Gift },
    { id: 'feed', label: 'Alimentar', xp: 20, icon: Utensils },
    { id: 'train', label: 'Entrenar', xp: 25, icon: Dumbbell },
    { id: 'pet', label: 'Acariciar', xp: 15, icon: Heart },
  ];

  const handleDailyAction = (actionId: DailyActionId, baseXp: number) => {
    if (state.dailyActions[actionId] === today) {
      showToast('Ya completaste esta acción hoy.');
      return;
    }
    const earned = Math.round(baseXp * league.multiplier);
    soundEngine.playSuccess();
    spawnPopup(`+${earned} XP`, 'xp');
    showToast(`+${earned} XP ganados (Liga ×${league.multiplier.toFixed(2)})`);

    setState((prev) =>
      evaluateAchievements({
        ...prev,
        points: prev.points + earned,
        weeklyPoints: prev.weeklyPoints + earned,
        feeds: actionId === 'feed' ? prev.feeds + 1 : prev.feeds,
        fury: Math.min(100, prev.fury + 15),
        dailyActions: { ...prev.dailyActions, [actionId]: today },
        dailyMissions: {
          ...prev.dailyMissions,
          actionsDoneToday: prev.dailyMissions.actionsDoneToday + 1,
        },
      })
    );
  };

  const handleClaimStreakDay = () => {
    if (state.streakRewardClaimedDate === today) return;
    const reward =
      STREAK_CALENDAR_REWARDS[Math.max(0, Math.min(6, state.streakCycleDay - 1))];
    soundEngine.playCritical();
    spawnPopup(`Día ${state.streakCycleDay} · +${reward.xp} XP`, 'crit');
    showToast(`Recompensa del Día ${state.streakCycleDay} reclamada: ${reward.label}`);

    setState((prev) =>
      evaluateAchievements({
        ...prev,
        points: prev.points + reward.xp,
        weeklyPoints: prev.weeklyPoints + reward.xp,
        wheelExtraSpins: prev.wheelExtraSpins + reward.spins,
        fury: Math.min(100, prev.fury + reward.fury),
        streakRewardClaimedDate: today,
      })
    );
  };

  const handleClaimMission = (mission: DailyMissionDef) => {
    if (state.dailyMissions.claimedIds.includes(mission.id)) return;
    soundEngine.playCritical();
    spawnPopup(`Misión +${mission.rewardXp} XP`, 'crit');
    showToast(
      `¡Misión completada! +${mission.rewardXp} XP${mission.rewardSpins > 0 ? ` y +${mission.rewardSpins} tirada extra` : ''}`
    );

    setState((prev) =>
      evaluateAchievements({
        ...prev,
        points: prev.points + mission.rewardXp,
        weeklyPoints: prev.weeklyPoints + mission.rewardXp,
        wheelExtraSpins: prev.wheelExtraSpins + mission.rewardSpins,
        dailyMissions: {
          ...prev.dailyMissions,
          claimedIds: [...prev.dailyMissions.claimedIds, mission.id],
        },
      })
    );
  };

  const duelLimit = 5 + (state.bonusDuelDate === today ? state.bonusDuels ?? 0 : 0);
  const spinSlots = async () => {
    if (!await saveNeriumGameState(state)) throw new Error('Vuelve a abrir el juego para sincronizar tu progreso.');
    const result = await playSlots(state.slotVersion ?? 0, utcDateKey());
    setState(prev => evaluateAchievements({ ...prev, ...result.patch }));
    return result;
  };

  const handleMinigameWin = useCallback(
    (game: MinigameId, mode: MinigameMode, speedBonus: number, reactionMs: number) => {
      const base = MINIGAME_META[game].xpBase;
      const isCrit = state.fury >= 100;
      const comboMult = 1 + Math.min(state.combo, 6) * 0.25;
      const eventMult = todayEvent.focusGame === game ? todayEvent.xpMultiplier : 1.0;
      const rawEarned = Math.round((base + speedBonus) * comboMult * league.multiplier * eventMult);
      const totalEarned = isCrit ? rawEarned * 2 : rawEarned;

      if (isCrit) {
        soundEngine.playCritical();
        spawnPopup(`CRÍTICO ×2 · +${totalEarned} XP`, 'crit');
      } else {
        soundEngine.playSuccess();
        spawnPopup(`+${totalEarned} XP`, 'xp');
      }

      setState((prev) => {
        const nextCombo = prev.combo + 1;
        const prevProg = prev.minigames[game];
        const nextDailyLevel =
          mode === 'daily' ? Math.min(8, prevProg.dailyLevel + 1) : prevProg.dailyLevel;
        const nextBestMs =
          prevProg.fastestMs === null ? reactionMs : Math.min(prevProg.fastestMs, reactionMs);

        return evaluateAchievements({
          ...prev,
          points: prev.points + totalEarned,
          weeklyPoints: prev.weeklyPoints + totalEarned,
          feeds: game === 'food' ? prev.feeds + 1 : prev.feeds,
          combo: nextCombo,
          bestCombo: Math.max(prev.bestCombo, nextCombo),
          fury: isCrit ? 0 : Math.min(100, prev.fury + (speedBonus > 0 ? 28 : 18)),
          dailyMissions: {
            ...prev.dailyMissions,
            minigamesWonToday: prev.dailyMissions.minigamesWonToday + 1,
            maxComboToday: Math.max(prev.dailyMissions.maxComboToday, nextCombo),
          },
          minigames: {
            ...prev.minigames,
            [game]: {
              ...prevProg,
              dailyLevel: nextDailyLevel,
              dailyWindowUtcDay: today,
              arcadeWins: 0,
              arcadeBestScore: 0,
              fastestMs: nextBestMs,
            },
          },
        });
      });
    },
    [state.fury, state.combo, league.multiplier, todayEvent, today, evaluateAchievements, spawnPopup]
  );

  const handleMinigameFail = useCallback(
    (_game: MinigameId, _reason: string) => {
      soundEngine.playError();
      spawnPopup('Combo reiniciado', 'penalty');
      setState((prev) => ({ ...prev, combo: 0 }));
    },
    [spawnPopup]
  );

  const handleDuelFinished = async (rival: RivalPlayer, won: boolean, duelId: string): Promise<DuelSettlement> => {
    if ((state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit) {
      throw new Error('Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.');
    }
    const settlement = await recordNeriumDuel(rival.username, won, duelId);
    spawnPopup(won ? 'Duelo ganado · +' + settlement.winnerXpAwarded + ' XP' : 'Duelo perdido · -' + settlement.loserXpLost + ' XP', 'duel');
    setState((prev) =>
      evaluateAchievements({
        ...prev,
        points: settlement.playerPoints,
        weeklyPoints: settlement.playerWeeklyPoints,
        duelsPlayed: settlement.playerDuelsPlayed,
        duelsWon: settlement.playerDuelsWon,
        fury: Math.min(100, prev.fury + (won ? 35 : 10)),
        dailyMissions: {
          ...prev.dailyMissions,
          duelsPlayedToday: settlement.playerDuelsPlayedToday,
          duelsWonToday: settlement.playerDuelsWonToday,
        },
        rivals: prev.rivals.map((entry) =>
          entry.username.toLowerCase() === rival.username.toLowerCase()
            ? { ...entry, points: settlement.rivalPoints, weeklyPoints: settlement.rivalWeeklyPoints, duelsWon: won ? entry.duelsWon : entry.duelsWon + 1 }
            : entry
        ),
      })
    );
    const board = await fetchNeriumLeaderboard();
    if (board) setState((prev) => ({ ...prev, rivals: board }));
    await refreshDuelHistory();
    return settlement;
  };
  const handleShareAchievements = async () => {
    if (sharingAchievements) return;
    setSharingAchievements(true);
    try {
      const result = await shareNeriumAchievements();
      if (result.ok) {
        showToast('¡Tu progreso se ha compartido en Dinámicas!');
        return;
      }
      const shareErrors: Record<string, string> = {
        account_session_required: "Tu sesión ha caducado. Inicia sesión de nuevo.",
        share_service_not_configured: "El servicio de compartir no está configurado.",
        account_state_not_found: "No se encontró tu progreso guardado.",
        community_connection_failed: "No se pudo conectar con COMUNITY.",
        invalid_community_response: "COMUNITY devolvió una respuesta inesperada. El servidor ha registrado el diagnóstico.",
        community_auth_failed: "COMUNITY rechazó la autorización del envío.",
        unauthorized: "La autorización de COMUNITY no es válida.",
        telegram_not_configured: "Falta configurar el envío de Telegram.",
        telegram_send_failed: "Telegram no pudo publicar en Dinámicas.",
        invalid_achievement_payload: "Los datos del logro no son válidos.",
        community_share_failed: "COMUNITY no pudo publicar el mensaje.",
        achievement_share_failed: "COMUNITY no pudo preparar la publicación.",
        database_or_service_unavailable: "El servidor del Dragón no pudo completar la solicitud.",
        connection_failed: "No se pudo conectar con el servidor del Dragón.",
      };
      showToast(shareErrors[result.error || ""] || ("No se pudo compartir (" + (result.error || "error_desconocido") + ")."));
    } catch {
      showToast('No se pudo completar el envío. Inténtalo de nuevo.');
    } finally {
      setSharingAchievements(false);
    }
  };

  const canSpinWheel = state.wheelExtraSpins > 0 || state.lastWheelDate !== today;
  const streakClaimedToday = state.streakRewardClaimedDate === today;

  return (
    <div className="min-h-screen bg-[#080607] text-[#F5EFEF]">
      {/* Top Bar Contract: 3 zones, 1 row */}
      <header className="border-b border-[#281519] bg-[#0B0809]/95">
        <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <a
            href="#arena"
            className="font-display shrink-0 whitespace-nowrap text-base font-bold tracking-wide text-white sm:text-lg"
          >
            NERIUM<span className="hidden sm:inline"> · Dragón del Grupo</span>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-[#C8B7BA] md:flex">
            <a href="#arena" className="shrink-0 whitespace-nowrap transition-colors hover:text-white">
              Arena
            </a>
            <a href="#misiones" className="shrink-0 whitespace-nowrap transition-colors hover:text-white">
              Misiones
            </a>
            <a href="#retos" className="shrink-0 whitespace-nowrap transition-colors hover:text-white">
              Retos
            </a>
            <a href="#clasificacion" className="shrink-0 whitespace-nowrap transition-colors hover:text-white">
              Clasificación
            </a>
            <a href="#ligas" className="shrink-0 whitespace-nowrap transition-colors hover:text-white">
              Ligas
            </a>
          </nav>

          {accountSessionReady&&state.accountCreated&&<Inbox key={state.username} player={state.username} day={today} tutorial={tutorialOpen} rival={today>=kitchenStart?duelRival:null}
           clear={()=>setDuelRival(null)} onStats={(stats,used)=>{
             setState(prev=>{
               const balance=Number(stats.balance||0)
               const diff=balance-Number(prev.duelBalance||0)
               const wins=Number(stats.wins||0)
               if(!diff&&prev.duelsPlayed===Number(stats.played||0)&&prev.dailyMissions.duelsPlayedToday===used&&prev.dailyMissions.duelsWonToday===wins)return prev
               return {...prev,duelBalance:balance,points:Math.max(0,prev.points+diff),weeklyPoints:Math.max(0,prev.weeklyPoints+diff),duelsPlayed:Number(stats.played||0),duelsWon:Number(stats.won||0),dailyMissions:{...prev.dailyMissions,duelsPlayedToday:used,duelsWonToday:wins}}
             })
           }}/>}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl border border-[#472028] bg-[#1C1013] py-1.5 pl-1.5 pr-3 text-xs font-semibold text-white transition-colors hover:border-[#E62E3D]"
          >
            <AvatarBadge
              iconId={state.avatarIcon}
              frameId={state.selectedFrame}
              photoDataUrl={state.avatarPhotoDataUrl}
              alt={state.playerName}
              size="xs"
            />
            <span className="max-w-[92px] sm:max-w-[130px] truncate">{state.playerName}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1380px] space-y-6 px-4 py-6 sm:px-6">
        {/* Hero Split */}
        <div id="arena" className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <DragonStage
              totalGroupXp={totalGroupXp}
              playerXp={state.weeklyPoints}
              auraUnlockXp={state.points}
              combo={state.combo}
              fury={state.fury}
              selectedAura={state.selectedAura}
              hitTrigger={hitTrigger}
              popups={popups}
              onDragonTap={handleDragonTap}
              onSelectAura={(aura: DragonAuraId) => {
                soundEngine.playTone(680, 0.12, 'triangle');
                setState((prev) => ({ ...prev, selectedAura: aura }));
              }}
            />
          </div>

          <div className="lg:col-span-5">
            <LeaderboardPanel
              rivals={state.rivals}
              playerName={state.playerName}
              playerUsername={state.username}
              playerAvatarIcon={state.avatarIcon}
              playerAvatarFrame={state.selectedFrame}
              playerPhotoDataUrl={state.avatarPhotoDataUrl}
              playerPoints={state.points}
              playerWeekly={state.weeklyPoints}
              playerStreak={state.streak}
              playerDuelsWon={state.duelsWon}
              playerBestCombo={state.bestCombo}
              duelHistory={duelHistory}
              duelHistoryLoading={duelHistoryLoading}
              onRefreshDuelHistory={refreshDuelHistory}
              onChallengeRival={(rival) => {
                if ((state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit) {
                  showToast("Has agotado tus duelos de hoy. Puedes ganar otro en el tragamonedas.");
                  return;
                }
                setDuelRival(rival);
              }}
            />
            <p className="mt-2 text-center text-xs text-[#B89FA4]">Duelos de hoy: {Math.min(duelLimit, state.dailyMissions.duelsPlayedToday ?? 0)}/{duelLimit} · {(state.dailyMissions.duelsPlayedToday ?? 0) >= duelLimit ? "Límite diario alcanzado" : `${duelLimit - (state.dailyMissions.duelsPlayedToday ?? 0)} disponibles`}</p>
          </div>
        </div>

        {/* 4-Column KPI Strip */}
        <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#341A20] bg-[#110C0E] p-4">
            <div className="text-xs text-[#B89FA4]">Tus puntos</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-white sm:text-3xl">
              {state.points} XP
            </div>
          </div>
          <div className="rounded-2xl border border-[#341A20] bg-[#110C0E] p-4">
            <div className="text-xs text-[#B89FA4]">Racha diaria</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-[#F59E0B] sm:text-3xl">
              {state.streak} días
            </div>
          </div>
          <div className="rounded-2xl border border-[#341A20] bg-[#110C0E] p-4">
            <div className="text-xs text-[#B89FA4]">Duelos ganados</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-[#34D399] sm:text-3xl">
              {state.duelsWon}
            </div>
          </div>
          <div className="rounded-2xl border border-[#341A20] bg-[#110C0E] p-4">
            <div className="text-xs text-[#B89FA4]">Total del grupo</div>
            <div className="font-mono-num mt-1 text-2xl font-bold text-[#FF6B78] sm:text-3xl">
              {groupTotalPoints === null ? '—' : groupTotalPoints.toLocaleString('es-ES') + ' XP'}
            </div>
          </div>
        </section>

        {/* Daily Retention: 7-Day Streak Calendar + Daily Missions */}
        <div id="misiones">
          <DailyEngagementSection
            streakCycleDay={state.streakCycleDay}
            streakClaimedToday={streakClaimedToday}
            missions={state.dailyMissions}
            onClaimStreakDay={handleClaimStreakDay}
            onClaimMission={handleClaimMission}
          />
        </div>

        {/* Actions + Minigames Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-6 lg:col-span-5">
            <div id="acciones" className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Acciones del día</h2>
                  <p className="text-xs text-[#B89FA4]">Reinicio diario a las 00:00 UTC</p>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#F59E0B]">
                  Comidas: {state.feeds}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                {dailyActionConfig.map(({ id, label, xp, icon: Icon }) => {
                  const done = state.dailyActions[id] === today;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={done}
                      onClick={() => handleDailyAction(id, xp)}
                      className={`flex min-h-[58px] items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                        done
                          ? 'cursor-default border-[#29171B] bg-[#0D080A] text-[#7D686C]'
                          : 'border-[#4D212A] bg-[#1A0E12] text-white hover:border-[#E62E3D] hover:bg-[#2A131A]'
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${done ? 'text-[#5C4A4E]' : 'text-[#E62E3D]'}`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{label}</div>
                        <div className="font-mono-num text-[11px] text-[#B89FA4]">
                          {done ? 'Completado' : `+${Math.round(xp * league.multiplier)} XP`}
                        </div>
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setWheelOpen(true)}
                  className="flex min-h-[58px] items-center gap-3 rounded-xl border border-[#6E491B] bg-[#1E140B] px-3.5 py-2.5 text-left text-white transition-colors hover:border-[#F59E0B] hover:bg-[#2B1D0F]"
                >
                  <Sparkles className="h-5 w-5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">Tragamonedas</div>
                    <div className="text-[11px] text-[#FDE68A]">
                      {state.wheelNextMultiplier > 1
                        ? 'Giro ×2 activo'
                        : state.wheelExtraSpins > 0
                          ? `${state.wheelExtraSpins} tirada(s) extra`
                          : canSpinWheel
                            ? '1 tirada gratis'
                            : 'Ver premios'}
                    </div>
                  </div>
                </button>
              </div>

              <button
                type="button"
                onClick={handleShareAchievements}
                disabled={sharingAchievements}
                aria-busy={sharingAchievements}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#6C2432] bg-[#281016] px-4 py-3 text-sm font-bold text-white transition-colors hover:border-[#E62E3D] hover:bg-[#3A141D] disabled:cursor-wait disabled:opacity-60"
              >
                <Share2 className={`h-4 w-4 text-[#FF7A86] ${sharingAchievements ? "animate-pulse" : ""}`} aria-hidden="true" />
                {sharingAchievements ? "Publicando en Dinámicas…" : "Compartir mis logros"}
              </button>
            </div>

            <div className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white">Música y sonidos</h2>
                <span className="text-xs text-[#B89FA4]">Audio interactivo</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.musicOn;
                    if (next) soundEngine.startMusic();
                    else soundEngine.stopMusic();
                    setState((prev) => ({ ...prev, musicOn: next }));
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    state.musicOn
                      ? 'border-[#E62E3D] bg-[#2E1218] text-white'
                      : 'border-[#371C22] bg-[#160E10] text-[#C8B7BA] hover:text-white'
                  }`}
                >
                  <Music className="h-4 w-4" aria-hidden="true" />
                  {state.musicOn ? 'Pausar música' : 'Activar música'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !state.soundOn;
                    soundEngine.soundEnabled = next;
                    if (next) soundEngine.playTone(740, 0.12);
                    setState((prev) => ({ ...prev, soundOn: next }));
                  }}
                  className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    state.soundOn
                      ? 'border-[#E62E3D] bg-[#2E1218] text-white'
                      : 'border-[#371C22] bg-[#160E10] text-[#C8B7BA] hover:text-white'
                  }`}
                >
                  {state.soundOn ? (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  )}
                  {state.soundOn ? 'Sonidos ON' : 'Sonidos OFF'}
                </button>
              </div>
            </div>
          </section>

          <section
            id="retos"
            className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6 lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Cuatro retos · Campaña diaria
                </h2>
                <p className="text-xs text-[#B89FA4]">
                  Destacado de hoy: <strong className="text-[#FDE68A]">{MINIGAME_META[todayEvent.focusGame].title}</strong> ({todayEvent.bonusLabel})
                </p>
              </div>


            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(MINIGAME_META) as MinigameId[]).map((gameId) => {
                const meta = MINIGAME_META[gameId];
                if (gameId === 'food' && today < kitchenStart) return (
                  <article key={gameId} aria-disabled="true" className="flex flex-col justify-between gap-4 rounded-xl border border-[#533427] bg-gradient-to-br from-[#291715] to-[#140d10] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-white">{meta.title}</h3>
                      <img src={import.meta.env.BASE_URL+'iconos/cocina.svg'} alt="" width="34" height="34" />
                    </div>
                    <span className="self-start rounded-md border border-[#795331] bg-[#322016] px-2 py-1.5 text-xs font-bold tracking-wider text-[#ffcf89]">Disponible el 24 de diciembre · 01:00 peninsular</span>
                  </article>
                );
                const prog = state.minigames[gameId];
                const dailyDone = prog.dailyLevel > 7;
                const isLocked = dailyDone;
                const isSelected = activeGame === gameId && !isLocked;
                const isDailyFocus = todayEvent.focusGame === gameId;

                return (
                  <article
                    key={gameId}
                    className={isLocked ? 'flex flex-col justify-between rounded-xl border border-[#241418] bg-[#0F0A0C] p-4 opacity-60' : isSelected ? 'flex flex-col justify-between rounded-xl border border-[#E62E3D] bg-[#211015] p-4 transition-colors' : 'flex flex-col justify-between rounded-xl border border-[#341A20] bg-[#160E11] p-4 transition-colors'}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">{meta.title}</h3>
                          {isDailyFocus && (
                            <span className="text-[11px] font-semibold text-[#F59E0B]">
                              Bonus de evento hoy ×{todayEvent.xpMultiplier.toFixed(2)}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setRulesGame(gameId)}
                          aria-label={`Instrucciones de ${meta.title}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#3F2026] bg-[#1D1114] text-[#D9C4C8] hover:border-[#E62E3D]"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-[#C8B7BA]">{meta.subtitle}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs text-[#B89FA4]">
                        {true
                          ? dailyDone
                            ? '7 / 7 Completado'
                            : `Nivel ${prog.dailyLevel} / 7`
                          : `Récord: ${prog.arcadeBestScore} XP`}
                      </span>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => setActiveGame(gameId)}
                        className={isLocked ? 'rounded-lg bg-[#2D2225] px-3.5 py-1.5 text-xs font-bold text-[#9A8C90] cursor-not-allowed' : 'rounded-lg bg-[#E62E3D] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#F43F5E]'}
                      >
                        {isLocked ? <><img className='inline h-4 w-4' alt='' src={import.meta.env.BASE_URL+'iconos/1f512.svg'}/> Completado</> : isSelected ? 'En juego' : 'Jugar'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {activeGame === 'food' && today >= kitchenStart && state.minigames.food.dailyWindowUtcDay === today && state.minigames.food.dailyLevel <= 7 && (
              <Kitchen key={state.username + today} day={today} player={state.username} level={state.minigames.food.dailyLevel}
                onClose={() => setActiveGame(null)}
                onWin={(bonus,elapsed) => handleMinigameWin('food','daily',bonus,elapsed)}
                onFail={reason => handleMinigameFail('food',reason)} />
            )}
            {activeGame && activeGame !== 'food' && (
              <MinigameArena key={state.username + activeGame} playerKey={state.username}
                activeGame={activeGame}
                mode="daily"
                progress={state.minigames[activeGame]}
                combo={state.combo}
                onClose={() => setActiveGame(null)}
                onWin={handleMinigameWin}
                onFail={handleMinigameFail}
                onOpenRules={(g) => setRulesGame(g)}
              />
            )}
          </section>
        </div>

        {/* Leagues & Competitive Achievements */}
        <section id="ligas" className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-white">
                Escala de Ligas Competitivas
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#B89FA4]">
              Cada lunes a las 00:00 UTC se reinicia todo el progreso del Dragón, incluidos puntos, rachas, logros, marcos y duelos. Conservas tu cuenta y tu perfil. Los demás días solo se reinician los retos y acciones diarios.
            </p>

            <div className="mt-4 space-y-2.5">
              {LEAGUES.map((item) => {
                const isCurrent = league.id === item.id;
                const reached = state.weeklyPoints >= item.minXp;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                      isCurrent
                        ? 'border-[#E62E3D] bg-[#241015]'
                        : reached
                          ? 'border-[#341A20] bg-[#170F12]'
                          : 'border-[#251418] bg-[#0F0A0C] opacity-65'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: item.accentHex }}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {item.name} {isCurrent ? '· Actual' : ''}
                        </div>
                        <div className="font-mono-num text-[11px] text-[#B89FA4]">
                          Desde {item.minXp} XP
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#FDE68A]">
                      ×{item.multiplier.toFixed(2)} XP
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6 lg:col-span-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#E62E3D]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-white">
                  Logros y Misiones Permanentes
                </h2>
              </div>
              <span className="font-mono-num text-xs text-[#B89FA4]">
                {state.unlockedAchievements.length} / {ACHIEVEMENTS.length}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#B89FA4]">
              Completa hitos competitivos para recibir recompensas inmediatas de XP.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = state.unlockedAchievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl border p-3.5 ${
                      unlocked
                        ? 'border-[#6D471B] bg-[#1D150D]'
                        : 'border-[#2D181D] bg-[#150E10]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-bold text-white">{ach.title}</span>
                      <span
                        className={`font-mono-num text-xs font-bold ${
                          unlocked ? 'text-[#34D399]' : 'text-[#F59E0B]'
                        }`}
                      >
                        {unlocked ? 'Obtenido' : `+${ach.rewardXp} XP`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#C8B7BA]">{ach.description}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Account Creation + Onboarding Tutorial */}
      <AccountSetupModal
        open={!state.accountCreated}
        onAuthenticated={async (account: DragonAccountUser, isNewAccount: boolean) => {
          const board = await fetchNeriumLeaderboard();
          const remote = await syncNeriumProfile();
          const mergedState: GameState = {
            ...state,
            ...(remote.ok && remote.state ? remote.state : {}),
            duelBalance:Number(remote.state?.duelBalance||0),
            accountCreated: true,
            neriumConnected: true,
            neriumUsername: account.username,
            playerName: account.displayName,
            username: account.username,
            passwordHash: null,
            avatarIcon: account.avatarId,
            avatarPhotoDataUrl: account.avatarDataUrl,
            avatarPhotoSizeKb: null,
            unlockedRankFrames: account.unlockedRankFrames,
            selectedFrame: account.equippedRankFrame
              ? (`rank_${account.equippedRankFrame}` as GameState['selectedFrame'])
              : ((remote.state?.selectedFrame as GameState['selectedFrame']) || state.selectedFrame),
            rivals: board || [],
          };
          setState(mergedState);
          setAccountSessionReady(true);
          if (!remote.ok || !remote.state) await saveNeriumGameState(mergedState);
          if (isNewAccount || !mergedState.tutorialCompleted) setTutorialOpen(true);
          showToast(`¡Bienvenido, ${account.displayName}!`);
        }}
      />

      <TutorialOverlay
        open={tutorialOpen}
        onFinish={() => {
          setTutorialOpen(false);
          setState((prev) => ({ ...prev, tutorialCompleted: true }));
          showToast('Tutorial completado. ¡A competir!');
        }}
      />

      {/* Modals */}
      <SlotsModal
        open={wheelOpen}
        canSpin={canSpinWheel}
        free={state.lastWheelDate !== today}
        extraSpins={state.wheelExtraSpins}
        nextMultiplier={state.wheelNextMultiplier}
        onClose={() => setWheelOpen(false)}
        onSpin={spinSlots}
      />

      <DuelModal playerKey={state.username}
        rival={today<kitchenStart?duelRival:null}
        playerName={state.playerName}
        onClose={() => setDuelRival(null)}
        onDuelFinished={handleDuelFinished}
      />

      <ProfileModal
        open={profileOpen}
        gameState={state}
        onClose={() => setProfileOpen(false)}
        onUpdateProfile={(patch) => setState((prev) => ({ ...prev, ...patch }))}
        onNeriumSynced={(pts, strk, feeds, name, user) =>
          setState((prev) => ({
            ...prev,
            accountCreated: true,
            neriumConnected: true,
            points: Math.max(prev.points, pts),
            streak: Math.max(prev.streak, strk),
            feeds: Math.max(prev.feeds, feeds),
            playerName: name,
            username: user,
          }))
        }
        onStartTutorial={() => setTutorialOpen(true)}
        onResetGame={() => {
          clearDragonSession();
          setAccountSessionReady(false);
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem('nerium.dragon.competitive.v3');
          localStorage.removeItem('nerium.dragon.competitive.v2');
          setState(createInitialState());
          showToast('Sesión cerrada. Crea una cuenta nueva.');
        }}
      />

      {rulesGame && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#5B212C] bg-[#130B0E] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#2C171B] pb-3">
              <div>
                <span className="text-xs font-semibold text-[#F59E0B]">Guía del reto</span>
                <h2 id="rules-modal-title" className="font-display text-xl font-bold text-white">
                  {MINIGAME_META[rulesGame].title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRulesGame(null)}
                aria-label="Cerrar instrucciones"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1E1115] text-[#D9C4C8] hover:border-[#E62E3D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-[#DFCED1]">{MINIGAME_META[rulesGame].rulesIntro}</p>
            <ol className="mt-3 space-y-2 text-sm text-[#EFE3E5]">
              {MINIGAME_META[rulesGame].rulesSteps.map((step, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono-num font-bold text-[#E62E3D]">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-[#E62E3D] bg-[#1E0E12] px-4 py-2.5 text-xs font-semibold text-white shadow-2xl"
        >
          <Flame className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}

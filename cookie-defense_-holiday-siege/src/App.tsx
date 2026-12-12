import { useCallback, useEffect, useState } from 'react';
import { getBadgeTitle, getUtcEventStatus, LEGENDARY_COOKIES, LIVE_EVENTS } from './data/gameData';
import {
  AvatarId,
  ElfSkinId,
  EnemyCosmeticId,
  GameMode,
  MatchSummary,
  PlayerProfile,
  SkillBranchId,
} from './types/game';
import {
  clearMemorySession,
  getAuthToken,
  saveProfileToDb,
  submitScoreToDb,
  restoreUserSession,
  loadMatchHistoryFromDb,
} from './utils/apiClient';
import type { MatchHistoryEntry } from './utils/apiClient';
import {
  buyElfSkin,
  buyOrToggleEnemyCosmetic,
  claimAdventDay,
  claimDailyStreak,
  claimMysteryCookie,
  claimWorldChest,
  evaluateBadges,
  loadProfile,
  openSurpriseGift,
  recordMatchCompletion,
  saveProfile,
  upgradeSkillBranch,
} from './utils/storage';
import { audioEngine } from './utils/audio';
import { AuthPanel } from './components/AuthPanel';
import { ChristmasAvatarSvg } from './components/IconsAndArt';
import {
  GameManualModal,
  SectionTutorialBanner,
  TutorialSectionId,
} from './components/ManualAndTutorials';
import { TowerDefenseCanvas } from './components/TowerDefenseCanvas';
import {
  CampaignAndModesView,
  CookiesAndSynergiesView,
  ProfileView,
  RankingView,
  SkillTreeAndSkinsView,
  SocialAndRewardsView,
} from './components/ProgressionViews';

type HubTab = 'campaign' | 'cookies' | 'skills' | 'social' | 'ranking' | 'profile';

const MODE_LABELS: Record<GameMode, string> = {
  campaign: 'Campaña',
  flash: 'Supervivencia Flash',
  infinite: 'Modo Infinito',
  chaos: 'Modo Caos Total',
  daily_grinch: 'Desafío Diario Grinch',
  event_mice: 'Invasión de Ratones',
  event_blizzard: 'Tormenta de Nieve',
  event_grinch: 'El Grinch Ataca',
  event_epic: 'Navidad Épica',
};

const TUTORIAL_STORAGE_KEY = 'guardianes_tutorials_seen_v1';

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [signedInUser, setSignedInUser] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadedFor, setHistoryLoadedFor] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<HubTab>('campaign');
  const [activeMatch, setActiveMatch] = useState<{ mode: GameMode; levelNumber: number } | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [seenTutorials, setSeenTutorials] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(TUTORIAL_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  const handleDismissTutorial = useCallback((section: TutorialSectionId) => {
    setSeenTutorials((prev) => {
      const next = { ...prev, [section]: true };
      try {
        localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleReopenTutorial = useCallback((section: TutorialSectionId) => {
    setSeenTutorials((prev) => {
      const next = { ...prev, [section]: false };
      try {
        localStorage.setItem(TUTORIAL_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    restoreUserSession()
      .then((res) => {
        if (cancelled || !res) return;
        setProfile(res.profile);
        setSignedInUser(res.username);
        setSyncError(null);
      })
      .catch(() => {
        if (!cancelled) setSyncError('No se pudo comprobar la sesión. Puedes iniciar sesión de nuevo.');
      })
      .finally(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (activeTab !== 'profile' || !signedInUser || historyLoadedFor === signedInUser) return;
    let cancelled = false;
    setHistoryLoading(true);
    loadMatchHistoryFromDb()
      .then((matches) => {
        if (!cancelled) {
          setMatchHistory(matches);
          setHistoryLoadedFor(signedInUser);
        }
      })
      .finally(() => {
        if (!cancelled) setHistoryLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeTab, signedInUser, historyLoadedFor]);

  const persistProfile = useCallback(
    (next: PlayerProfile) => {
      saveProfile(next);
      if (getAuthToken()) {
        saveProfileToDb(next)
          .then((saved) => {
            if (!saved) {
              setSyncError('No se pudo sincronizar el último cambio.');
            } else {
              setSyncError(null);
            }
          })
          .catch(() => {
            setSyncError('Error de red al guardar en la base de datos.');
          });
      }
    },
    []
  );

  const handleAuthenticated = (cloudProfile: PlayerProfile, username: string, created = false) => {
    // When a returning anonymous player creates their first account, migrate the
    // existing local save once instead of replacing it with a blank cloud profile.
    const nextProfile = created ? profile : cloudProfile;
    setProfile(nextProfile);
    setSignedInUser(username);
    setSyncError(null);
    if (created) {
      saveProfileToDb(nextProfile).then((saved) => {
        if (!saved) setSyncError('No se pudo migrar tu progreso local a la nube.');
      });
    }
    audioEngine.playDing();
  };

  const handleSignOut = () => {
    clearMemorySession();
    setSignedInUser(null);
    setSyncError(null);
    setMatchHistory([]);
    setHistoryLoadedFor(null);
    setProfile(loadProfile());
  };

  const handleStartMatch = (mode: GameMode, levelNumber = 1) => {
    const liveEv = LIVE_EVENTS.find((ev) => ev.id === mode);
    if (liveEv && !getUtcEventStatus(liveEv.unlockDayUtc).unlocked) {
      return;
    }
    setActiveMatch({ mode, levelNumber });
  };

  const handleSaveProfileIdentity = async (name: string, avatarId: AvatarId) => {
    const next: PlayerProfile = {
      ...profile,
      playerName: name,
      avatarId,
      globalLeaderboard: profile.globalLeaderboard.map((row) =>
        row.isPlayer ? { ...row, playerName: name, avatarId } : row
      ),
      weeklyLeaderboard: profile.weeklyLeaderboard.map((row) =>
        row.isPlayer ? { ...row, playerName: name, avatarId } : row
      ),
    };
    setProfile(next);
    saveProfile(next);
    if (getAuthToken()) {
      const ok = await saveProfileToDb(next);
      if (!ok) {
        setSyncError('No se pudo sincronizar tu perfil con el servidor.');
        throw new Error('Sync failed');
      }
      setSyncError(null);
    }
    audioEngine.playDing();
  };

  const handleMatchComplete = (
    summary: MatchSummary,
    dailyDeltas: { trapMice: number; noCookieSec: number; forestScore: number }
  ) => {
    setHistoryLoadedFor(null);
    setProfile((prev) => {
      const consumedDouble = prev.doubleDamageCharges > 0 ? prev.doubleDamageCharges - 1 : 0;
      const baseUpdated = { ...prev, doubleDamageCharges: consumedDouble };
      const next = recordMatchCompletion(baseUpdated, summary, dailyDeltas);
      persistProfile(next);
      if (getAuthToken() && summary.score > 0) {
        const label =
          summary.mode === 'campaign'
            ? `Campaña Nv.${summary.levelNumber ?? 1}`
            : MODE_LABELS[summary.mode];
        submitScoreToDb(label, summary.score, summary.waveReached)
          .then((boards) => {
            if (boards) {
              setProfile((curr) => ({
                ...curr,
                globalLeaderboard: boards.global,
                weeklyLeaderboard: boards.weekly,
              }));
            }
          })
          .catch(() => {});
      }
      return next;
    });
  };

  const handleCounterattackReward = (coins: number, unlockedSkin?: ElfSkinId) => {
    setProfile((prev) => {
      const next = evaluateBadges({
        ...prev,
        chocolateCoins: prev.chocolateCoins + coins,
        xp: prev.xp + 75,
        counterattackWins: prev.counterattackWins + 1,
        unlockedElfSkins:
          unlockedSkin && !prev.unlockedElfSkins.includes(unlockedSkin)
            ? [...prev.unlockedElfSkins, unlockedSkin]
            : prev.unlockedElfSkins,
      });
      persistProfile(next);
      return next;
    });
  };

  const handleSelectLegendary = (cookieId: string) => {
    setProfile((prev) => {
      const next = { ...prev, equippedLegendaryId: cookieId };
      persistProfile(next);
      return next;
    });
  };

  const handleUnlockLegendary = (cookieId: string) => {
    const cookie = LEGENDARY_COOKIES.find((c) => c.id === cookieId);
    if (!cookie) return;
    const cost = cookie.rarity === 'Legendaria' ? 280 : cookie.rarity === 'Épica' ? 190 : 120;
    setProfile((prev) => {
      if (prev.chocolateCoins < cost || prev.unlockedCookies.includes(cookieId)) return prev;
      const next = evaluateBadges({
        ...prev,
        chocolateCoins: prev.chocolateCoins - cost,
        unlockedCookies: [...prev.unlockedCookies, cookieId],
        equippedLegendaryId: cookieId,
      });
      persistProfile(next);
      audioEngine.playDing();
      return next;
    });
  };

  const handleUpgradeSkill = (branch: SkillBranchId) => {
    setProfile((prev) => {
      const next = upgradeSkillBranch(prev, branch);
      if (next !== prev) {
        audioEngine.playDing();
        persistProfile(next);
      }
      return next;
    });
  };

  const handleElfSkin = (skinId: ElfSkinId) => {
    setProfile((prev) => {
      const next = buyElfSkin(prev, skinId);
      if (next !== prev) {
        audioEngine.playDing();
        persistProfile(next);
      }
      return next;
    });
  };

  const handleEnemyCosmetic = (cosmeticId: EnemyCosmeticId) => {
    setProfile((prev) => {
      const next = buyOrToggleEnemyCosmetic(prev, cosmeticId);
      if (next !== prev) {
        audioEngine.playDing();
        persistProfile(next);
      }
      return next;
    });
  };

  const handleOpenGift = () => {
    const res = openSurpriseGift(profile);
    if (!res) return null;
    const next = evaluateBadges(res.profile);
    audioEngine.playGiftOpen();
    setProfile(next);
    persistProfile(next);
    return res.reward;
  };

  const handleClaimAdvent = (day: number) => {
    const res = claimAdventDay(profile, day);
    if (!res) return null;
    const next = evaluateBadges(res.profile);
    audioEngine.playGiftOpen();
    setProfile(next);
    persistProfile(next);
    return res.message;
  };

  const handleClaimMystery = () => {
    const res = claimMysteryCookie(profile);
    if (!res) return null;
    const next = evaluateBadges(res.profile);
    audioEngine.playVictory();
    setProfile(next);
    persistProfile(next);
    return res.cookieName;
  };

  const handleClaimWorldChest = (worldId: number, chestSuffix: string) => {
    const res = claimWorldChest(profile, worldId, chestSuffix);
    if (!res) return null;
    const next = evaluateBadges(res.profile);
    audioEngine.playGiftOpen();
    setProfile(next);
    persistProfile(next);
    return res.message;
  };

  const handleClaimDailyStreak = () => {
    const res = claimDailyStreak(profile);
    if (!res) return null;
    audioEngine.playGiftOpen();
    setProfile(res.profile);
    persistProfile(res.profile);
    return res.message;
  };

  const handleEquipBadge = (badgeId: string) => {
    setProfile((prev) => {
      if (!prev.unlockedBadges.includes(badgeId)) return prev;
      const title = getBadgeTitle(badgeId);
      const next: PlayerProfile = {
        ...prev,
        equippedBadgeId: badgeId,
        globalLeaderboard: prev.globalLeaderboard.map((row) =>
          row.isPlayer ? { ...row, badgeTitle: title } : row
        ),
        weeklyLeaderboard: prev.weeklyLeaderboard.map((row) =>
          row.isPlayer ? { ...row, badgeTitle: title } : row
        ),
      };
      persistProfile(next);
      audioEngine.playDing();
      return next;
    });
  };

  if (!sessionReady) {
    return <div className="grid min-h-screen place-items-center bg-[#09131c] text-slate-300"><div className="text-center"><div className="mb-3 text-4xl">🍪</div><p className="text-sm font-semibold">Comprobando tu cuenta…</p></div></div>;
  }

  if (!signedInUser) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_top,#193b36_0%,#09131c_58%)] px-4 py-10 text-slate-100">
        <div className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative w-full max-w-md">
          <div className="mb-6 text-center"><div className="mx-auto mb-4 grid h-20 w-20 place-items-center rounded-3xl border border-amber-400/30 bg-[#10202d] text-4xl shadow-2xl shadow-black/30">🍪</div><p className="text-[10px] font-extrabold tracking-[.28em] text-emerald-300">NERIUM · JUEGOS</p><h1 className="mt-2 font-display text-3xl font-bold text-white">Guardianes del Polo</h1><p className="mt-2 text-sm text-slate-400">Inicia sesión para acceder a tu partida y guardar tu progreso.</p></div>
          <AuthPanel signedInUser={signedInUser} syncError={syncError} onAuthenticated={handleAuthenticated} onSignOut={handleSignOut} />
          <p className="mt-4 text-center text-[11px] text-slate-500">Tu progreso y tus recompensas se guardan en tu cuenta.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09131c] text-slate-100">
      {!activeMatch && (
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09131c]/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
            <button onClick={() => setActiveTab('campaign')} className="flex min-w-0 items-center gap-2.5 text-left sm:gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-amber-400/30 bg-amber-500/10 text-xl">🍪</span>
              <span className="min-w-0"><span className="block truncate font-display text-base font-bold text-white sm:text-lg">Guardianes del Polo</span><span className="block text-[9px] tracking-[.16em] text-slate-400 sm:text-[10px]">NERIUM · DEFENSA</span></span>
            </button>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span className="hidden text-xs text-slate-300 xl:inline">{profile.playerName}</span>
              <button onClick={handleSignOut} aria-label="Cerrar sesión" className="rounded-lg border border-white/10 px-2.5 py-2 text-xs font-semibold text-slate-400 hover:border-rose-400/40 hover:text-rose-300 sm:px-3">↪<span className="hidden sm:inline"> Salir</span></button>
              <button onClick={() => handleStartMatch('campaign', profile.highestCampaignLevel)} className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 sm:px-4">Jugar</button>
            </div>
          </div>
          <nav aria-label="Secciones del juego" className="grid grid-cols-6 gap-1 border-t border-white/10 bg-[#0b1823]/95 px-1.5 py-2 lg:hidden">
            {([
              ['campaign', '🗺️', 'Juego'],
              ['cookies', '🍪', 'Galletas'],
              ['skills', '✨', 'Mejoras'],
              ['social', '🎁', 'Premios'],
              ['ranking', '🏆', 'Ranking'],
              ['profile', '👤', 'Perfil'],
            ] as const).map(([id, icon, label]) => (
              <button key={id} onClick={() => setActiveTab(id)} aria-current={activeTab === id ? 'page' : undefined} className={`flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 text-[10px] font-bold transition-colors ${activeTab === id ? 'bg-amber-500/10 text-amber-300' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'}`}>
                <span className="grid h-7 w-7 place-items-center text-base">{icon}</span>
                <span className="truncate">{label}</span>
              </button>
            ))}
          </nav>
        </header>
      )}

      {activeMatch ? (
        <TowerDefenseCanvas
          key={`${activeMatch.mode}_${activeMatch.levelNumber}`}
          mode={activeMatch.mode}
          levelNumber={activeMatch.levelNumber}
          profile={profile}
          seenTutorials={seenTutorials}
          onDismissTutorial={handleDismissTutorial}
          onReopenTutorial={handleReopenTutorial}
          onOpenManual={() => setManualOpen(true)}
          onNextLevel={() =>
            setActiveMatch({
              mode: 'campaign',
              levelNumber: Math.min(50, activeMatch.levelNumber + 1),
            })
          }
          onMatchComplete={handleMatchComplete}
          onCounterattackReward={handleCounterattackReward}
          onExit={() => setActiveMatch(null)}
        />
      ) : (
        <div className="mx-auto grid max-w-7xl gap-5 px-3 py-5 pb-5 sm:px-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-7 lg:pb-8">
          <aside className="hidden lg:block">
            <div className="sticky top-24 rounded-2xl border border-white/10 bg-[#10202d] p-3">
              <p className="px-3 pb-3 pt-2 text-[10px] font-bold tracking-[.2em] text-slate-500">CENTRO DE JUEGO</p>
              <nav className="space-y-1">
                {([
                  ['campaign', '🗺️', 'Campaña'],
                  ['cookies', '🍪', 'Galletas'],
                  ['skills', '✨', 'Habilidades'],
                  ['social', '🎁', 'Recompensas'],
                  ['ranking', '🏆', 'Clasificación'],
                  ['profile', '👤', 'Perfil'],
                ] as const).map(([id, icon, label]) => (
                  <button key={id} onClick={() => setActiveTab(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition-colors ${activeTab === id ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-950/20' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
                    <span className="text-lg">{icon}</span><span>{label}</span>
                    {activeTab === id && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-slate-950" />}
                  </button>
                ))}
              </nav>
              <div className="mt-4 border-t border-white/10 pt-3">
                <button onClick={handleSignOut} className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-400 hover:bg-rose-500/10 hover:text-rose-300">↪ Cerrar sesión</button>
              </div>
            </div>
          </aside>
          <main className="min-w-0">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-amber-400/20 bg-[#10202d] px-3 py-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Monedas</p><p className="mt-1 text-lg font-extrabold text-amber-300 font-mono-num">{profile.chocolateCoins.toLocaleString()}</p></div>
            <div className="rounded-xl border border-sky-400/20 bg-[#10202d] px-3 py-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Experiencia</p><p className="mt-1 text-lg font-extrabold text-sky-300 font-mono-num">{profile.xp.toLocaleString()} XP</p></div>
            <div className="rounded-xl border border-emerald-400/20 bg-[#10202d] px-3 py-3"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Campaña</p><p className="mt-1 text-lg font-extrabold text-emerald-300 font-mono-num">Nv. {profile.highestCampaignLevel}/50</p></div>
            <button onClick={() => setManualOpen(true)} className="rounded-xl border border-white/10 bg-[#10202d] px-3 py-3 text-left hover:border-amber-400/40"><p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Ayuda</p><p className="mt-1 text-sm font-bold text-white">📖 Manual de juego</p></button>
          </div>
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-white/10 bg-[#10202d]/70 px-4 py-3">
            <ChristmasAvatarSvg avatarId={profile.avatarId} size={34} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{profile.playerName}</p><p className="text-[11px] text-slate-400">Regalos: {profile.unopenedGifts} · Galletas: {profile.unlockedCookies.length}/20</p></div>
            <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">Guardado en la nube</span>
          </div>
          <SectionTutorialBanner
            section={activeTab}
            seenMap={seenTutorials}
            onDismiss={handleDismissTutorial}
            onReopen={handleReopenTutorial}
          />

          {activeTab === 'campaign' && (
            <CampaignAndModesView
              profile={profile}
              onStartMatch={handleStartMatch}
              onClaimWorldChest={handleClaimWorldChest}
            />
          )}
          {activeTab === 'cookies' && (
            <CookiesAndSynergiesView
              profile={profile}
              onSelectLegendary={handleSelectLegendary}
              onUnlockLegendary={handleUnlockLegendary}
            />
          )}
          {activeTab === 'skills' && (
            <SkillTreeAndSkinsView
              profile={profile}
              onUpgradeSkill={handleUpgradeSkill}
              onActionElfSkin={handleElfSkin}
              onToggleEnemyCosmetic={handleEnemyCosmetic}
            />
          )}
          {activeTab === 'social' && (
            <SocialAndRewardsView
              profile={profile}
              onOpenGift={handleOpenGift}
              onClaimAdvent={handleClaimAdvent}
              onClaimMystery={handleClaimMystery}
              onClaimDailyStreak={handleClaimDailyStreak}
            />
          )}
          {activeTab === 'ranking' && (
            <RankingView profile={profile} onGoToProfile={() => setActiveTab('profile')} />
          )}
          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              signedInUser={signedInUser}
              onSaveIdentity={handleSaveProfileIdentity}
              onEquipBadge={handleEquipBadge}
              matchHistory={matchHistory}
              historyLoading={historyLoading}
            />
          )}
          </main>

        </div>
      )}

      <GameManualModal open={manualOpen} onClose={() => setManualOpen(false)} />
    </div>
  );
}

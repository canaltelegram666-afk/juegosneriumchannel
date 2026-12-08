import { useCallback, useState } from 'react';
import { BookOpen } from 'lucide-react';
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
  changePasswordApi,
  updateAccountSettingsApi,
  getAccountSettingsApi,
} from './utils/apiClient';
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
  const [accountEmail, setAccountEmail] = useState('');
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

  const handleAuthenticated = (cloudProfile: PlayerProfile, username: string) => {
    setProfile(cloudProfile);
    setSignedInUser(username);
    getAccountSettingsApi().then((settings) => setAccountEmail(settings.email || '')).catch(() => setAccountEmail(''));
    setSyncError(null);
    audioEngine.playDing();
  };

  const handleSignOut = () => {
    clearMemorySession();
    setSignedInUser(null);
    setAccountEmail('');
    setSyncError(null);
    setProfile(loadProfile());
  };

  const handleStartMatch = (mode: GameMode, levelNumber = 1) => {
    const liveEv = LIVE_EVENTS.find((ev) => ev.id === mode);
    if (liveEv && !getUtcEventStatus(liveEv.unlockDayUtc).unlocked) {
      return;
    }
    setActiveMatch({ mode, levelNumber });
  };

  const handleSaveProfileIdentity = async (name: string, avatarId: AvatarId, avatarDataUrl: string) => {
    const next: PlayerProfile = {
      ...profile,
      playerName: name,
      avatarId,
      avatarDataUrl,
      globalLeaderboard: profile.globalLeaderboard.map((row) =>
        row.isPlayer ? { ...row, playerName: name, avatarId, avatarDataUrl } : row
      ),
      weeklyLeaderboard: profile.weeklyLeaderboard.map((row) =>
        row.isPlayer ? { ...row, playerName: name, avatarId, avatarDataUrl } : row
      ),
    };
    setProfile(next);
    saveProfile(next);
    if (getAuthToken()) {
      try {
        await updateAccountSettingsApi(name, avatarId, avatarDataUrl);
        setSyncError(null);
      } catch (error) {
        setSyncError('No se pudo sincronizar tu perfil con el servidor.');
        throw error;
      }
    }
    audioEngine.playDing();
  };

  const handleMatchComplete = (
    summary: MatchSummary,
    dailyDeltas: { trapMice: number; noCookieSec: number; forestScore: number }
  ) => {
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

  const handleChangePassword = async (currentPassword: string, newPassword: string) => {
    await changePasswordApi(currentPassword, newPassword);
  };

  const handleEquipRankFrame = (frameId: string) => {
    setProfile((prev) => {
      const unlocked = prev.unlockedRankFrames || [];
      if (frameId && (!['gold', 'silver', 'bronze'].includes(frameId) || !unlocked.includes(frameId))) return prev;
      const next = { ...prev, equippedRankFrame: frameId };
      persistProfile(next);
      audioEngine.playDing();
      return next;
    });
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

  return (
    <div className="min-h-screen bg-[#09131c] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#09131c]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-3.5">
          <button
            onClick={() => {
              setActiveMatch(null);
              setActiveTab('campaign');
            }}
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Guardianes del Polo
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              onClick={() => {
                setActiveMatch(null);
                setActiveTab('campaign');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !activeMatch && activeTab === 'campaign' ? 'text-white underline underline-offset-8 decoration-amber-400' : ''
              }`}
            >
              Campaña
            </button>
            <button
              onClick={() => {
                setActiveMatch(null);
                setActiveTab('cookies');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !activeMatch && activeTab === 'cookies' ? 'text-white underline underline-offset-8 decoration-amber-400' : ''
              }`}
            >
              Galletas
            </button>
            <button
              onClick={() => {
                setActiveMatch(null);
                setActiveTab('skills');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !activeMatch && activeTab === 'skills' ? 'text-white underline underline-offset-8 decoration-amber-400' : ''
              }`}
            >
              Habilidades
            </button>
            <button
              onClick={() => {
                setActiveMatch(null);
                setActiveTab('social');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !activeMatch && activeTab === 'social' ? 'text-white underline underline-offset-8 decoration-amber-400' : ''
              }`}
            >
              Regalos
            </button>
            <button
              onClick={() => {
                setActiveMatch(null);
                setActiveTab('ranking');
              }}
              className={`transition-colors whitespace-nowrap shrink-0 hover:text-white ${
                !activeMatch && activeTab === 'ranking' ? 'text-white underline underline-offset-8 decoration-amber-400' : ''
              }`}
            >
              Ranking
            </button>
          </nav>

          <div className="shrink-0">
            <button
              onClick={() => handleStartMatch('campaign', profile.highestCampaignLevel)}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              Jugar Ahora
            </button>
          </div>
        </div>
      </header>

      {!activeMatch && (
        <div className="flex md:hidden items-center gap-2 overflow-x-auto border-b border-white/10 bg-[#0d1a26] px-4 py-2 text-xs">
          {(
            [
              ['campaign', 'Campaña'],
              ['cookies', 'Galletas'],
              ['skills', 'Habilidades'],
              ['social', 'Regalos'],
              ['ranking', 'Ranking'],
              ['profile', 'Perfil'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`rounded-md px-3 py-1.5 font-medium whitespace-nowrap shrink-0 ${
                activeTab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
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
        <main className="mx-auto max-w-6xl px-6 py-8">
          <AuthPanel
            signedInUser={signedInUser}
            syncError={syncError}
            onAuthenticated={handleAuthenticated}
            onSignOut={handleSignOut}
          />

          <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4 text-xs text-slate-300">
            <div className="flex flex-wrap items-center gap-3 font-mono-num">
              <span className="text-amber-400 font-semibold">
                {profile.chocolateCoins.toLocaleString()} Monedas de Chocolate
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-sky-400 font-semibold">{profile.xp.toLocaleString()} XP</span>
              <span className="text-slate-600">·</span>
              <span className="text-emerald-400 font-semibold">
                Nivel Campaña {profile.highestCampaignLevel}/50
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono-num text-slate-400">
                Regalos: {profile.unopenedGifts} · Galletas: {profile.unlockedCookies.length}/20
              </span>
              <button
                onClick={() => setActiveTab('profile')}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'profile'
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-white/15 bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <ChristmasAvatarSvg avatarId={profile.avatarId} size={22} />
                <span>{profile.playerName}</span>
                <span className={activeTab === 'profile' ? 'text-slate-800' : 'text-amber-300'}>
                  · Perfil
                </span>
              </button>
              <button
                onClick={() => setManualOpen(true)}
                aria-label="Consultar Manual de Juego"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Manual de Juego
              </button>
            </div>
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
              accountEmail={accountEmail}
              onSaveIdentity={handleSaveProfileIdentity}
              onChangePassword={handleChangePassword}
              onEquipBadge={handleEquipBadge}
              onEquipRankFrame={handleEquipRankFrame}
            />
          )}
        </main>
      )}

      <GameManualModal open={manualOpen} onClose={() => setManualOpen(false)} />
    </div>
  );
}

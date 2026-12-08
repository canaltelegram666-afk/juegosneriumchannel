import React, { useEffect, useState } from 'react';
import { Award, Check, Clock, Flame, Gift, Lock, Play, Sparkles, Star, Trophy, User, Zap } from 'lucide-react';
import {
  ADVENT_REWARDS,
  AVATAR_OPTIONS,
  BADGES,
  CAMPAIGN_LEVEL_TUTORIALS,
  CORE_ACTIVE_COOKIES,
  ELF_SKINS,
  ENEMY_COSMETICS,
  ENEMY_STATS,
  getBadgeTitle,
  getDailyGrinchChallengeConfig,
  getUtcEventStatus,
  LEGENDARY_COOKIES,
  LIVE_EVENTS,
  SKILL_BRANCHES,
  STREAK_REWARDS,
  SYNERGY_COMBOS,
  TOWERS,
  WORLD_CHEST_THRESHOLDS,
  WORLDS,
} from '../data/gameData';
import {
  AvatarId,
  ElfSkinId,
  EnemyCosmeticId,
  GameMode,
  GiftReward,
  PlayerProfile,
  SkillBranchId,
} from '../types/game';
import {
  ASSET_PATHS,
  ChristmasAvatarSvg,
  CookieArtSvg,
  ElfSkinShowcaseSvg,
  EnemyCosmeticShowcaseSvg,
  GrinchThroneSvg,
  ResilientArt,
  TowerBadgeSvg,
} from './IconsAndArt';

function formatUtcClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} UTC · ${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

interface ModesViewProps {
  profile: PlayerProfile;
  onStartMatch: (mode: GameMode, levelNumber?: number) => void;
  onClaimWorldChest: (worldId: number, chestSuffix: string) => string | null;
}

export const CampaignAndModesView: React.FC<ModesViewProps> = ({
  profile,
  onStartMatch,
  onClaimWorldChest,
}) => {
  const [selectedWorldId, setSelectedWorldId] = useState<number>(
    Math.min(5, Math.max(1, Math.ceil(profile.highestCampaignLevel / 10)))
  );
  const [utcNow, setUtcNow] = useState<Date>(() => new Date());
  const [chestNotice, setChestNotice] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setUtcNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const currentWorld = WORLDS.find((w) => w.id === selectedWorldId) || WORLDS[0];
  const dailyGrinchCfg = getDailyGrinchChallengeConfig(utcNow);
  const dailyGrinchDoneToday = profile.dailyGrinchCompletedDate === dailyGrinchCfg.utcDateKey;

  const worldLevels = Array.from({ length: 10 }, (_, idx) => {
    const lvl = (currentWorld.id - 1) * 10 + idx + 1;
    const unlocked = lvl <= profile.highestCampaignLevel;
    const stars = profile.levelStars?.[lvl] || 0;
    return { lvl, unlocked, stars };
  });
  const worldStarsTotal = worldLevels.reduce((acc, item) => acc + item.stars, 0);

  return (
    <div className="space-y-10">
      {/* Hero Banner Split */}
      <section className="grid items-stretch gap-6 rounded-2xl border border-white/10 bg-[#10202d] overflow-hidden lg:grid-cols-[1.15fr_1fr]">
        <div className="flex flex-col justify-between p-7 lg:p-9">
          <div>
            <div className="text-xs font-medium text-amber-300">
              Campaña de 50 niveles · Modo contraataque ninja · 20 galletas legendarias
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl text-balance">
              Defiende el Taller de los Ladrones de la Navidad
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-300">
              Combina torres con sinergias únicas, activa galletas sagradas para invocar el láser
              de Rudolph e invade la fortaleza del Grinch con tu Elfo Ninja tras resistir 5 oleadas.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-4">
            <button
              onClick={() => onStartMatch('campaign', profile.highestCampaignLevel)}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
            >
              <Play className="h-4 w-4" />
              Jugar Nivel {profile.highestCampaignLevel}
            </button>
            <button
              onClick={() => onStartMatch('flash', 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200 hover:bg-amber-500/20 transition-colors whitespace-nowrap"
            >
              <Zap className="h-4 w-4" />
              Modo Flash (3 min)
            </button>
          </div>
        </div>

        <div className="relative min-h-[240px]">
          <ResilientArt
            src={ASSET_PATHS.heroBanner}
            alt="Taller fortificado del Polo Norte"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#10202d]/85 via-transparent to-transparent lg:bg-gradient-to-r" />
        </div>
      </section>

      {/* Special Game Modes & Daily Grinch Challenge */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-white">Modos de Juego Especiales</h2>
          <span className="text-xs text-slate-400">
            Desafío diario igualado · Supervivencia contrarreloj · Caos · Modo infinito
          </span>
        </div>

        {/* Daily Grinch Featured Challenge */}
        <div className="mt-4 flex flex-col justify-between gap-4 rounded-xl border border-lime-400/35 bg-[#10252b] p-5 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-lime-300">
                Desafío Diario del Grinch · {dailyGrinchCfg.displayDate}
              </span>
              <span className="text-slate-500">·</span>
              <span className="font-mono-num text-amber-300">
                {dailyGrinchDoneToday
                  ? 'Victoria de hoy registrada'
                  : '1.ª Victoria hoy: +150 Monedas · +100 XP'}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-bold text-white">
              Sector: {dailyGrinchCfg.worldName} ({dailyGrinchCfg.startCoins} Monedas fijas)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {dailyGrinchCfg.twistLabel} Todos los guardianes juegan con estadísticas fijas para competir en igualdad de condiciones.
            </p>
          </div>
          <button
            onClick={() => onStartMatch('daily_grinch', 1)}
            className="shrink-0 rounded-lg bg-lime-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-lime-400 transition-colors whitespace-nowrap"
          >
            {dailyGrinchDoneToday ? 'Mejorar Puntuación Hoy' : 'Jugar Desafío de Hoy'}
          </button>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10202d] p-5">
            <div>
              <div className="text-xs font-medium text-cyan-300">Supervivencia Extrema · 3:00</div>
              <h3 className="mt-1 text-lg font-bold text-white">Modo Flash</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Oleadas infinitas cada 15s, máximo 3 galletas sagradas por partida y un Jefe
                Relámpago gigante cada 30 segundos.
              </p>
            </div>
            <button
              onClick={() => onStartMatch('flash', 1)}
              className="mt-5 w-full rounded-lg bg-cyan-600 px-4 py-2 text-xs font-semibold text-white hover:bg-cyan-500 transition-colors"
            >
              Entrar a Modo Flash
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10202d] p-5">
            <div>
              <div className="text-xs font-medium text-amber-300">Desafío Semanal · Alta Velocidad</div>
              <h3 className="mt-1 text-lg font-bold text-white">Modo Caos Total</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Torres y enemigos al doble de velocidad. Las galletas sagradas desencadenan efectos
                impredecibles y recompensas extremas.
              </p>
            </div>
            <button
              onClick={() => onStartMatch('chaos', 1)}
              className="mt-5 w-full rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Activar Caos Total
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10202d] p-5">
            <div>
              <div className="text-xs font-medium text-emerald-300">
                {profile.infiniteUnlocked ? 'Desbloqueado · Récord Global' : 'Modo Práctica / Sin Fin'}
              </div>
              <h3 className="mt-1 text-lg font-bold text-white">Modo Infinito</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Oleadas interminables para escalar en la tabla global. Completa el nivel 50 o
                pruébalo para entrenar tu estrategia.
              </p>
            </div>
            <button
              onClick={() => onStartMatch('infinite', 1)}
              className="mt-5 w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              Jugar Modo Infinito
            </button>
          </div>
        </div>
      </section>

      {/* 50-Level Campaign World Map */}
      <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Campaña Navideña (50 Niveles)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Progreso actual: Nivel {profile.highestCampaignLevel} de 50
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 rounded-lg bg-slate-900/90 p-1 border border-white/10">
            {WORLDS.map((w) => (
              <button
                key={w.id}
                onClick={() => setSelectedWorldId(w.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selectedWorldId === w.id
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {w.id}. {w.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_290px]">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {worldLevels.map(({ lvl, unlocked, stars }) => {
              const lvlTut = CAMPAIGN_LEVEL_TUTORIALS[lvl];
              const newTowerName = lvlTut
                ? TOWERS.find((t) => t.id === lvlTut.newTower)?.name
                : null;
              return (
                <button
                  key={lvl}
                  onClick={() => unlocked && onStartMatch('campaign', lvl)}
                  disabled={!unlocked}
                  className={`flex flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-colors ${
                    unlocked
                      ? 'border-white/15 bg-slate-900/75 hover:border-emerald-400 hover:bg-slate-900'
                      : 'border-white/5 bg-slate-950/50 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span className="font-mono-num text-base font-bold text-white">
                      Nv. {lvl}
                    </span>
                    {!unlocked ? (
                      <Lock className="h-3.5 w-3.5 text-slate-600" />
                    ) : (
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3].map((st) => (
                          <Star
                            key={st}
                            className={`h-3.5 w-3.5 ${
                              st <= stars ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                  <span
                    className={`mt-2 text-[11px] ${
                      newTowerName ? 'font-medium text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    {newTowerName
                      ? `+ ${newTowerName}`
                      : lvl % 10 === 0
                        ? 'Jefe de Mundo'
                        : 'Oleadas estándar'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <div>
              <div className="flex items-center justify-between text-xs font-medium">
                <span style={{ color: currentWorld.accentColor }}>
                  Niveles {currentWorld.levelsRange[0]}–{currentWorld.levelsRange[1]}
                </span>
                <span className="font-mono-num text-amber-300">{worldStarsTotal}/30 ★</span>
              </div>
              <h3 className="mt-1 text-lg font-bold text-white">{currentWorld.name}</h3>
              <p className="mt-1 text-xs text-slate-400">{currentWorld.subtitle}</p>
              <div className="mt-3 space-y-1 text-xs text-slate-300">
                <div className="font-semibold text-slate-200">Enemigos del sector:</div>
                {currentWorld.enemies.map((ek) => (
                  <div key={ek}>· {ENEMY_STATS[ek].name}</div>
                ))}
                <div className="pt-1 font-semibold text-amber-300">
                  Jefe: {ENEMY_STATS[currentWorld.boss].name}
                </div>
              </div>

              {/* World Star Chests */}
              <div className="mt-4 border-t border-white/10 pt-3 space-y-2">
                <div className="text-xs font-semibold text-slate-200">Cofres de Estrellas</div>
                {WORLD_CHEST_THRESHOLDS.map((chest) => {
                  const key = `w${currentWorld.id}_${chest.keySuffix}`;
                  const claimed = profile.claimedWorldChests.includes(key);
                  const ready = worldStarsTotal >= chest.stars && !claimed;
                  return (
                    <button
                      key={chest.keySuffix}
                      disabled={!ready}
                      onClick={() => {
                        const msg = onClaimWorldChest(currentWorld.id, chest.keySuffix);
                        if (msg) setChestNotice(msg);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        claimed
                          ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300'
                          : ready
                            ? 'border-amber-400 bg-amber-500/15 text-white hover:bg-amber-500/25'
                            : 'border-white/10 bg-slate-950/60 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <span className="font-medium">
                        {chest.stars}★ · {chest.label}
                      </span>
                      <span className="font-mono-num text-[11px] font-bold shrink-0 ml-2">
                        {claimed ? 'Abierto' : ready ? 'Abrir' : `${worldStarsTotal}/${chest.stars}`}
                      </span>
                    </button>
                  );
                })}
                {chestNotice && (
                  <div className="text-[11px] font-semibold text-emerald-300">{chestNotice}</div>
                )}
              </div>
            </div>

            {currentWorld.id === 5 && (
              <div className="mt-4 flex items-center gap-3 border-t border-white/10 pt-3">
                <GrinchThroneSvg size={56} />
                <div className="text-xs text-lime-300">
                  Nivel 50: Enfrentamiento final contra El Grinch en su Trono.
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* December Weekend Live Events (UTC Weekly Unlock) */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">Eventos Semanales (Horario UTC)</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Se desbloquea 1 evento cada semana según la hora oficial UTC del juego.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            {formatUtcClock(utcNow)}
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LIVE_EVENTS.map((ev) => {
            const status = getUtcEventStatus(ev.unlockDayUtc, utcNow);
            return (
              <div
                key={ev.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  status.unlocked
                    ? 'border-white/10 bg-[#10202d]'
                    : 'border-white/5 bg-slate-950/75 opacity-85'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: ev.accent }}>
                      {ev.week}
                    </span>
                    <span
                      className={`font-mono-num text-[11px] font-medium ${
                        status.unlocked ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {status.unlocked ? 'Desbloqueado' : status.unlockDateLabel}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-white flex items-center gap-2">
                    {!status.unlocked && <Lock className="h-4 w-4 text-slate-500 shrink-0" />}
                    <span>{ev.title}</span>
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">{ev.description}</p>
                </div>

                <div className="mt-4">
                  <div className="mb-2 font-mono-num text-[11px] text-slate-400">
                    {status.countdownLabel}
                  </div>
                  <button
                    onClick={() => status.unlocked && onStartMatch(ev.id, 1)}
                    disabled={!status.unlocked}
                    className={`w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                      status.unlocked
                        ? 'border border-white/15 bg-slate-900 text-white hover:bg-slate-800'
                        : 'border border-white/5 bg-slate-900/50 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {status.unlocked ? 'Jugar Evento' : `Bloqueado (${status.unlockDateLabel})`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface CookiesViewProps {
  profile: PlayerProfile;
  onSelectLegendary: (cookieId: string) => void;
  onUnlockLegendary: (cookieId: string) => void;
}

export const CookiesAndSynergiesView: React.FC<CookiesViewProps> = ({
  profile,
  onSelectLegendary,
  onUnlockLegendary,
}) => {
  return (
    <div className="space-y-10">
      {/* Golden Cookie & Active 4 Cookies */}
      <section className="grid items-center gap-6 rounded-2xl border border-white/10 bg-[#10202d] p-6 lg:grid-cols-[220px_1fr]">
        <div className="overflow-hidden rounded-xl border border-amber-400/25">
          <ResilientArt
            src={ASSET_PATHS.goldenCookie}
            alt="Galleta Dorada Legendaria"
            className="h-52 w-full object-cover"
          />
        </div>
        <div>
          <div className="text-xs font-medium text-amber-300">
            Sistema de Galletas Activas · Teclas rápidas 1–4
          </div>
          <h2 className="mt-1 font-display text-2xl font-bold text-white">
            Power-ups Dinámicos en Batalla
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {CORE_ACTIVE_COOKIES.map((c) => (
              <div
                key={c.id}
                className="rounded-lg border border-white/10 bg-slate-900/70 p-3"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-white">
                  <span>{c.name}</span>
                  <span className="font-mono-num text-amber-300">Tecla {c.hotkey}</span>
                </div>
                <p className="mt-1 text-xs text-slate-300">{c.shortDesc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Tower Synergies */}
      <section>
        <h2 className="font-display text-2xl font-bold text-white">
          Combos de Defensa (Sinergias entre Torres)
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Coloca las parejas a menos de 145px entre sí para crear enlaces automáticos en el mapa.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {SYNERGY_COMBOS.map((combo) => (
            <div
              key={combo.id}
              className="rounded-xl border border-white/10 bg-[#10202d] p-5"
            >
              <div className="flex items-center gap-3">
                <TowerBadgeSvg type={combo.pair[0]} size={36} />
                <span className="text-xs font-bold text-slate-400">+</span>
                <TowerBadgeSvg type={combo.pair[1]} size={36} />
              </div>
              <h3 className="mt-3 text-base font-bold text-white">{combo.name}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{combo.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 20 Legendary Cookies Collection */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-white">
            Colección de 20 Galletas Legendarias
          </h2>
          <span className="font-mono-num text-xs text-amber-300">
            Desbloqueadas: {profile.unlockedCookies.length}/20
          </span>
        </div>

        <div className="mt-4 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {LEGENDARY_COOKIES.map((cookie) => {
            const unlocked = profile.unlockedCookies.includes(cookie.id);
            const equipped = profile.equippedLegendaryId === cookie.id;
            const unlockCost = cookie.rarity === 'Legendaria' ? 280 : cookie.rarity === 'Épica' ? 190 : 120;

            return (
              <div
                key={cookie.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  equipped
                    ? 'border-amber-400 bg-amber-500/10'
                    : unlocked
                      ? 'border-white/10 bg-[#10202d]'
                      : 'border-white/5 bg-slate-950/60'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <CookieArtSvg cookie={cookie} size={48} />
                    <span className="text-[11px] font-medium text-slate-400">
                      {cookie.rarity}
                    </span>
                  </div>
                  <h3 className="mt-3 text-sm font-bold text-white">{cookie.name}</h3>
                  <div className="text-[11px] text-amber-300/80">{cookie.subtitle}</div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {cookie.effectSummary}
                  </p>
                </div>

                <div className="mt-4">
                  {unlocked ? (
                    <button
                      onClick={() => onSelectLegendary(cookie.id)}
                      className={`w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        equipped
                          ? 'bg-amber-500 text-slate-950'
                          : 'border border-white/15 bg-slate-900 text-white hover:bg-slate-800'
                      }`}
                    >
                      {equipped ? 'Equipada en Partida' : 'Equipar Galleta'}
                    </button>
                  ) : (
                    <button
                      onClick={() => onUnlockLegendary(cookie.id)}
                      disabled={profile.chocolateCoins < unlockCost}
                      className="w-full rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Hornear ({unlockCost} Monedas)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface SkillAndSkinsProps {
  profile: PlayerProfile;
  onUpgradeSkill: (branch: SkillBranchId) => void;
  onActionElfSkin: (skinId: ElfSkinId) => void;
  onToggleEnemyCosmetic: (cosmeticId: EnemyCosmeticId) => void;
}

export const SkillTreeAndSkinsView: React.FC<SkillAndSkinsProps> = ({
  profile,
  onUpgradeSkill,
  onActionElfSkin,
  onToggleEnemyCosmetic,
}) => {
  return (
    <div className="space-y-10">
      {/* Skill Tree */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Árbol de Habilidades del Guardián
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Invierte tus Puntos de Experiencia en mejoras permanentes para todas las partidas.
            </p>
          </div>
          <div className="font-mono-num text-sm font-bold text-sky-400">
            Disponible: {profile.xp} XP
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SKILL_BRANCHES.map((branch) => {
            const rank = profile.skillRanks[branch.id];
            const isMax = rank >= 3;
            const nextCost = isMax ? 0 : branch.costs[rank];
            const canAfford = !isMax && profile.xp >= nextCost;

            return (
              <div
                key={branch.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#10202d] p-5"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold" style={{ color: branch.color }}>
                      Nivel {rank}/3
                    </span>
                    <span className="text-[11px] text-slate-400">{branch.perRankLabel}</span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-white">{branch.name}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {branch.description}
                  </p>
                  <div className="mt-4 flex gap-1.5">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className="h-2 flex-1 rounded-sm"
                        style={{
                          backgroundColor: rank >= step ? branch.color : 'rgba(255,255,255,0.08)',
                        }}
                      />
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => onUpgradeSkill(branch.id)}
                  disabled={!canAfford || isMax}
                  className="mt-5 w-full rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
                >
                  {isMax ? 'Rama al Máximo' : `Mejorar (${nextCost} XP)`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tower Skins */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-white">
            Skins de Elfo Arquero (Cambian el Ataque)
          </h2>
          <span className="text-xs text-slate-400">
            Apariencia visible en la arena y proyectiles personalizados
          </span>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ELF_SKINS.map((skin) => {
            const owned = profile.unlockedElfSkins.includes(skin.id);
            const equipped = profile.equippedElfSkin === skin.id;

            return (
              <div
                key={skin.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  equipped ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-[#10202d]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    <ElfSkinShowcaseSvg skinId={skin.id} size={84} />
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-white leading-tight">{skin.name}</h3>
                      <div className="mt-1 text-[11px] font-semibold" style={{ color: skin.color }}>
                        {skin.special}
                      </div>
                      <div className="mt-1.5 font-mono-num text-[11px] text-slate-400">
                        Cadencia x{skin.fireRateMult} · Daño x{skin.damageMult}
                      </div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-300">{skin.summary}</p>
                </div>

                <button
                  onClick={() => onActionElfSkin(skin.id)}
                  disabled={!owned && profile.chocolateCoins < skin.costCoins}
                  className={`mt-4 w-full rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    equipped
                      ? 'bg-emerald-500 text-slate-950'
                      : owned
                        ? 'border border-white/15 bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40'
                  }`}
                >
                  {equipped
                    ? 'Equipada en Batalla'
                    : owned
                      ? 'Equipar Skin'
                      : `Desbloquear (${skin.costCoins} Monedas)`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Enemy Cosmetics */}
      <section>
        <h2 className="font-display text-2xl font-bold text-white">
          Skins Cómicas para Enemigos
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Cosméticos divertidos visibles en el campo de batalla durante todas tus partidas.
        </p>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {ENEMY_COSMETICS.map((item) => {
            const owned = profile.unlockedEnemyCosmetics.includes(item.id);
            const active = profile.enabledEnemyCosmetics.includes(item.id);
            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  active ? 'border-emerald-400 bg-emerald-500/10' : 'border-white/10 bg-[#10202d]'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <EnemyCosmeticShowcaseSvg cosmeticId={item.id} size={84} />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-white leading-tight">{item.name}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{item.description}</p>
                  </div>
                </div>
                <button
                  onClick={() => onToggleEnemyCosmetic(item.id)}
                  disabled={!owned && profile.chocolateCoins < item.costCoins}
                  className={`mt-4 w-full rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : owned
                        ? 'border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400 disabled:opacity-40'
                  }`}
                >
                  {active
                    ? 'Activado en Batalla'
                    : owned
                      ? 'Activar Cosmético'
                      : `Comprar (${item.costCoins} Monedas)`}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

interface SocialAndRewardsProps {
  profile: PlayerProfile;
  onOpenGift: () => GiftReward | null;
  onClaimAdvent: (day: number) => string | null;
  onClaimMystery: () => string | null;
  onClaimDailyStreak: () => string | null;
}

export const SocialAndRewardsView: React.FC<SocialAndRewardsProps> = ({
  profile,
  onOpenGift,
  onClaimAdvent,
  onClaimMystery,
  onClaimDailyStreak,
}) => {
  const [giftResult, setGiftResult] = useState<GiftReward | null>(null);
  const [adventMsg, setAdventMsg] = useState<string | null>(null);
  const [mysteryMsg, setMysteryMsg] = useState<string | null>(null);
  const [streakMsg, setStreakMsg] = useState<string | null>(null);

  const currentDecDay = new Date().getUTCMonth() === 11 ? new Date().getUTCDate() : 7;
  const allDailyDone = profile.dailyChallenges.every((c) => c.completed);
  const activeStreakSlot = ((Math.max(1, profile.dailyStreak) - 1) % 7) + 1;

  return (
    <div className="space-y-10">
      {/* 7-Day Daily Connection Streak */}
      <section className="rounded-2xl border border-amber-400/25 bg-[#10202d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Flame className="h-4 w-4 text-orange-400" />
              Racha Actual: <span className="font-mono-num">{profile.dailyStreak} día(s) seguidos</span> (Reinicio UTC)
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold text-white">
              Recompensa de Racha Diaria
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Conéctate cada día UTC para acumular monedas, XP y una Galleta Legendaria al completar 7 días.
            </p>
          </div>

          <button
            disabled={profile.streakClaimedToday}
            onClick={() => {
              const msg = onClaimDailyStreak();
              if (msg) setStreakMsg(msg);
            }}
            className="rounded-lg bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors whitespace-nowrap"
          >
            {profile.streakClaimedToday ? 'Racha de Hoy Reclamada' : `Reclamar Día ${activeStreakSlot}`}
          </button>
        </div>

        {streakMsg && (
          <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200">
            {streakMsg}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {STREAK_REWARDS.map((item) => {
            const isPast = item.day < activeStreakSlot || (item.day === activeStreakSlot && profile.streakClaimedToday);
            const isCurrent = item.day === activeStreakSlot && !profile.streakClaimedToday;
            return (
              <div
                key={item.day}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  isCurrent
                    ? 'border-amber-400 bg-amber-500/15'
                    : isPast
                      ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-200'
                      : 'border-white/10 bg-slate-900/60 text-slate-300'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="font-mono-num text-white">Día {item.day}</span>
                  {isPast && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                </div>
                <div className="mt-1.5 text-[11px] leading-snug text-slate-300">{item.label}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Surprise Gifts & Daily Challenges */}
      <section className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="flex flex-col justify-between rounded-2xl border border-amber-400/25 bg-[#10202d] p-6">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-300">
                1 Regalo cada 500 puntos
              </span>
              <span className="font-mono-num text-xs text-slate-400">
                Siguiente en {Math.max(0, profile.nextGiftThreshold - profile.totalPoints)} pts
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold text-white">
              Regalos Sorpresa ({profile.unopenedGifts})
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Pueden contener Monedas de Chocolate, Galletas Legendarias, Skins exclusivas de
              diciembre o potenciadores de Daño Doble por 1 partida.
            </p>
            {profile.doubleDamageCharges > 0 && (
              <div className="mt-3 text-xs font-semibold text-rose-300">
                Cargas de Daño Doble listas para tu próxima partida: {profile.doubleDamageCharges}
              </div>
            )}
            {giftResult && (
              <div className="mt-4 rounded-lg border border-amber-400/40 bg-amber-500/10 p-3">
                <div className="text-sm font-bold text-amber-200">{giftResult.title}</div>
                <div className="mt-0.5 text-xs text-slate-200">{giftResult.detail}</div>
              </div>
            )}
          </div>

          <button
            onClick={() => {
              const res = onOpenGift();
              if (res) setGiftResult(res);
            }}
            disabled={profile.unopenedGifts <= 0}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors"
          >
            <Gift className="h-4 w-4" />
            {profile.unopenedGifts > 0 ? 'Abrir Regalo Sorpresa' : 'Consigue 500 pts para otro regalo'}
          </button>
        </div>

        {/* Daily Challenges */}
        <div className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Retos Diarios</h2>
              <p className="text-xs text-slate-400">
                Completa los 3 retos para obtener una Galleta Misteriosa.
              </p>
            </div>
            <button
              onClick={() => {
                const name = onClaimMystery();
                if (name) setMysteryMsg(`¡Desbloqueada: ${name}!`);
              }}
              disabled={!allDailyDone || profile.dailyMysteryClaimed}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {profile.dailyMysteryClaimed ? 'Galleta Reclamada' : 'Reclamar Galleta Misteriosa'}
            </button>
          </div>

          {mysteryMsg && (
            <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-200">
              {mysteryMsg}
            </div>
          )}

          <div className="mt-4 space-y-3">
            {profile.dailyChallenges.map((ch) => {
              const pct = Math.min(100, Math.round((ch.progress / ch.target) * 100));
              return (
                <div key={ch.id} className="rounded-lg border border-white/10 bg-slate-900/60 p-3.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-white">{ch.title}</span>
                    <span className="font-mono-num text-amber-300">
                      {ch.progress.toLocaleString()}/{ch.target.toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">{ch.description}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Advent Calendar Dec 1 - 25 */}
      <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-white">
              Calendario de Adviento (1 al 25 de Diciembre)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Hoy es {currentDecDay} de diciembre (UTC): abre los regalos disponibles hasta el día {currentDecDay} con recompensas garantizadas.
            </p>
          </div>
          {adventMsg && (
            <span className="text-xs font-semibold text-emerald-300">{adventMsg}</span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-5 gap-2.5 sm:grid-cols-5 md:grid-cols-5 lg:grid-cols-9">
          {ADVENT_REWARDS.map((item) => {
            const claimed = profile.adventClaimedDays.includes(item.day);
            const available = item.day <= currentDecDay && !claimed;
            const locked = item.day > currentDecDay;

            return (
              <button
                key={item.day}
                disabled={!available}
                onClick={() => {
                  const msg = onClaimAdvent(item.day);
                  if (msg) setAdventMsg(msg);
                }}
                className={`flex flex-col items-center justify-center rounded-xl border p-3 text-center transition-colors ${
                  claimed
                    ? 'border-emerald-500/30 bg-emerald-950/30 text-emerald-300'
                    : available
                      ? 'border-amber-400 bg-amber-500/15 text-white hover:bg-amber-500/25'
                      : 'border-white/5 bg-slate-950/50 text-slate-600 cursor-not-allowed'
                }`}
              >
                <span className="font-mono-num text-base font-bold">{item.day}</span>
                <span className="mt-1 text-[10px]">
                  {claimed ? 'Abierto' : available ? 'Abrir' : locked ? 'Dic ' + item.day : ''}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const RankingView: React.FC<{
  profile: PlayerProfile;
  onGoToProfile: () => void;
}> = ({ profile, onGoToProfile }) => {
  const [boardTab, setBoardTab] = useState<'global' | 'weekly'>('global');
  const [utcNow, setUtcNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setUtcNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const rows = boardTab === 'global' ? profile.globalLeaderboard : profile.weeklyLeaderboard;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-2xl font-bold text-white">
                Clasificación de Guardianes
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Hora oficial del juego: <span className="font-mono-num text-amber-300">{formatUtcClock(utcNow)}</span> · El ranking semanal se reinicia cada lunes 00:00 UTC.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-1 rounded-lg border border-white/10 bg-slate-900 p-1">
              <button
                onClick={() => setBoardTab('global')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  boardTab === 'global' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Ranking Global
              </button>
              <button
                onClick={() => setBoardTab('weekly')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  boardTab === 'weekly' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                Semanal (Lunes 00:00 UTC)
              </button>
            </div>

            <button
              onClick={onGoToProfile}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <ChristmasAvatarSvg avatarId={profile.avatarId} size={20} />
              Editar mi nombre ({profile.playerName})
            </button>
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-2.5 pr-4">#</th>
                <th className="py-2.5 pr-4">Guardián</th>
                <th className="py-2.5 pr-4">Modo</th>
                <th className="py-2.5 pr-4">Oleada</th>
                <th className="py-2.5 text-right">Puntuación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    Todavía no hay puntuaciones registradas esta semana. ¡Juega una partida para inaugurar el ranking!
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={r.id} className={r.isPlayer ? 'bg-emerald-500/10' : ''}>
                    <td className="py-3 pr-4 font-mono-num text-xs font-bold text-slate-400">
                      {idx === 0 ? '1°' : idx === 1 ? '2°' : idx === 2 ? '3°' : `${idx + 1}°`}
                    </td>
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <span className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[3px] ${r.rankFrame === 'gold' ? 'border-amber-300 shadow-[0_0_12px_rgba(251,191,36,.55)]' : r.rankFrame === 'silver' ? 'border-slate-200 shadow-[0_0_10px_rgba(226,232,240,.4)]' : r.rankFrame === 'bronze' ? 'border-orange-500 shadow-[0_0_10px_rgba(194,112,62,.45)]' : 'border-white/10'}`}>
                          {r.avatarDataUrl ? (
                            <img src={r.avatarDataUrl} alt="Avatar" className="h-8 w-8 rounded-full object-cover" />
                          ) : (
                            <ChristmasAvatarSvg avatarId={r.avatarId || 'elf'} size={32} />
                          )}
                        </span>
                        <div>
                          <div className="font-semibold text-white">
                            {r.playerName}{' '}
                            {r.isPlayer && <span className="text-xs text-emerald-400">(Tú)</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            {r.badgeTitle && (
                              <span className="font-medium text-amber-300/90">{r.badgeTitle}</span>
                            )}
                            {r.badgeTitle && r.dateLabel && <span>·</span>}
                            {r.dateLabel && <span>{r.dateLabel}</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-300">{r.modeLabel}</td>
                    <td className="py-3 pr-4 font-mono-num text-xs text-slate-300">{r.wave}</td>
                    <td className="py-3 text-right font-mono-num font-bold text-amber-400">
                      {r.score.toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export const ProfileView: React.FC<{
  profile: PlayerProfile;
  signedInUser: string | null;
  accountEmail: string;
  onSaveIdentity: (name: string, avatarId: AvatarId, avatarDataUrl: string) => Promise<void> | void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void> | void;
  onEquipBadge: (badgeId: string) => void;
  onEquipRankFrame: (frameId: string) => void;
}> = ({ profile, signedInUser, accountEmail, onSaveIdentity, onChangePassword, onEquipBadge, onEquipRankFrame }) => {
  const [nameInput, setNameInput] = useState(profile.playerName);
  const [selectedAvatar, setSelectedAvatar] = useState<AvatarId>(profile.avatarId || 'elf');
  const [avatarDataUrl, setAvatarDataUrl] = useState(profile.avatarDataUrl || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNameInput(profile.playerName);
    setSelectedAvatar(profile.avatarId || 'elf');
    setAvatarDataUrl(profile.avatarDataUrl || '');
  }, [profile.playerName, profile.avatarId, profile.avatarDataUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (cleaned.length < 2 || cleaned.length > 24) {
      setFeedback({ type: 'err', text: 'El nombre debe tener entre 2 y 24 caracteres.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveIdentity(cleaned, selectedAvatar, avatarDataUrl);
      setFeedback({
        type: 'ok',
        text: 'Perfil actualizado: tu nombre e icono ya aparecen en los rankings.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'No se pudo guardar el perfil. Inténtalo de nuevo.' });
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'err', text: 'Sube una imagen PNG, JPG o WebP.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: 'err', text: 'La imagen original no puede superar 5 MB.' });
      return;
    }
    try {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, 256 / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        if (!context) { URL.revokeObjectURL(objectUrl); setFeedback({ type: 'err', text: 'No se pudo procesar la imagen.' }); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/webp', 0.78);
        URL.revokeObjectURL(objectUrl);
        if (data.length > 200000) { setFeedback({ type: 'err', text: 'La imagen sigue siendo demasiado grande. Prueba otra más sencilla.' }); return; }
        setAvatarDataUrl(data);
        setFeedback({ type: 'ok', text: 'Imagen preparada. Pulsa Guardar Nombre e Icono para aplicarla.' });
      };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); setFeedback({ type: 'err', text: 'No se pudo leer la imagen.' }); };
      image.src = objectUrl;
    } catch {
      setFeedback({ type: 'err', text: 'No se pudo procesar la imagen.' });
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword.length < 8 || newPassword.length > 128) { setPasswordFeedback({ type: 'err', text: 'La nueva contraseña debe tener entre 8 y 128 caracteres.' }); return; }
    if (newPassword !== confirmPassword) { setPasswordFeedback({ type: 'err', text: 'Las contraseñas nuevas no coinciden.' }); return; }
    setPasswordSaving(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setPasswordFeedback({ type: 'ok', text: 'Contraseña actualizada correctamente.' });
    } catch (error) {
      setPasswordFeedback({ type: 'err', text: error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.' });
    } finally { setPasswordSaving(false); }
  };

  return (
    <div className="space-y-8">
      <section className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Left: Current card + name form */}
        <form
          onSubmit={handleSubmit}
          className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#10202d] p-6"
        >
          <div>
            <div className="flex items-center gap-4 border-b border-white/10 pb-5">
              {avatarDataUrl ? (
                <img src={avatarDataUrl} alt="Avatar personalizado" className="h-[68px] w-[68px] rounded-full border border-amber-400/40 object-cover" />
              ) : (
                <ChristmasAvatarSvg avatarId={selectedAvatar} size={68} />
              )}
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
                  <User className="h-3.5 w-3.5" />
                  Perfil de Guardián
                </div>
                <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
                  {nameInput.trim() || profile.playerName}
                </h2>
                {getBadgeTitle(profile.equippedBadgeId) && (
                  <div className="mt-0.5 text-xs font-semibold text-amber-300">
                    Título equipado: {getBadgeTitle(profile.equippedBadgeId)}
                  </div>
                )}
                <p className="text-xs text-slate-400">
                  {signedInUser
                    ? `Nombre de usuario fijo: @${signedInUser}`
                    : 'Modo invitado local (inicia sesión arriba para guardar en la nube)'}
                </p>
              </div>
            </div>

            {signedInUser && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <div><label className="block text-xs font-semibold text-slate-200">Nombre de usuario · fijo</label><input value={`@${signedInUser}`} readOnly className="mt-2 w-full rounded-lg border border-white/10 bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-400" /></div>
                <div><label className="block text-xs font-semibold text-slate-200">Correo de recuperación</label><input value={accountEmail} readOnly className="mt-2 w-full rounded-lg border border-white/10 bg-slate-900/70 px-3.5 py-2.5 text-sm text-slate-400" placeholder="Correo asociado a tu cuenta" /></div>
              </div>
            )}
            <div className="mt-5">
              <label htmlFor="guardian-name-input" className="block text-xs font-semibold text-slate-200">
                Nombre visible en el Ranking (Global y Semanal)
              </label>
              <input
                id="guardian-name-input"
                type="text"
                minLength={2}
                maxLength={24}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Ej. CapitánPolvorón"
                className="mt-2 w-full rounded-lg border border-white/15 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-slate-400">
                Entre 2 y 24 caracteres. Este nombre identificará todas tus puntuaciones en las tablas de clasificación.
              </p>
            </div>

            {feedback && (
              <div
                className={`mt-4 rounded-lg border px-3 py-2 text-xs font-medium ${
                  feedback.type === 'ok'
                    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
          >
            <Check className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar Nombre e Icono'}
          </button>
        </form>

        {/* Right: Avatar selector */}
        <div className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
          <h3 className="font-display text-xl font-bold text-white">
            Elige tu Icono Navideño de Perfil
          </h3>
          <p className="mt-1 text-xs text-slate-400">
            Selecciona el personaje que acompañará a tu nombre en el ranking y en tu cabecera.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {AVATAR_OPTIONS.map((opt) => {
              const active = selectedAvatar === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => { setSelectedAvatar(opt.id); setAvatarDataUrl(''); }}
                  className={`flex flex-col items-center rounded-xl border p-3 text-center transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-white'
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25 hover:bg-slate-900'
                  }`}
                >
                  <ChristmasAvatarSvg avatarId={opt.id} size={52} />
                  <span className="mt-2 text-xs font-semibold leading-tight">{opt.label}</span>
                  {active && (
                    <span className="mt-1 text-[10px] font-semibold text-amber-300">Seleccionado</span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-5 rounded-xl border border-dashed border-white/20 bg-slate-900/60 p-4">
            <label htmlFor="guardian-avatar-upload" className="block text-xs font-semibold text-slate-200">O sube una imagen desde tu dispositivo</label>
            <input id="guardian-avatar-upload" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => handleAvatarUpload(e.target.files?.[0])} className="mt-2 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-500 file:px-3 file:py-2 file:text-xs file:font-bold file:text-slate-950" />
            <p className="mt-1 text-[11px] text-slate-400">Se ajustará automáticamente a 256 × 256 y se guardará en tu cuenta. Máximo 5 MB antes de comprimir.</p>
            {avatarDataUrl && <button type="button" onClick={() => setAvatarDataUrl('')} className="mt-2 text-xs font-semibold text-rose-300 hover:text-rose-200">Quitar imagen personalizada y usar el icono elegido</button>}
          </div>
        </div>
      </section>

      {signedInUser && (
        <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
          <div className="font-display text-xl font-bold text-white">Seguridad de la cuenta</div>
          <p className="mt-1 text-xs text-slate-400">Tu nombre de usuario no se puede modificar. Puedes cambiar la contraseña cuando quieras.</p>
          <form onSubmit={handlePasswordSubmit} className="mt-4 grid gap-3 md:grid-cols-3">
            <div><label htmlFor="current-account-password" className="block text-xs font-semibold text-slate-200">Contraseña actual</label><input id="current-account-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white" placeholder="Actual" /></div>
            <div><label htmlFor="new-account-password" className="block text-xs font-semibold text-slate-200">Nueva contraseña</label><input id="new-account-password" type="password" minLength={8} maxLength={128} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white" placeholder="Mínimo 8 caracteres" required /></div>
            <div><label htmlFor="confirm-account-password" className="block text-xs font-semibold text-slate-200">Repetir nueva contraseña</label><input id="confirm-account-password" type="password" minLength={8} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white" placeholder="Repite la contraseña" required /></div>
            <div className="md:col-span-3 flex flex-wrap items-center gap-3"><button type="submit" disabled={passwordSaving} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">{passwordSaving ? 'Actualizando…' : 'Cambiar contraseña'}</button>{passwordFeedback && <span className={passwordFeedback.type === 'ok' ? 'text-xs text-emerald-300' : 'text-xs text-rose-300'}>{passwordFeedback.text}</span>}</div>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
        <div className="font-display text-xl font-bold text-white">Marcos de clasificación</div>
        <p className="mt-1 text-xs text-slate-400">Consigue un puesto entre los tres primeros del ranking global histórico para desbloquear su marco. Los marcos obtenidos son permanentes.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {([
            { id: 'gold', label: 'Oro · 1.º puesto', color: '#fbbf24', detail: 'Primer puesto' },
            { id: 'silver', label: 'Plata · 2.º puesto', color: '#cbd5e1', detail: 'Segundo puesto' },
            { id: 'bronze', label: 'Bronce · 3.º puesto', color: '#c47a45', detail: 'Tercer puesto' },
          ] as const).map((frame) => {
            const unlocked = (profile.unlockedRankFrames || []).includes(frame.id);
            const equipped = (profile.equippedRankFrame || '') === frame.id;
            return (
              <button key={frame.id} type="button" disabled={!unlocked} onClick={() => onEquipRankFrame(frame.id)}
                className={`rounded-xl border p-4 text-left transition-colors ${equipped ? 'border-amber-400 bg-amber-500/10' : unlocked ? 'border-white/15 bg-slate-900/70 hover:bg-slate-900' : 'border-white/5 bg-slate-950/50 opacity-60 cursor-not-allowed'}`}>
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border-[5px] bg-slate-800" style={{ borderColor: frame.color, boxShadow: unlocked ? `0 0 12px ${frame.color}66` : 'none' }}>
                    <ChristmasAvatarSvg avatarId={profile.avatarId} size={30} />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-white">{frame.label}</span>
                    <span className="block text-[11px] text-slate-400">{equipped ? 'Equipado' : unlocked ? 'Desbloqueado · Pulsa para equipar' : 'Bloqueado · Alcanza el podio'}</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => onEquipRankFrame('')} className="mt-3 text-xs font-semibold text-slate-300 hover:text-white">Quitar marco equipado</button>
      </section>

      {/* Unlockable Badges & Titles */}
      <section className="rounded-2xl border border-white/10 bg-[#10202d] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Award className="h-4 w-4" />
              Logros y Medallas Equipables
            </div>
            <h3 className="mt-1 font-display text-2xl font-bold text-white">
              Vitrina de Medallas del Guardián
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Desbloquea medallas por tus hazañas y equipa tu título favorito para lucirlo en los rankings.
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-amber-300">
            {profile.unlockedBadges.length}/{BADGES.length} desbloqueadas
          </span>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {BADGES.map((badge) => {
            const unlocked = profile.unlockedBadges.includes(badge.id);
            const equipped = profile.equippedBadgeId === badge.id;
            return (
              <div
                key={badge.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  equipped
                    ? 'border-amber-400 bg-amber-500/10'
                    : unlocked
                      ? 'border-white/15 bg-slate-900/75'
                      : 'border-white/5 bg-slate-950/60 opacity-65'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: unlocked ? badge.color : '#64748b' }}>
                      {unlocked ? 'Desbloqueada' : 'Bloqueada'}
                    </span>
                    {!unlocked && <Lock className="h-3.5 w-3.5 text-slate-600" />}
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold text-white">{badge.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{badge.description}</p>
                </div>

                <button
                  type="button"
                  disabled={!unlocked || equipped}
                  onClick={() => onEquipBadge(badge.id)}
                  className={`mt-4 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    equipped
                      ? 'bg-amber-500 text-slate-950'
                      : unlocked
                        ? 'border border-white/15 bg-slate-800 text-white hover:bg-slate-700'
                        : 'border border-white/5 bg-slate-900/40 text-slate-600 cursor-not-allowed'
                  }`}
                >
                  {equipped ? 'Título Equipado' : unlocked ? 'Equipar Título' : 'Por desbloquear'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Career Stats Summary */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#10202d] p-4">
          <div className="text-xs text-slate-400">Puntuación Acumulada</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-amber-400">
            {profile.totalPoints.toLocaleString()}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#10202d] p-4">
          <div className="text-xs text-slate-400">Partidas Completadas</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-white">
            {profile.totalMatchesPlayed}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#10202d] p-4">
          <div className="text-xs text-slate-400">Contraataques Ganados</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-lime-400">
            {profile.counterattackWins}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#10202d] p-4">
          <div className="text-xs text-slate-400">Estrellas en Campaña</div>
          <div className="mt-1 font-mono-num text-2xl font-bold text-emerald-400">
            {Object.values(profile.levelStars || {}).reduce((acc, s) => acc + s, 0)}/150 ★
          </div>
        </div>
      </section>
    </div>
  );
};

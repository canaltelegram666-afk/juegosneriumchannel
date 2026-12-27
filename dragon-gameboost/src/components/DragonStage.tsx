import { Flame, Sparkles, Zap } from 'lucide-react';
import { DRAGON_AURAS, getDragonStage, getLeagueForXp, LEAGUES } from '../data/gameData';
import { DragonAuraId, FloatingPopup } from '../types/game';
import { DragonArtwork } from './DragonArtwork';
import { EmberCanvas } from './EmberCanvas';

interface DragonStageProps {
  totalGroupXp: number;
  playerXp: number;
  auraUnlockXp: number;
  combo: number;
  fury: number;
  selectedAura: DragonAuraId;
  hitTrigger: number;
  popups: FloatingPopup[];
  onDragonTap: () => void;
  onSelectAura: (aura: DragonAuraId) => void;
}

export function DragonStage({
  totalGroupXp,
  playerXp,
  auraUnlockXp,
  combo,
  fury,
  selectedAura,
  hitTrigger,
  popups,
  onDragonTap,
  onSelectAura,
}: DragonStageProps) {
  const stage = getDragonStage(totalGroupXp);
  const league = getLeagueForXp(playerXp);
  const auraUnlockLeague = getLeagueForXp(auraUnlockXp);
  const currentAura = DRAGON_AURAS.find((a) => a.id === selectedAura) || DRAGON_AURAS[0];
  const leagueRankIndex = LEAGUES.findIndex((l) => l.id === auraUnlockLeague.id);
  const furyFull = fury >= 100;

  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#B89FA4]">
            Liga {league.name} · Multiplicador ×{league.multiplier.toFixed(2)}
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold tracking-tight text-[#FFF8F8] sm:text-3xl">
            {stage.stageName}
          </h1>
          <p className="mt-1 text-sm text-[#C8B7BA]">
            Toca al dragón para avivar su llama o completa retos para impulsarlo en el ranking.
          </p>
        </div>

        <div className="flex items-center gap-4 text-right">
          <div>
            <div className="text-xs text-[#B89FA4]">Combo activo</div>
            <div className="font-mono-num text-lg font-bold text-[#F59E0B]">
              ×{(1 + Math.min(combo, 6) * 0.25).toFixed(2)}
            </div>
          </div>
          <div className="h-8 w-px bg-[#2D181D]" aria-hidden="true" />
          <div>
            <div className="text-xs text-[#B89FA4]">Nivel grupo</div>
            <div className="font-mono-num text-lg font-bold text-[#FF6B78]">
              {stage.level}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Dragon Arena */}
      <div
        onClick={onDragonTap}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onDragonTap();
          }
        }}
        aria-label="Avivar llama del dragón"
        className="relative mt-4 flex h-80 sm:h-96 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-[#2D171C] bg-[#0B0709] transition-colors hover:border-[#6A2632] focus-visible:outline-2 focus-visible:outline-[#E62E3D]"
      >
        <div aria-hidden="true" className="dragon-lair" style={{backgroundImage:'url('+import.meta.env.BASE_URL+'iconos/dragon/guarida.webp)'}}/>
        <div aria-hidden="true" className="dragon-sky" style={{color:currentAura.id==="crimson"?"#ffa64c":currentAura.secondaryHex,opacity:furyFull?0.78:0.55}}>
          <svg className="dragon-orbit" viewBox="0 0 300 300" fill="none" stroke="currentColor">
            <circle cx="150" cy="150" r="141" opacity=".38" />
            <circle cx="150" cy="150" r="135" strokeWidth="4" strokeDasharray="1 4.89" opacity=".55"/>
            <circle cx="150" cy="150" r="129" opacity=".4"/>
            {Array.from({length:12},(_,i)=><path key={i} transform={'rotate('+i*30+' 150 150)'} d="M150 2l5 13-5 12-5-12z" fill="#190c11" stroke={currentAura.secondaryHex} opacity=".7"/>)}
          </svg>
          {hitTrigger>0 && <div key={hitTrigger} className="dragon-ripple" style={{color:currentAura.secondaryHex}}/>}
        </div>
        <EmberCanvas
          primaryHex={currentAura.primaryHex}
          secondaryHex={currentAura.secondaryHex}
          intensity={furyFull ? 2.4 : 1 + stage.stageIndex * 0.2}
        />

        <DragonArtwork
          stageIndex={stage.stageIndex}
          progressPct={stage.progressPct}
          aura={currentAura}
          hitTrigger={hitTrigger}
          furyFull={furyFull}
        />

        {/* Floating XP / Crit Popups */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {popups.map((popup) => (
            <div
              key={popup.id}
              className={`animate-float-xp font-mono-num absolute left-1/2 top-1/3 whitespace-nowrap text-base font-bold drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${
                popup.tone === 'crit'
                  ? 'text-[#FDE68A]'
                  : popup.tone === 'penalty'
                    ? 'text-[#FB7185]'
                    : popup.tone === 'duel'
                      ? 'text-[#38BDF8]'
                      : 'text-[#FFFFFF]'
              }`}
            >
              {popup.text}
            </div>
          ))}
        </div>

        <span className="pointer-events-none absolute bottom-2 right-2 rounded-lg bg-black/70 p-1 text-xs text-[#A89297]">
          Toca para avivar (+Furia)
        </span>
      </div>

      {/* Evolution & Fury Meters */}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#F4D9DC]">
              <Flame className="h-3.5 w-3.5 text-[#E62E3D]" aria-hidden="true" />
              Evolución del dragón
            </span>
            <span className="font-mono-num text-[#C8B7BA]">
              {stage.current} / {stage.needed} XP
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1C1215]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${stage.progressPct}%`,
                background: `linear-gradient(90deg, ${currentAura.primaryHex}, ${currentAura.secondaryHex})`,
              }}
            />
          </div>
          <p className="mt-1 text-xs text-[#9C8489]">
            Faltan <span className="font-mono-num text-[#E4CED1]">{stage.remaining} XP</span> para el Nivel {stage.level + 1}
          </p>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#F4D9DC]">
              <Zap className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
              {furyFull ? 'Furia lista · Próximo reto ×2' : 'Furia del dragón'}
            </span>
            <span className="font-mono-num text-[#F59E0B]">{Math.min(100, fury)}%</span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#1C1215]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D97706] to-[#FDE68A] transition-all duration-300"
              style={{ width: `${Math.min(100, fury)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-[#9C8489]">
            {furyFull
              ? '¡Llama al máximo! Tu siguiente victoria duplica los puntos.'
              : 'Gana retos rápido o toca al dragón para cargar el golpe crítico.'}
          </p>
        </div>
      </div>

      {/* Aura Selector */}
      <div className="mt-5 border-t border-[#28161A] pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[#D6C4C7]">
            <Sparkles className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
            Aura elemental
          </span>
          <span className="text-xs text-[#9C8489]">Desbloqueos permanentes por progreso total</span>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {DRAGON_AURAS.map((auraOption) => {
            const reqIdx = LEAGUES.findIndex((l) => l.id === auraOption.requiredLeague);
            const unlocked = leagueRankIndex >= reqIdx;
            const active = selectedAura === auraOption.id;
            return (
              <button
                key={auraOption.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectAura(auraOption.id)}
                title={unlocked ? auraOption.description : auraOption.description}
                className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'border-[#E62E3D] bg-[#2C1217] text-white'
                    : unlocked
                      ? 'border-[#331B20] bg-[#181012] text-[#D8C7CA] hover:border-[#6A2632] hover:text-white'
                      : 'cursor-not-allowed border-[#241418] bg-[#110B0D] text-[#6D5A5E]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: unlocked ? auraOption.primaryHex : '#4A3A3D' }}
                />
                <span className="truncate">{auraOption.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

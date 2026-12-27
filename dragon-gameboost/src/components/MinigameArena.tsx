import {Ready,useReady} from './Ready'
import { draw, durations, difficulty } from '../data/trivia';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Clock, Flame, Sparkles, Trophy, X, Zap } from 'lucide-react';
import {
  MEMORY_CRYSTALS,
  MINIGAME_META,
  REFLEX_SHAPES,
} from '../data/gameData';
import { MinigameId, MinigameMode, MinigameProgress } from '../types/game';
import { soundEngine } from '../utils/sound';

const iconRoot=import.meta.env.BASE_URL+'iconos/';
function rune(symbol:string){
  return <img alt={symbol} width="42" height="42" draggable={false} src={iconRoot+'runas/'+REFLEX_SHAPES.indexOf(symbol)+'.svg'}/>;
}
interface MinigameArenaProps {
  playerKey: string;
  activeGame: MinigameId;
  mode: MinigameMode;
  progress: MinigameProgress;
  combo: number;
  onClose: () => void;
  onWin: (game: MinigameId, mode: MinigameMode, speedBonus: number, reactionMs: number) => void;
  onFail: (game: MinigameId, reason: string) => void;
  onOpenRules: (game: MinigameId) => void;
}

function shuffleArr<T>(arr: T[]): T[] {
  return arr
    .map((item) => ({ item, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map((entry) => entry.item);
}

export function MinigameArena({
  playerKey,
  activeGame,
  mode,
  progress,
  combo,
  onClose,
  onWin,
  onFail,
  onOpenRules,
}: MinigameArenaProps) {
  const [roundNonce, setRoundNonce] = useState(0);
  const [arcadeRound, setArcadeRound] = useState(1);
  const [feedback, setFeedback] = useState<{ type: 'win' | 'fail'; text: string } | null>(null);

  // Quiz 50/50 lifeline
  const [eliminatedOpts, setEliminatedOpts] = useState<number[]>([]);
  const [lifelineUsed, setLifelineUsed] = useState(false);



  // Simon Crystal Memory
  const [memoryPhase, setMemoryPhase] = useState<'watch' | 'play'>('watch');
  const [litCrystalId, setLitCrystalId] = useState<string | null>(null);
  const [memoryInputIndex, setMemoryInputIndex] = useState(0);

  // Reflex multi-target hunt
  const [reflexFoundPositions, setReflexFoundPositions] = useState<number[]>([]);
  const [reflexHits, setReflexHits] = useState(0);

  // Shared countdown
  const [timeLeftMs, setTimeLeftMs] = useState(10000);
  const [totalTimeMs, setTotalTimeMs] = useState(10000);
  const roundStartRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);
  const memoryTimersRef = useRef<number[]>([]);

  const level = mode === 'daily' ? Math.min(7, progress.dailyLevel) : arcadeRound;
  const dailyDone = mode === 'daily' && progress.dailyLevel > 7;
  const meta = MINIGAME_META[activeGame];

  const tier = level <= 2 ? 0 : level <= 5 ? 1 : 2;
  const [quizData,setQuizData] = useState<ReturnType<typeof draw>|null>(null);
  const quizRound = useRef(-1);
  useEffect(() => {
    if (activeGame !== 'quiz' || dailyDone || feedback || quizRound.current === roundNonce) return;
    quizRound.current = roundNonce;
    setQuizData(draw(playerKey,tier));
  }, [playerKey,activeGame,tier,roundNonce,feedback,dailyDone]);

  const memorySequence = useMemo(() => {
    const seqLen = Math.min(5, 2 + Math.floor((level - 1) / 2));
    const crystalPoolCount = Math.min(4, 3 + Math.floor((level - 1) / 4));
    const pool = MEMORY_CRYSTALS.slice(0, crystalPoolCount);
    return Array.from({ length: seqLen }, () => pool[Math.floor(Math.random() * pool.length)]);
  }, [level, roundNonce]);

  const reflexTarget = useMemo(() => {
    return REFLEX_SHAPES[(level + roundNonce + Math.floor(Math.random() * REFLEX_SHAPES.length)) % REFLEX_SHAPES.length];
  }, [level, roundNonce]);

  const reflexRequiredHits = level >= 4 || mode === 'arcade' ? 3 : 2;

  const reflexGrid = useMemo(() => {
    const count = 9;
    const list: string[] = Array.from({ length: reflexRequiredHits }, () => reflexTarget);
    while (list.length < count) {
      const pick = REFLEX_SHAPES[Math.floor(Math.random() * REFLEX_SHAPES.length)];
      if (pick !== reflexTarget) list.push(pick);
    }
    return shuffleArr(list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reflexTarget, level, reflexRequiredHits, roundNonce]);

  const clearAllTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    memoryTimersRef.current.forEach((id) => window.clearTimeout(id));
    memoryTimersRef.current = [];
  }, []);

  const triggerFailure = useCallback(
    (reason: string) => {
      clearAllTimers();
      setFeedback({ type: 'fail', text: reason });
      onFail(activeGame, reason);
    },
    [activeGame, clearAllTimers, onFail]
  );

  const prep=useReady(activeGame+'-'+roundNonce+'-'+level,!feedback&&!dailyDone)
  // Initialize round lifecycle
  useEffect(() => {
    clearAllTimers();
    if (dailyDone || feedback || prep) return;

    roundStartRef.current = Date.now();
    setEliminatedOpts([]);
    setLifelineUsed(false);
    setReflexHits(0);
    setReflexFoundPositions([]);
    setMemoryInputIndex(0);

    if (activeGame === 'memory') {
      setMemoryPhase('watch');
      setLitCrystalId(null);

      const stepGapMs = 900;
      const litDurationMs = 650;

      memorySequence.forEach((crystal, idx) => {
        const startAt = 400 + idx * stepGapMs;
        const onId = window.setTimeout(() => {
          setLitCrystalId(crystal.id);
          soundEngine.playTone(crystal.noteHz, 0.24, 'triangle', 0.065);
        }, startAt);
        const offId = window.setTimeout(() => {
          setLitCrystalId(null);
        }, startAt + litDurationMs);
        memoryTimersRef.current.push(onId, offId);
      });

      const playStartId = window.setTimeout(() => {
        setMemoryPhase('play');
        roundStartRef.current = Date.now();
      }, 450 + memorySequence.length * stepGapMs);
      memoryTimersRef.current.push(playStartId);

      return () => clearAllTimers();
    }

    const hasTimer =
      activeGame === 'quiz' ||
      activeGame === 'reflex';

    if (hasTimer) {
      const limitMs =
        activeGame === 'reflex'
          ? Math.max(5500, 10000 - level * 500)
          : durations[tier];
      setTotalTimeMs(limitMs);
      setTimeLeftMs(limitMs);
      timerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - roundStartRef.current;
        const left = Math.max(0, limitMs - elapsed);
        setTimeLeftMs(left);
        if (left <= 0) {
          triggerFailure('Se agotó el tiempo. ¡Intenta responder más rápido!');
        }
      }, 80);
    }

    return () => clearAllTimers();
  }, [
    activeGame,
    mode,
    level,
    dailyDone,
    feedback,
    roundNonce,
    memorySequence,
    prep,
    clearAllTimers,
    triggerFailure,
  ]);

  const handleSuccess = (extraBonus = 0) => {
    clearAllTimers();
    const reactionMs = Math.max(250, Date.now() - roundStartRef.current);
    const speedBonus = reactionMs < 3000 ? 15 : reactionMs < 5500 ? 8 : 0;
    const totalBonus = speedBonus + extraBonus;
    onWin(activeGame, 'daily', totalBonus, reactionMs);

    if (mode === 'daily' && level >= 7) {
      setFeedback({
        type: 'win',
        text: '¡Campaña diaria completada! Vuelve mañana para nuevos retos.',
      });
      return;
    }

    setFeedback({
      type: 'win',
      text: `Completado en ${(reactionMs / 1000).toFixed(2)} s${totalBonus > 0 ? ` · +${totalBonus} XP bonus` : ''}`,
    });

    window.setTimeout(() => {
      setFeedback(null);
      if (mode === 'arcade') {
        setArcadeRound((r) => r + 1);
      }
      setRoundNonce((n) => n + 1);
    }, 900);
  };

  const handleQuizLifeline = () => {
    if (!quizData || quizData.options.length !== 4 || lifelineUsed) return;
    const wrongIndices = [0, 1, 2, 3].filter((i) => i !== quizData.correct);
    const toRemove = shuffleArr(wrongIndices).slice(0, 2);
    setEliminatedOpts(toRemove);
    setLifelineUsed(true);
    soundEngine.playTone(720, 0.12, 'triangle');
  };

  const handleCrystalTap = (crystal: (typeof MEMORY_CRYSTALS)[number]) => {
    if (memoryPhase !== 'play' || feedback) return;
    soundEngine.playTone(crystal.noteHz, 0.2, 'triangle', 0.07);
    setLitCrystalId(crystal.id);
    window.setTimeout(() => setLitCrystalId((cur) => (cur === crystal.id ? null : cur)), 200);

    const expected = memorySequence[memoryInputIndex];
    if (crystal.id !== expected.id) {
      triggerFailure(`Tocaste ${crystal.name}, pero correspondía ${expected.name}.`);
      return;
    }

    const nextIdx = memoryInputIndex + 1;
    setMemoryInputIndex(nextIdx);
    if (nextIdx >= memorySequence.length) {
      handleSuccess(memorySequence.length * 2);
    }
  };

  const handleReflexTap = (symbol: string, index: number) => {
    if (feedback || reflexFoundPositions.includes(index)) return;
    if (symbol !== reflexTarget) {
      triggerFailure(`Tocaste ${symbol} en lugar de ${reflexTarget}.`);
      return;
    }
    const nextFoundPositions = [...reflexFoundPositions, index];
    const nextHits = nextFoundPositions.length;
    setReflexFoundPositions(nextFoundPositions);
    setReflexHits(nextHits);
    soundEngine.playTone(680 + nextHits * 110, 0.1, 'triangle', 0.06);
    if (nextHits >= reflexRequiredHits) {
      handleSuccess(reflexRequiredHits * 3);
    }
  };

  if (dailyDone) {
    return (
      <div className="mt-4 rounded-xl border border-[#4D2028] bg-[#160D10] p-5 text-center">
        <Trophy className="mx-auto h-8 w-8 text-[#F59E0B]" aria-hidden="true" />
        <h4 className="font-display mt-2 text-lg font-bold text-white">
          Campaña diaria completada
        </h4>
        <p className="mt-1 text-sm text-[#C8B7BA]">
          Superaste los 7 niveles de {meta.title} hoy. Vuelve mañana para nuevos retos.
        </p>
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#3E1F25] bg-[#1E1215] px-4 py-2 text-xs font-semibold text-[#E8D8DB] hover:border-[#782E3B]"
          >
            Cerrar panel
          </button>
        </div>
      </div>
    );
  }

  const showTimerBar =
    !feedback &&
    (activeGame === 'quiz' ||
      activeGame === 'reflex');

  return (
    <div className="mt-4 rounded-xl border border-[#5B212C] bg-[#150C0F] p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 border-b border-[#2C171B] pb-3">
        <div>
          <div className="text-xs text-[#B89FA4]">
            {`Campaña · Nivel ${level} de 7`}
            {' · '}Combo ×{(1 + Math.min(combo, 6) * 0.25).toFixed(2)}
            {progress.fastestMs ? ` · Récord ${(progress.fastestMs / 1000).toFixed(2)} s` : ''}
          </div>
          <h4 className="font-display text-lg font-bold text-white">{meta.title}</h4>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenRules(activeGame)}
            aria-label="Ver instrucciones"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1F1215] text-[#E6CED2] hover:border-[#E62E3D] hover:text-white"
          >
            <BookOpen className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              clearAllTimers();
              onClose();
            }}
            aria-label="Cerrar reto"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1F1215] text-[#E6CED2] hover:border-[#E62E3D] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <Ready seconds={prep}/>
      {!prep && showTimerBar && (
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 text-[#C8B7BA]">
              <Clock className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
              Tiempo restante
            </span>
            <span className="font-mono-num font-bold text-[#FDE68A]">
              {(timeLeftMs / 1000).toFixed(1)} s
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[#241317]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#E62E3D] to-[#F59E0B] transition-[width] duration-75"
              style={{ width: `${Math.max(0, (timeLeftMs / totalTimeMs) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {feedback ? (
        <div className="py-6 text-center">
          <div
            className={`font-display text-lg font-bold ${
              feedback.type === 'win' ? 'text-[#34D399]' : 'text-[#FB7185]'
            }`}
          >
            {feedback.type === 'win' ? '¡Nivel superado!' : 'Intento fallido'}
          </div>
          <p className="mt-1 text-sm text-[#E0CFD2]">{feedback.text}</p>
          {feedback.type === 'fail' && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setRoundNonce((n) => n + 1);
              }}
              className="mt-4 rounded-lg bg-[#E62E3D] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"
            >
              Reintentar ahora
            </button>
          )}
        </div>
      ) : (
        <div inert={!!prep} className="mt-4">
          {/* 1. QUIZ RELAMPAGO */}
          {activeGame === 'quiz' && quizData && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F59E0B]">
                  {quizData.category} · {difficulty[tier]} · {quizData.kind}
                </span>
                {quizData.options.length === 4 && <button
                  type="button"
                  disabled={lifelineUsed}
                  onClick={handleQuizLifeline}
                  className="flex items-center gap-1.5 rounded-lg border border-[#5B3B1A] bg-[#24180B] px-3 py-1 text-xs font-semibold text-[#FDE68A] hover:border-[#F59E0B] disabled:opacity-40"
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  {lifelineUsed ? '50/50 usado' : 'Comodín 50/50'}
                </button>}
              </div>
              <p className="text-base font-semibold text-[#FFF4F4]">{quizData.prompt}</p>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {quizData.options.map((opt, idx) => {
                  const isRemoved = eliminatedOpts.includes(idx);
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={isRemoved}
                      onClick={() =>
                        idx === quizData.correct
                          ? handleSuccess()
                          : triggerFailure('Respuesta incorrecta. ¡Prueba otra vez!')
                      }
                      className={`min-h-[48px] rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                        isRemoved
                          ? 'cursor-not-allowed border-[#251518] bg-[#10090B] text-[#4C3A3E] line-through'
                          : 'border-[#472028] bg-[#211116] text-white hover:border-[#E62E3D] hover:bg-[#32151D]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. MEMORIA DE CRISTALES (Interactive Simon Pads) */}
          {activeGame === 'memory' && (
            <div>
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#FDE68A]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {memoryPhase === 'watch'
                    ? 'Observa la secuencia luminosa…'
                    : '¡Tu turno! Toca los cristales en orden'}
                </span>
                <span className="font-mono-num font-bold text-[#DFCED1]">
                  {memoryInputIndex} / {memorySequence.length}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {MEMORY_CRYSTALS.slice(0, Math.min(4, 3 + Math.floor((level - 1) / 4))).map(
                  (crystal) => {
                    const isLit = litCrystalId === crystal.id;
                    return (
                      <button
                        key={crystal.id}
                        type="button"
                        disabled={memoryPhase === 'watch'}
                        onClick={() => handleCrystalTap(crystal)}
                        className={`flex min-h-[72px] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 transition-all duration-150 ${
                          isLit
                            ? 'scale-[1.03] border-white shadow-[0_0_24px_rgba(255,255,255,0.45)]'
                            : 'border-[#3A2026] bg-[#180E11] hover:border-[#6A2B37]'
                        } ${memoryPhase === 'watch' ? 'cursor-default' : 'cursor-pointer active:scale-95'}`}
                        style={{
                          backgroundColor: isLit ? crystal.hex : undefined,
                          boxShadow: isLit ? `0 0 28px ${crystal.hex}` : undefined,
                        }}
                      >
                        <img width="34" height="34" alt="" src={iconRoot+'cristales/'+crystal.id+'.svg'}/>
                        <span
                          className={`text-xs font-bold ${
                            isLit ? 'text-[#080607]' : 'text-white'
                          }`}
                        >
                          {crystal.name}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* 4. CAZA DE RUNAS (Multi-target Moving Reflex Hunt) */}
          {activeGame === 'reflex' && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#472028] bg-[#1F1014] px-4 py-3">
                <div className="flex items-center gap-2">
                  <Flame className="h-4 w-4 text-[#E62E3D]" aria-hidden="true" />
                  <span className="text-sm font-medium text-[#E0CFD2]">Toca la runa:</span>
                  <span className="text-4xl font-bold text-[#FDE68A]">{rune(reflexTarget)}</span>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#34D399]">
                  Aciertos: {reflexHits} / {reflexRequiredHits}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {reflexGrid.map((symbol, idx) => (
                  <button
                    key={`${symbol}-${idx}`}
                    type="button"
                                         disabled={reflexFoundPositions.includes(idx)}
                     onClick={() => handleReflexTap(symbol, idx)}
                                         className={`flex min-h-[68px] items-center justify-center rounded-xl border text-4xl font-bold transition-transform ${reflexFoundPositions.includes(idx) ? 'border-[#34D399] bg-[#064E3B] text-[#D1FAE5] cursor-default' : 'border-[#472028] bg-[#211116] text-white hover:border-[#E62E3D] hover:bg-[#32151D] active:scale-95'}`}
                  >
                    {rune(symbol)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

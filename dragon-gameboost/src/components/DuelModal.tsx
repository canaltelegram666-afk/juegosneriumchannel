import {Ready,useReady} from './Ready'
import { useEffect, useRef, useState } from 'react';
import { Swords, Trophy, X } from 'lucide-react';
import { draw, durations, difficulty } from '../data/trivia';
import { DuelSettlement, RivalPlayer } from '../types/game';
import { soundEngine } from '../utils/sound';

interface DuelModalProps {
  playerKey: string;
  rival: RivalPlayer | null;
  playerName: string;
  onClose: () => void;
  onDuelFinished: (rival: RivalPlayer, won: boolean, duelId: string) => Promise<DuelSettlement>;
}

export function DuelModal({ playerKey, rival, playerName, onClose, onDuelFinished }: DuelModalProps) {
  const [round, setRound] = useState(1); // 1..3
  const [playerWins, setPlayerWins] = useState(0);
  const [rivalWins, setRivalWins] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'round_result' | 'settling' | 'settlement_error' | 'finished'>('ready');
  const [roundMessage, setRoundMessage] = useState('');
  const [timeLeftMs, setTimeLeftMs] = useState(8000);
  const [settlement, setSettlement] = useState<DuelSettlement | null>(null);
  const [settlementError, setSettlementError] = useState('');
  const duelIdRef = useRef('');
  const submittingRef = useRef(false);
  const startRef = useRef(Date.now());

  const [question,setQuestion] = useState<ReturnType<typeof draw>|null>(null);
  const topics = useRef<string[]>([]);
  const limit = durations[round-1];

  useEffect(() => {
    if (!rival) return;
    topics.current = [];
    setQuestion(null);
    setRound(1);
    setPlayerWins(0);
    setRivalWins(0);
    setPhase('ready');
    setRoundMessage('');
    setSettlement(null);
    setSettlementError('');
    duelIdRef.current = '';
    submittingRef.current = false;
  }, [rival]);

  const prep=useReady('duel'+round,phase==='playing')
  useEffect(() => {
    if (phase !== 'playing') return;
    startRef.current = Date.now();
    if (topics.current.length < round) {
      const current = draw(playerKey,round-1,topics.current);
      topics.current.push(current.category);
      setQuestion(current);
    }
    setTimeLeftMs(limit);
    if(prep)return;
    const id = window.setInterval(() => {
      const left = Math.max(0, limit - (Date.now() - startRef.current));
      setTimeLeftMs(left);
      if (left <= 0) {
        window.clearInterval(id);
        resolveRound(false, limit);
      }
    }, 80);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, round,prep]);

  if (!rival) return null;

  const submitDuelResult = async (finalWon: boolean) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    if (!duelIdRef.current) {
      duelIdRef.current = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => { const random = Math.random() * 16 | 0; return (char === 'x' ? random : (random & 0x3 | 0x8)).toString(16); });
    }
    setPhase('settling');
    try {
      const result = await onDuelFinished(rival, finalWon, duelIdRef.current);
      setSettlement(result);
      setPhase('finished');
    } catch (error) {
      submittingRef.current = false;
      setSettlementError(error instanceof Error ? error.message : 'No se pudo registrar el duelo.');
      setPhase('settlement_error');
    }
  };

  // Rival difficulty scales mildly with rival points
  const rivalTargetMs = Math.max(1900, limit * 0.8 - Math.min(2000, Math.round(rival.points * 0.6)));

  const resolveRound = (playerCorrect: boolean, reactionMs: number) => {
    const rivalCorrect = Math.random() < 0.78;
    const playerWonRound =
      playerCorrect && (!rivalCorrect || reactionMs <= rivalTargetMs);

    const nextPlayer = playerWonRound ? playerWins + 1 : playerWins;
    const nextRival = playerWonRound ? rivalWins : rivalWins + 1;
    setPlayerWins(nextPlayer);
    setRivalWins(nextRival);

    if (playerWonRound) {
      soundEngine.playSuccess();
      setRoundMessage(
        rivalCorrect
          ? `¡Más rápido! ${(reactionMs / 1000).toFixed(2)} s frente a ${(rivalTargetMs / 1000).toFixed(2)} s de ${rival.displayName}.`
          : `¡Ganaste la ronda! ${rival.displayName} falló su respuesta.`
      );
    } else {
      soundEngine.playError();
      setRoundMessage(
        playerCorrect
          ? `${rival.displayName} respondió en ${(rivalTargetMs / 1000).toFixed(2)} s y se llevó la ronda.`
          : `Fallaste la ronda. ${rival.displayName} suma el punto.`
      );
    }

    if (nextPlayer >= 2 || nextRival >= 2 || round >= 3) {
      const finalWon = nextPlayer > nextRival;
      if (finalWon) soundEngine.playCritical();
      void submitDuelResult(finalWon);
    } else {
      setPhase('round_result');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duel-title"
    >
      <div className="max-h-[95dvh] overflow-y-auto w-full max-w-lg rounded-2xl border border-[#6E2634] bg-[#120B0D] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#2C171B] pb-3">
          <div>
            <span className="text-xs font-semibold text-[#F59E0B]">
              Duelo directo · Al mejor de 3 rondas
            </span>
            <h2 id="duel-title" className="font-display mt-0.5 text-xl font-bold text-white">
              {playerName} vs {rival.displayName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar duelo"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1E1115] text-[#D9C4C8] hover:border-[#E62E3D] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scoreboard */}
        <div className="mt-4 grid grid-cols-3 items-center rounded-xl border border-[#341A20] bg-[#190F12] px-4 py-3 text-center">
          <div>
            <div className="truncate text-xs text-[#C8B7BA]">{playerName}</div>
            <div className="font-mono-num text-2xl font-bold text-[#34D399]">{playerWins}</div>
          </div>
          <div className="flex flex-col items-center">
            <Swords className="h-5 w-5 text-[#E62E3D]" aria-hidden="true" />
            <span className="font-mono-num mt-1 text-xs text-[#B89FA4]">Ronda {round}/3</span>
          </div>
          <div>
            <div className="truncate text-xs text-[#C8B7BA]">{rival.displayName}</div>
            <div className="font-mono-num text-2xl font-bold text-[#FB7185]">{rivalWins}</div>
          </div>
        </div>

        {phase === 'ready' && (
          <div className="mt-5 text-center">
            <p className="text-sm text-[#DED0D3]">
              Responde con precisión y más rápido que <strong className="text-white">{rival.displayName}</strong>{' '}
              ({rival.points} XP) para llevarte la victoria y escalar posiciones.
            </p>
            <div className="mt-4 rounded-xl border border-[#5B3820] bg-[#21150F] p-3 text-left">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#FDE68A]">Reglas y puntuación del duelo</h3>
              <p className="mt-2 text-xs leading-relaxed text-[#F5E7D5]"><strong className="text-[#34D399]"><img className="inline h-5 w-5" alt="" src={import.meta.env.BASE_URL+"iconos/1f3c6.svg"}/> Victoria:</strong> tú ganas +85 XP y el 2 % de los XP actuales del rival; el rival pierde 15 XP.</p>
              <p className="mt-2 text-xs leading-relaxed text-[#F5E7D5]"><strong className="text-[#F87171]"><img className="inline h-5 w-5" alt="" src={import.meta.env.BASE_URL+"iconos/1f480.svg"}/> Derrota:</strong> tú pierdes 15 XP; el rival gana +85 XP y el 2 % de tus XP actuales.</p>
              <p className="mt-2 text-[11px] text-[#C8B7BA]">El 2 % se calcula sobre los puntos del jugador que pierde. Nadie puede bajar de 0 XP; si tiene menos de 15, solo pierde lo que le quede.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTone(640, 0.14, 'triangle');
                setPhase('playing');
              }}
              className="mt-5 w-full rounded-xl bg-[#E62E3D] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#F43F5E]"
            >
              Aceptar reglas e iniciar duelo
            </button>
          </div>
        )}

        {phase === 'playing' && question && (
          <div className="mt-4">
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="text-[#C8B7BA]">
                {question.category} · {difficulty[round-1]} · {question.kind}
              </span>
              <span className="font-mono-num font-bold text-[#FDE68A]">
                {(timeLeftMs / 1000).toFixed(1)} s
              </span>
            </div>

              <div>
                <Ready seconds={prep}/><p className="text-sm font-semibold text-white">{question.prompt}</p>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {question.options.map((opt, idx) => (
                    <button
                      key={opt} disabled={!!prep}
                      type="button"
                      onClick={() =>
                        resolveRound(idx === question.correct, Date.now() - startRef.current)
                      }
                      className="min-h-[46px] rounded-xl border border-[#472028] bg-[#211116] px-3 py-2 text-left text-sm font-semibold text-white hover:border-[#E62E3D]"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
          </div>
        )}

        {phase === 'round_result' && (
          <div className="mt-5 text-center">
            <p className="text-sm text-[#EFE3E5]">{roundMessage}</p>
            <button
              type="button"
              onClick={() => {
                setQuestion(null);
                setRound((r) => r + 1);
                setPhase('playing');
              }}
              className="mt-4 w-full rounded-xl bg-[#E62E3D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#F43F5E]"
            >
              Siguiente ronda ({round + 1}/3)
            </button>
          </div>
        )}

        {phase === 'settling' && (
          <div className="mt-6 rounded-xl border border-[#3C2630] bg-[#1A1014] p-5 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-[#5B303A] border-t-[#F59E0B]" />
            <p className="mt-3 text-sm font-semibold text-white">Registrando el resultado y actualizando los puntos...</p>
          </div>
        )}

        {phase === 'settlement_error' && (
          <div className="mt-5 rounded-xl border border-[#6B2932] bg-[#241015] p-4 text-center">
            <p className="text-sm font-semibold text-[#FCA5A5]">No se ha podido registrar el duelo</p>
            <p className="mt-2 text-xs text-[#E8C9CE]">{settlementError}</p>
            <button type="button" onClick={() => void submitDuelResult(playerWins > rivalWins)} className="mt-4 w-full rounded-xl bg-[#E62E3D] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#F43F5E]">Reintentar registro</button>
          </div>
        )}

        {phase === 'finished' && settlement && (
          <div className="mt-5 text-center">
            <Trophy
              className={settlement.playerWon ? "mx-auto h-9 w-9 text-[#F59E0B]" : "mx-auto h-9 w-9 text-[#9C8489]"}
              aria-hidden="true"
            />
            <h3 className="font-display mt-2 text-xl font-bold text-white">
              {settlement.playerWon ? '¡Victoria en el duelo!' : 'Derrota en el duelo'}
            </h3>
            <p className="mt-1 text-sm text-[#DED0D3]">{roundMessage}</p>
            <div className="mt-3 rounded-xl border border-[#341A20] bg-[#190F12] p-3 text-sm">
              <p className="font-semibold text-white">Tu resultado: <span className={settlement.playerDelta >= 0 ? "text-[#34D399]" : "text-[#F87171]"}>{settlement.playerDelta > 0 ? "+" : ""}{settlement.playerDelta} XP</span></p>
              <p className="mt-1 text-xs text-[#C8B7BA]">{rival.displayName}: <span className={settlement.rivalDelta >= 0 ? "text-[#34D399]" : "text-[#F87171]"}>{settlement.rivalDelta > 0 ? "+" : ""}{settlement.rivalDelta} XP</span></p>
            </div>
            <button type="button" onClick={onClose} className="mt-4 w-full rounded-xl border border-[#4D222B] bg-[#221216] px-5 py-2.5 text-sm font-bold text-white hover:border-[#E62E3D]">Volver a la clasificación</button>
          </div>
        )}
      </div>
    </div>
  );
}

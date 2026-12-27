import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Swords, Trophy } from 'lucide-react';
import { getLeagueForXp, getNextLeague } from '../data/gameData';
import { AvatarFrameId, AvatarIconId, DuelHistoryEntry, LeaderboardFilter, RivalPlayer } from '../types/game';
import { AvatarBadge } from './AvatarBadge';

interface LeaderboardPanelProps {
  rivals: RivalPlayer[];
  playerName: string;
  playerUsername: string;
  playerAvatarIcon: AvatarIconId;
  playerAvatarFrame: AvatarFrameId;
  playerPhotoDataUrl: string | null;
  playerPoints: number;
  playerWeekly: number;
  playerStreak: number;
  playerDuelsWon: number;
  playerBestCombo: number;
  duelHistory: DuelHistoryEntry[];
  duelHistoryLoading: boolean;
  onRefreshDuelHistory: () => void;
  onChallengeRival: (rival: RivalPlayer) => void;
}

export function LeaderboardPanel({
  rivals,
  playerName,
  playerUsername,
  playerAvatarIcon,
  playerAvatarFrame,
  playerPhotoDataUrl,
  playerPoints,
  playerWeekly,
  playerStreak,
  playerDuelsWon,
  playerBestCombo,
  duelHistory,
  duelHistoryLoading,
  onRefreshDuelHistory,
  onChallengeRival,
}: LeaderboardPanelProps) {
  const [filter, setFilter] = useState<LeaderboardFilter>('global');
  const [page, setPage] = useState(0);
  const pageSize = 5;

  const rankedList = useMemo(() => {
    const playerEntry: RivalPlayer = {
      id: 'player-self',
      username: playerUsername,
      displayName: playerName,
      points: playerPoints,
      weeklyPoints: playerWeekly,
      streak: playerStreak,
      duelsWon: playerDuelsWon,
      bestCombo: playerBestCombo,
      aura: 'crimson',
      avatarIcon: playerAvatarIcon,
      avatarFrame: playerAvatarFrame,
      isPlayer: true,
    };

    const normalizeUsername = (value: string) => value.trim().replace(/^@/, '').toLowerCase();
    const playerKey = normalizeUsername(playerUsername || '');
    const rivalsByUsername = new Map<string, RivalPlayer>();
    const rivalsWithoutUsername: RivalPlayer[] = [];
    rivals.forEach((rival) => {
      const key = normalizeUsername(rival.username || '');
      if (!key) { rivalsWithoutUsername.push(rival); return; }
      const existing = rivalsByUsername.get(key);
      if (!existing) { rivalsByUsername.set(key, rival); return; }
      const preferred = rival.points > existing.points ? rival : existing;
      rivalsByUsername.set(key, {
        ...preferred,
        points: Math.max(existing.points, rival.points),
        weeklyPoints: Math.max(existing.weeklyPoints, rival.weeklyPoints),
        streak: Math.max(existing.streak, rival.streak),
        duelsWon: Math.max(existing.duelsWon, rival.duelsWon),
        bestCombo: Math.max(existing.bestCombo, rival.bestCombo),
      });
    });
    const uniqueRivals = [...rivalsByUsername.values(), ...rivalsWithoutUsername];
    const existingPlayer = playerKey ? uniqueRivals.find((rival) => normalizeUsername(rival.username || '') === playerKey) : undefined;
    const all = [
      ...uniqueRivals.filter((rival) => !playerKey || normalizeUsername(rival.username || '') !== playerKey),
      {
        ...(existingPlayer || {}),
        ...playerEntry,
        points: Math.max(existingPlayer?.points || 0, playerEntry.points),
        weeklyPoints: Math.max(existingPlayer?.weeklyPoints || 0, playerEntry.weeklyPoints),
        streak: Math.max(existingPlayer?.streak || 0, playerEntry.streak),
        duelsWon: Math.max(existingPlayer?.duelsWon || 0, playerEntry.duelsWon),
        bestCombo: Math.max(existingPlayer?.bestCombo || 0, playerEntry.bestCombo),
      },
    ];
    all.sort((a, b) => {
      if (filter === 'weekly') return b.weeklyPoints - a.weeklyPoints || b.points - a.points;
      if (filter === 'streak') return b.streak - a.streak || b.duelsWon - a.duelsWon;
      return b.points - a.points;
    });
    return all;
  }, [
    rivals,
    playerName,
    playerUsername,
    playerAvatarIcon,
    playerAvatarFrame,
    playerPoints,
    playerWeekly,
    playerStreak,
    playerDuelsWon,
    playerBestCombo,
    filter,
  ]);

  const playerIndex = rankedList.findIndex((r) => r.isPlayer);
  const rivalAbove = playerIndex > 0 ? rankedList[playerIndex - 1] : null;
  const totalPages = Math.max(1, Math.ceil(rankedList.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = rankedList.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const currentLeague = getLeagueForXp(playerWeekly);
  const nextLeague = getNextLeague(playerWeekly);

  const gapToAbove = rivalAbove
    ? filter === 'weekly'
      ? Math.max(1, rivalAbove.weeklyPoints - playerWeekly + 1)
      : filter === 'streak'
        ? Math.max(1, rivalAbove.streak - playerStreak + 1)
        : Math.max(1, rivalAbove.points - playerPoints + 1)
    : 0;

  return (
    <section
      id="clasificacion"
      className="flex h-full flex-col justify-between rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6"
    >
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-[#F59E0B]" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white">{filter === "duels" ? "Duelos de esta semana" : "Clasificación en vivo"}</h2>
          </div>
          {filter !== "duels" && (
            <span className="font-mono-num text-xs font-semibold text-[#C8B7BA]">
              Tu puesto: #{playerIndex + 1} de {rankedList.length}
            </span>
          )}
        </div>

{filter !== 'duels' && (
        <div className="mt-3 rounded-xl border border-[#351B20] bg-[#180F12] px-3.5 py-2.5">
          {rivalAbove ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#DFCED1]">
                A{' '}
                <span className="font-mono-num font-bold text-[#FDE68A]">
                  {gapToAbove} {filter === 'streak' ? 'días de racha' : 'XP'}
                </span>{' '}
                de superar a <strong className="text-white">{rivalAbove.displayName}</strong>
              </p>
              <button
                type="button"
                disabled={!!rivalAbove.duelsPaused}
                onClick={() => onChallengeRival(rivalAbove)}
                title={rivalAbove.duelsPaused ? "No recibe desafíos" : "Desafiar"}
                aria-label={rivalAbove.duelsPaused ? "Desafíos desactivados" : "Desafiar"}
                className={rivalAbove.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] hover:border-[#E62E3D] hover:bg-[#3A141C]"}
              >
                <Swords className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <p className="text-xs font-semibold text-[#FDE68A]">
              Lideras el ranking actual. Defiende tu primer puesto en duelos.
            </p>
          )}
        </div>
        )}

        <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-[#0A0708] p-1">
          {(
            [
              ['global', 'Global'],
              ['weekly', 'Semanal'],
              ['streak', 'Rachas'],
              ['duels', 'Duelos'],
            ] as Array<[LeaderboardFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                setPage(0);
                if (key === 'duels') onRefreshDuelHistory();
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === key
                  ? 'bg-[#2C1318] text-white'
                  : 'text-[#A89297] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-2">
          {filter === 'duels' && (
            <div className="space-y-2">
              <p className="text-[11px] text-[#A89297]">Registro semanal · se renueva cada lunes (UTC).</p>
              {duelHistoryLoading ? (
                <p className="py-6 text-center text-xs text-[#A89297]">Cargando duelos...</p>
              ) : duelHistory.length ? (
                <div className="max-h-[340px] overflow-auto rounded-xl border border-[#2D181D]">
                  <table className="w-full min-w-[430px] text-left text-xs">
                    <thead className="sticky top-0 bg-[#211217] text-[#C8B7BA]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Hora</th>
                        <th className="px-3 py-2 font-semibold">Ganador</th>
                        <th className="px-3 py-2 font-semibold">Perdedor</th>
                        <th className="px-3 py-2 font-semibold">XP (+ / −)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {duelHistory.map((duel) => (
                        <tr key={duel.id} className="border-t border-[#2D181D] text-[#E8DADD]">
                          <td className='whitespace-nowrap px-3 py-2 text-[#A89297]'>{new Date(duel.createdAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                          {duel.winnerXpAwarded===0?<td colSpan={2} className="px-3 py-2 text-amber-200">Empate · {duel.challengerDisplayName} y {duel.opponentDisplayName}</td>:<>
                          <td className="px-3 py-2 font-semibold text-[#34D399]">{duel.winnerDisplayName}</td>
                          <td className="px-3 py-2">{duel.loserDisplayName}</td></>}
                          <td className="whitespace-nowrap px-3 py-2 font-mono-num"><span className="text-[#34D399]">+{duel.winnerXpAwarded}</span><span className="text-[#A89297]"> / </span><span className="text-[#F87171]">−{duel.loserXpLost}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="rounded-xl border border-[#2D181D] bg-[#160F11] px-3 py-6 text-center text-xs text-[#A89297]">Todavía no hay duelos registrados esta semana.</p>
              )}
              <button type="button" onClick={onRefreshDuelHistory} disabled={duelHistoryLoading} className="w-full rounded-lg border border-[#3C1D24] bg-[#1A0F12] px-3 py-2 text-xs font-semibold text-[#D9C4C8] hover:border-[#E62E3D] disabled:opacity-50">Actualizar registro</button>
            </div>
          )}
          {filter !== 'duels' && visibleRows.map((entry, idx) => {
            const rank = safePage * pageSize + idx + 1;
            const league = getLeagueForXp(entry.weeklyPoints);
            const metricValue =
              filter === 'weekly'
                ? `${entry.weeklyPoints} XP`
                : filter === 'streak'
                  ? `${entry.streak} d`
                  : `${entry.points} XP`;

            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors ${
                  entry.isPlayer
                    ? 'border-[#E62E3D] bg-[#241015]'
                    : 'border-[#2D181D] bg-[#160F11]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={`font-mono-num w-6 shrink-0 text-sm font-bold ${
                      rank === 1
                        ? 'text-[#F59E0B]'
                        : rank === 2
                          ? 'text-[#E2E8F0]'
                          : rank === 3
                            ? 'text-[#FB923C]'
                            : 'text-[#9C8489]'
                    }`}
                  >
                    #{rank}
                  </span>
                  <AvatarBadge
                    iconId={entry.avatarIcon || 'dragon'}
                    frameId={entry.avatarFrame || 'iron'}
                    photoDataUrl={entry.isPlayer ? playerPhotoDataUrl : entry.avatarPhotoDataUrl || null}
                    alt={entry.displayName}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-white">
                      {entry.displayName} {entry.isPlayer ? '(Tú)' : ''}
                    </div>
                    <div className="truncate text-[11px] text-[#A89297]">
                      @{entry.username} · Liga {league.name}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono-num text-sm font-bold text-[#F5EFEF]">
                    {metricValue}
                  </span>
                  {entry.isPlayer ? (entry.duelsPaused ? <span title="Tus duelos están bloqueados" aria-label="Tus duelos están bloqueados" className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed"><Swords className="h-3.5 w-3.5" aria-hidden="true" /></span> : null) : (
                    <button
                      type="button"
                      disabled={!!entry.duelsPaused}
                      onClick={() => onChallengeRival(entry)}
                      title={`Desafiar a ${entry.displayName}`}
                      aria-label={`Desafiar a ${entry.displayName}`}
                      className={entry.duelsPaused ? "flex h-8 w-8 items-center justify-center rounded-lg border border-[#51464A] bg-[#292326] text-[#81777A] cursor-not-allowed" : "flex h-8 w-8 items-center justify-center rounded-lg border border-[#472028] bg-[#231216] text-[#E62E3D] transition-colors hover:border-[#E62E3D] hover:bg-[#3A141C] hover:text-[#F43F5E]"}
                    >
                      <Swords className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pagination + Next League */}
      <div className="mt-4 border-t border-[#28161A] pt-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs text-[#B89FA4]">
            {filter === 'duels' ? (
              <span className="text-[#B89FA4]">Registro semanal · reinicio automático cada lunes (UTC).</span>
            ) : nextLeague ? (
              <>
                Próxima liga: <strong className="text-white">{nextLeague.name}</strong> (
                <span className="font-mono-num">{nextLeague.minXp - playerWeekly} XP</span>)
              </>
            ) : (
              <span className="text-[#38BDF8]">Liga máxima alcanzada · {currentLeague.name}</span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={filter === 'duels' || safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              aria-label="Página anterior"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1A0F12] text-white disabled:opacity-35"
            >
              <ChevronUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={filter === 'duels' || safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              aria-label="Página siguiente"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#3C1D24] bg-[#1A0F12] text-white disabled:opacity-35"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

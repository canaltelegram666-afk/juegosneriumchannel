import { Calendar, CheckCircle2, Flame, Target } from 'lucide-react';
import {
  DAILY_MISSIONS,
  getTodayEvent,
  STREAK_CALENDAR_REWARDS,
} from '../data/gameData';
import { DailyMissionDef, DailyMissionProgress } from '../types/game';

interface DailyEngagementSectionProps {
  streakCycleDay: number; // 1..7
  streakClaimedToday: boolean;
  missions: DailyMissionProgress;
  onClaimStreakDay: () => void;
  onClaimMission: (mission: DailyMissionDef) => void;
}

export function DailyEngagementSection({
  streakCycleDay,
  streakClaimedToday,
  missions,
  onClaimStreakDay,
  onClaimMission,
}: DailyEngagementSectionProps) {
  const todayEvent = getTodayEvent();

  const getMetricValue = (metric: DailyMissionDef['metric']) => {
    switch (metric) {
      case 'minigames_won':
        return missions.minigamesWonToday;
      case 'duels_won':
        return missions.duelsWonToday;
      case 'actions_done':
        return missions.actionsDoneToday;
      case 'combo_reached':
        return missions.maxComboToday;
    }
  };

  return (
    <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* 7-Day Streak Calendar + Daily Rotating Event */}
      <div className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6 lg:col-span-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F59E0B]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{todayEvent.title} · {todayEvent.bonusLabel}</span>
            </div>
            <h2 className="font-display mt-1 text-lg font-bold text-white">
              Calendario de Racha (7 días)
            </h2>
          </div>

          <button
            type="button"
            disabled={streakClaimedToday}
            onClick={onClaimStreakDay}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
              streakClaimedToday
                ? 'cursor-default border border-[#2D1A1F] bg-[#150E10] text-[#7F6B6F]'
                : 'bg-[#E62E3D] text-white hover:bg-[#F43F5E]'
            }`}
          >
            {streakClaimedToday ? `Día ${streakCycleDay} reclamado` : `Reclamar Día ${streakCycleDay}`}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {STREAK_CALENDAR_REWARDS.map((item) => {
            const isPast = item.day < streakCycleDay;
            const isToday = item.day === streakCycleDay;
            const isClaimed = isPast || (isToday && streakClaimedToday);

            return (
              <div
                key={item.day}
                className={`flex flex-col justify-between rounded-xl border p-2.5 text-center ${
                  isToday && !streakClaimedToday
                    ? 'border-[#F59E0B] bg-[#24180B]'
                    : isClaimed
                      ? 'border-[#2D4A3E] bg-[#101A15]'
                      : 'border-[#2C181C] bg-[#150E10]'
                }`}
              >
                <div className="font-mono-num text-[11px] font-bold text-[#B89FA4]">
                  Día {item.day}
                </div>
                <div className="mt-1 text-xs font-bold text-white">{item.label}</div>
                <div className="mt-1.5 flex justify-center">
                  {isClaimed ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                  ) : (
                    <Calendar
                      className={`h-3.5 w-3.5 ${isToday ? 'text-[#F59E0B]' : 'text-[#6D5A5E]'}`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily Competitive Missions */}
      <div className="rounded-2xl border border-[#3E1B22] bg-[#110C0E] p-5 sm:p-6 lg:col-span-6">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#FF7A86]">
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Gana XP y tiradas extra</span>
            </div>
            <h2 className="font-display mt-1 text-lg font-bold text-white">
              Misiones de Hoy
            </h2>
          </div>
          <span className="font-mono-num text-xs text-[#B89FA4]">
            {missions.claimedIds.length} / {DAILY_MISSIONS.length}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {DAILY_MISSIONS.map((mission) => {
            const val = getMetricValue(mission.metric);
            const reached = val >= mission.target;
            const claimed = missions.claimedIds.includes(mission.id);
            const pct = Math.min(100, (val / mission.target) * 100);

            return (
              <div
                key={mission.id}
                className="flex flex-col justify-between rounded-xl border border-[#341A20] bg-[#160E11] p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{mission.title}</span>
                    <span className="font-mono-num text-[11px] font-semibold text-[#FDE68A]">
                      +{mission.rewardXp} XP
                      {mission.rewardSpins > 0 ? ` · +${mission.rewardSpins} tirada extra` : ''}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#241317]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#E62E3D] to-[#F59E0B] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] text-[#B89FA4]">
                    {Math.min(val, mission.target)} / {mission.target}
                  </span>
                  <button
                    type="button"
                    disabled={!reached || claimed}
                    onClick={() => onClaimMission(mission)}
                    className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors ${
                      claimed
                        ? 'cursor-default bg-[#18261E] text-[#34D399]'
                        : reached
                          ? 'bg-[#E62E3D] text-white hover:bg-[#F43F5E]'
                          : 'cursor-not-allowed bg-[#221417] text-[#6D5A5E]'
                    }`}
                  >
                    {claimed ? 'Reclamado' : reached ? 'Reclamar' : 'En curso'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

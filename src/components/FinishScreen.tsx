import React from 'react';
import { Award, Check, CheckCircle2, Globe, Home, Lock, RotateCcw, Sparkles, Trophy, Users, XCircle, Zap } from 'lucide-react';
import { getDifficultyConfig } from '../data/scienceQuestions';
import { FootballClub, RaceSummary } from '../types/game';
import { ClubBadge } from './ClubBadge';

interface FinishScreenProps {
  summary: RaceSummary;
  isBayernLocked?: boolean;
  isUnlockedClubEquipped?: boolean;
  isOnlineRoomHost?: boolean;
  onlineRoomCode?: string | null;
  onEquipUnlockedClub?: (club: FootballClub) => void;
  onPlayAgain: () => void;
  onMainMenu: () => void;
}

function formatFinishTime(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(2).padStart(5, '0');
  return `${mins}:${rem}`;
}

function formatOrdinal(pos: number): string {
  if (pos === 1) return '1ST';
  if (pos === 2) return '2ND';
  if (pos === 3) return '3RD';
  return `${pos}TH`;
}

export const FinishScreen: React.FC<FinishScreenProps> = ({
  summary,
  isBayernLocked = false,
  isUnlockedClubEquipped = false,
  isOnlineRoomHost = false,
  onlineRoomCode = null,
  onEquipUnlockedClub,
  onPlayAgain,
  onMainMenu,
}) => {
  const is2P = summary.playerMode === '2p' && Boolean(summary.p2Stats);
  const isOnline = summary.playerMode === 'online';
  const wonRace = summary.completed && summary.position === 1;

  if (is2P && summary.p2Stats) {
    const p2 = summary.p2Stats;
    const p1Won = summary.winnerSlot === 1;
    const p2Won = summary.winnerSlot === 2;
    const headline = !summary.completed
      ? summary.winnerSlot === 'tie'
        ? 'TIME EXPIRED — DEAD HEAT!'
        : p1Won
          ? 'TIME UP — PLAYER 1 LEADS!'
          : 'TIME UP — PLAYER 2 LEADS!'
      : summary.winnerSlot === 'tie'
        ? 'PHOTO FINISH — TIE!'
        : p1Won
          ? 'PLAYER 1 WINS!'
          : 'PLAYER 2 WINS!';

    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 sm:p-6">
        <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
          {/* Top Banner */}
          <div className="flex items-center justify-between border-b border-white/10 bg-emerald-950/45 px-6 py-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
                <Trophy className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <Users className="h-3.5 w-3.5" />
                  <span>
                    {summary.gameMode === 'speedboat' ? '1v1 Boat Only (No AI)' : '2-Player No AI'} ·{' '}
                    {summary.environment.name}
                    {summary.gameMode === 'speedboat'
                      ? ' · Speedboat 400 km/h'
                      : summary.gameMode === 'f1'
                        ? ' · Formula 1 GP'
                        : ''}{' '}
                    · Grade {summary.grade}
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold text-white">{headline}</h2>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Race Time</div>
              <div className="font-display font-mono-tabular text-2xl font-bold text-amber-400">
                {formatFinishTime(summary.finishTimeSeconds)}
              </div>
            </div>
          </div>

          <div className="space-y-4 p-6">
            {/* Side-by-Side Player Comparison */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Player 1 Card */}
              <div
                className={`rounded-xl border p-4 ${
                  p1Won
                    ? 'border-amber-400 bg-amber-500/12'
                    : 'border-white/10 bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubBadge club={summary.club} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-amber-300">
                        PLAYER 1 {p1Won ? '· WINNER' : ''}
                      </div>
                      <div className="truncate text-sm font-bold text-white">
                        {summary.club.name}
                      </div>
                    </div>
                  </div>
                  <span className="font-display text-lg font-bold text-white">
                    {formatOrdinal(summary.position)}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Top Speed</div>
                    <div className="font-mono-tabular font-bold text-white">
                      {Math.round(summary.topSpeedKmh)} km/h
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Boosts Used</div>
                    <div className="font-mono-tabular font-bold text-sky-300">
                      {summary.totalBoosts}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Quiz Score</div>
                    <div className="font-mono-tabular font-bold text-emerald-300">
                      {summary.correctAnswers} / {summary.correctAnswers + summary.incorrectAnswers}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Obstacles</div>
                    <div className="font-mono-tabular font-bold text-white">
                      {summary.obstaclesCleared} clr · {summary.obstaclesHit} hit
                    </div>
                  </div>
                </div>
              </div>

              {/* Player 2 Card */}
              <div
                className={`rounded-xl border p-4 ${
                  p2Won
                    ? 'border-sky-400 bg-sky-500/12'
                    : 'border-white/10 bg-slate-950/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubBadge club={p2.club} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-sky-300">
                        PLAYER 2 {p2Won ? '· WINNER' : ''}
                      </div>
                      <div className="truncate text-sm font-bold text-white">{p2.club.name}</div>
                    </div>
                  </div>
                  <span className="font-display text-lg font-bold text-white">
                    {formatOrdinal(p2.position)}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Top Speed</div>
                    <div className="font-mono-tabular font-bold text-white">
                      {Math.round(p2.topSpeedKmh)} km/h
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Boosts Used</div>
                    <div className="font-mono-tabular font-bold text-sky-300">{p2.totalBoosts}</div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Quiz Score</div>
                    <div className="font-mono-tabular font-bold text-emerald-300">
                      {p2.correctAnswers} / {p2.correctAnswers + p2.incorrectAnswers}
                    </div>
                  </div>
                  <div className="rounded-lg bg-slate-900/80 px-2.5 py-2">
                    <div className="text-[10px] text-slate-400">Obstacles</div>
                    <div className="font-mono-tabular font-bold text-white">
                      {p2.obstaclesCleared} clr · {p2.obstaclesHit} hit
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Standings */}
            {summary.standings.length > 0 && (
              <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3.5">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>
                    {summary.gameMode === 'speedboat'
                      ? 'Final 1v1 Boat Standings (No AI)'
                      : 'Final 2-Player Standings (No AI)'}
                  </span>
                  <span>Time / Gap</span>
                </div>
                <div className="space-y-1">
                  {summary.standings.map((r) => (
                    <div
                      key={r.id}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                        r.position === 1
                          ? 'bg-amber-500/20 font-bold text-amber-200'
                          : 'bg-slate-900/60 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular w-5 text-center font-bold text-amber-400">
                          {r.position}
                        </span>
                        <span
                          className="h-3.5 w-2 shrink-0 rounded-xs"
                          style={{ backgroundColor: r.primaryColor }}
                        />
                        <span className="truncate">{r.name}</span>
                        <span className="text-[10px] font-bold text-sky-300">
                          {r.playerSlot === 2 ? 'P2' : 'P1'}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-xs text-slate-300">
                        {r.position === 1 && r.finishTimeSeconds !== null
                          ? formatFinishTime(r.finishTimeSeconds)
                          : r.position === 1
                            ? `${r.distanceMeters}m`
                            : `+${r.gapSeconds.toFixed(2)}s`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                onClick={onPlayAgain}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
                REMATCH
              </button>

              <button
                onClick={onMainMenu}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 text-sm font-semibold text-white transition-colors hover:bg-slate-700"
              >
                <Home className="h-4 w-4" />
                MAIN MENU
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 sm:p-6">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        {/* Top Banner */}
        <div
          className={`flex items-center justify-between border-b border-white/10 px-6 py-5 ${
            wonRace
              ? 'bg-emerald-950/50'
              : summary.completed
                ? 'bg-slate-800/70'
                : 'bg-rose-950/40'
          }`}
        >
          <div className="flex items-center gap-3.5">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                wonRace
                  ? 'bg-amber-500 text-slate-950'
                  : summary.completed
                    ? 'bg-slate-700 text-amber-400'
                    : 'bg-rose-500/20 text-rose-400'
              }`}
            >
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                {isOnline && <Globe className="h-3.5 w-3.5 text-emerald-400" />}
                <span>
                  {isOnline ? `ONLINE ROOM ${onlineRoomCode ?? ''} · ` : ''}
                  {summary.environment.name}
                  {summary.gameMode === 'speedboat'
                    ? ' · Speedboat 400 km/h'
                    : summary.gameMode === 'f1'
                      ? ' · Formula 1 GP'
                      : ''}{' '}
                  · Grade {summary.grade} · {getDifficultyConfig(summary.difficulty).label}
                </span>
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                {!summary.completed
                  ? 'TIME EXPIRED'
                  : wonRace
                    ? '1ST PLACE — VICTORY!'
                    : `FINISHED ${formatOrdinal(summary.position)} PLACE`}
              </h2>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] font-semibold uppercase text-slate-400">Rating</div>
            <div className="font-display text-3xl font-bold text-amber-400">{summary.rating}</div>
          </div>
        </div>

        <div className="space-y-4 p-6">
          {/* Unlocked Club Reward (at 3rd win) */}
          {summary.unlockedClub && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-500/15 p-4">
              <div className="flex items-center gap-3">
                <ClubBadge club={summary.unlockedClub} size="md" />
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    3 Wins Achieved — Club Unlocked!
                  </div>
                  <div className="text-base font-bold text-white">{summary.unlockedClub.name}</div>
                  <div className="text-xs text-slate-300">{summary.unlockedClub.leagueLabel}</div>
                </div>
              </div>

              {onEquipUnlockedClub && (
                <button
                  type="button"
                  onClick={() => onEquipUnlockedClub(summary.unlockedClub!)}
                  disabled={isUnlockedClubEquipped}
                  className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors ${
                    isUnlockedClubEquipped
                      ? 'bg-emerald-500/25 text-emerald-300'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {isUnlockedClubEquipped ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Equipped
                    </>
                  ) : (
                    'Equip Club'
                  )}
                </button>
              )}
            </div>
          )}

          {/* Progress toward 3-win Bayern Munich unlock (1P career only) */}
          {!isOnline && !summary.unlockedClub && isBayernLocked && (() => {
            const wins = summary.winCount ?? 0;
            const req = summary.winsRequiredForBayern ?? 3;
            const remaining = Math.max(0, req - wins);
            if (wonRace) {
              return (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      <strong className="text-amber-300">{wins} / {req} wins</strong> toward unlocking{' '}
                      <strong className="text-white">FC Bayern Munich</strong>! Win{' '}
                      <strong className="text-white">{remaining} more</strong>{' '}
                      {remaining === 1 ? 'race' : 'races'} to unlock.
                    </span>
                  </div>
                  <span className="font-mono-tabular shrink-0 font-bold text-amber-300">
                    {wins}/{req}
                  </span>
                </div>
              );
            }
            if (summary.completed && summary.position > 1) {
              return (
                <div className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-950/60 px-4 py-2.5 text-xs text-slate-300">
                  <div className="flex items-center gap-2.5">
                    <Lock className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Win <strong className="text-white">3 races in 1st place</strong> to unlock{' '}
                      <strong className="text-amber-300">FC Bayern Munich</strong> ({wins}/{req} wins).
                    </span>
                  </div>
                  <span className="font-mono-tabular shrink-0 font-bold text-slate-400">
                    {wins}/{req}
                  </span>
                </div>
              );
            }
            return null;
          })()}

          {/* Club & Performance Title */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="flex items-center gap-3">
              <ClubBadge club={summary.club} size="md" />
              <div>
                <div className="text-xs text-slate-400">Selected Football Club</div>
                <div className="text-base font-bold text-white">{summary.club.name}</div>
              </div>
            </div>

            <div className="text-right">
              <div className="flex items-center justify-end gap-1.5 text-xs font-bold text-amber-400">
                <Award className="h-4 w-4" />
                <span>{summary.ratingTitle}</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                Top Speed:{' '}
                <span className="font-mono-tabular font-bold text-white">
                  {Math.round(summary.topSpeedKmh)} km/h
                </span>
              </div>
            </div>
          </div>

          {/* Final Race Standings Leaderboard */}
          {summary.standings.length > 0 && (
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3.5">
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <span>
                  {isOnline
                    ? 'Final Online Standings'
                    : summary.gameMode === 'speedboat'
                      ? 'Final Offshore Regatta Standings'
                      : summary.gameMode === 'f1'
                        ? 'Final Grand Prix Grid'
                        : 'Final Peloton Standings'}
                </span>
                <span>Time / Gap</span>
              </div>
              <div className="space-y-1">
                {summary.standings.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      r.isPlayer
                        ? 'bg-amber-500/20 font-bold text-amber-200'
                        : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-mono-tabular w-5 text-center font-bold ${
                          r.position === 1 ? 'text-amber-400' : 'text-slate-400'
                        }`}
                      >
                        {r.position}
                      </span>
                      <span
                        className="h-3.5 w-2 shrink-0 rounded-xs"
                        style={{ backgroundColor: r.primaryColor }}
                      />
                      <span className="truncate">{r.name}</span>
                      {r.isPlayer && (
                        <span className="text-[10px] font-bold text-amber-400">YOU</span>
                      )}
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-300">
                      {r.position === 1 && r.finishTimeSeconds !== null
                        ? formatFinishTime(r.finishTimeSeconds)
                        : r.position === 1
                          ? `${r.distanceMeters}m`
                          : `+${r.gapSeconds.toFixed(2)}s`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-center">
              <div className="text-[11px] text-slate-400">Finishing Time</div>
              <div className="font-mono-tabular mt-1 text-base font-bold text-white">
                {formatFinishTime(summary.finishTimeSeconds)}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Correct
              </div>
              <div className="font-mono-tabular mt-1 text-base font-bold text-white">
                {summary.correctAnswers}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] text-rose-400">
                <XCircle className="h-3.5 w-3.5" />
                Incorrect
              </div>
              <div className="font-mono-tabular mt-1 text-base font-bold text-white">
                {summary.incorrectAnswers}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-center">
              <div className="flex items-center justify-center gap-1 text-[11px] text-sky-400">
                <Zap className="h-3.5 w-3.5" />
                Turbo Boosts
              </div>
              <div className="font-mono-tabular mt-1 text-base font-bold text-white">
                {summary.totalBoosts}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-4 py-2.5 text-xs">
            <span className="text-slate-400">Track Obstacles</span>
            <span className="font-mono-tabular font-bold text-white">
              {summary.obstaclesCleared} cleared ·{' '}
              <span className={summary.obstaclesHit > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                {summary.obstaclesHit} hit
              </span>
            </span>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              onClick={onPlayAgain}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              {isOnline
                ? isOnlineRoomHost
                  ? 'REMATCH IN ROOM'
                  : 'RETURN TO ROOM'
                : 'PLAY AGAIN'}
            </button>

            <button
              onClick={onMainMenu}
              className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 text-sm font-semibold text-white transition-colors hover:bg-slate-700"
            >
              <Home className="h-4 w-4" />
              {isOnline ? 'LEAVE ROOM TO MENU' : 'MAIN MENU'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};


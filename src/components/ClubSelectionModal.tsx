import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Globe, Lock, Search } from 'lucide-react';
import { FOOTBALL_CLUBS, LEAGUE_TABS } from '../data/footballClubs';
import { FootballClub, GameMode, LeagueId, PlayerMode } from '../types/game';
import { ClubBadge } from './ClubBadge';

interface ClubSelectionModalProps {
  gameMode: GameMode;
  playerMode?: PlayerMode;
  activePlayerSlot?: 1 | 2;
  onChangePlayerSlot?: (slot: 1 | 2) => void;
  selectedClub: FootballClub;
  unlockedClubIds: string[];
  winCount?: number;
  onSelectClub: (club: FootballClub) => void;
  onClose: () => void;
}

export const ClubSelectionModal: React.FC<ClubSelectionModalProps> = ({
  gameMode,
  playerMode = '1p',
  activePlayerSlot = 1,
  onChangePlayerSlot,
  selectedClub,
  unlockedClubIds,
  winCount = 0,
  onSelectClub,
  onClose,
}) => {
  const [activeLeague, setActiveLeague] = useState<LeagueId>(gameMode === 'f1' ? 'f1' : 'all');
  const [activeNation, setActiveNation] = useState<string>('all');
  const [query, setQuery] = useState('');

  const availableNations = useMemo(() => {
    const set = new Set<string>();
    FOOTBALL_CLUBS.forEach((c) => set.add(c.country));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, []);

  const filteredClubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FOOTBALL_CLUBS.filter((club) => {
      if (activeLeague !== 'all' && club.league !== activeLeague) return false;
      if (activeNation !== 'all' && club.country !== activeNation) return false;
      if (
        q &&
        !club.name.toLowerCase().includes(q) &&
        !club.country.toLowerCase().includes(q) &&
        !club.leagueLabel.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [activeLeague, activeNation, query]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 transition-colors hover:bg-slate-700"
              aria-label="Back to Menu"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
                {gameMode === 'f1' || gameMode === 'speedboat'
                  ? 'SELECT RACING TEAM'
                  : 'SELECT TEAM OR NATION'}
              </h2>
              <p className="text-xs text-slate-400">
                {playerMode === '2p'
                  ? `Configuring Player ${activePlayerSlot} team livery, crest & ${
                      gameMode === 'speedboat' ? 'hull colors' : 'rider kit'
                    }`
                  : gameMode === 'speedboat'
                    ? 'Pick a football club, national team, or racing team for your speedboat hull & pilot suit'
                    : gameMode === 'f1'
                      ? 'Pick a Formula 1 team, football club, or national team for your F1 livery & suit'
                      : 'Pick a football club, national team, or Formula 1 team for your jersey & crest'}
              </p>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
            {playerMode === '2p' && onChangePlayerSlot && (
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/15 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => onChangePlayerSlot(1)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    activePlayerSlot === 1
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Player 1
                </button>
                <button
                  type="button"
                  onClick={() => onChangePlayerSlot(2)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    activePlayerSlot === 2
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Player 2
                </button>
              </div>
            )}

            <div className="relative flex-1 sm:flex-none">
              <Globe className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                value={activeNation}
                onChange={(e) => setActiveNation(e.target.value)}
                aria-label="Filter by nation"
                className="h-10 w-full rounded-lg border border-white/15 bg-slate-950 pr-7 pl-9 text-sm text-white focus:border-amber-400 focus:outline-none sm:w-44"
              >
                <option value="all">All Nations</option>
                {availableNations.map((nation) => (
                  <option key={nation} value={nation}>
                    {nation}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search team, club, or nation..."
                className="h-10 w-full rounded-lg border border-white/15 bg-slate-950 pr-3 pl-9 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* League Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-white/10 bg-slate-950/60 px-5 py-2.5">
          {LEAGUE_TABS.map((tab) => {
            const active = activeLeague === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveLeague(tab.id)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Club Grid */}
        <div className="custom-scroll grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredClubs.map((club) => {
            const isSelected = club.id === selectedClub.id;
            const isLocked = Boolean(club.lockedUntilWin && !unlockedClubIds.includes(club.id));
            return (
              <button
                key={club.id}
                type="button"
                disabled={isLocked}
                onClick={() => {
                  if (!isLocked) onSelectClub(club);
                }}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  isLocked
                    ? 'cursor-not-allowed border-white/10 bg-slate-950/35 opacity-65'
                    : isSelected
                      ? 'border-amber-400 bg-amber-500/12'
                      : 'border-white/10 bg-slate-950/60 hover:border-white/25 hover:bg-slate-800/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className={isLocked ? 'grayscale-[40%]' : ''}>
                    <ClubBadge club={club} size="md" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-white">{club.name}</span>
                      {club.lockedUntilWin && !isLocked && (
                        <span className="shrink-0 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                          Unlocked
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {isLocked
                        ? `Win 3 races to unlock (${Math.min(winCount, 3)}/3) · ${club.country}`
                        : `${club.country} · ${club.leagueLabel}`}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className="h-3 w-5 rounded-sm border border-white/20"
                        style={{ backgroundColor: club.primaryColor }}
                      />
                      <span
                        className="h-3 w-5 rounded-sm border border-white/20"
                        style={{ backgroundColor: club.secondaryColor }}
                      />
                      <span
                        className="h-3 w-5 rounded-sm border border-white/20"
                        style={{ backgroundColor: club.accentColor }}
                      />
                    </div>
                  </div>
                </div>

                {isLocked ? (
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-slate-800 text-slate-400"
                    title={`Win 3 races to unlock (${Math.min(winCount, 3)}/3)`}
                  >
                    <Lock className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  isSelected && (
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500 text-slate-950">
                      <Check className="h-4 w-4 stroke-[2.5]" />
                    </span>
                  )
                )}
              </button>
            );
          })}

          {filteredClubs.length === 0 && (
            <div className="col-span-full flex flex-col items-center justify-center gap-3 py-12 text-center text-sm text-slate-400">
              <span>No clubs or nations match your current filters.</span>
              <button
                type="button"
                onClick={() => {
                  setActiveLeague('all');
                  setActiveNation('all');
                  setQuery('');
                }}
                className="rounded-lg border border-white/15 bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-slate-950/80 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <ClubBadge club={selectedClub} size="sm" />
            <span className="text-sm font-semibold text-white">
              {playerMode === '2p' ? `P${activePlayerSlot} Active: ` : 'Active: '}
              {selectedClub.name}{' '}
              <span className="font-normal text-slate-400">({selectedClub.country})</span>
            </span>
          </div>
          <button
            onClick={onClose}
            className="whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            Confirm Team
          </button>
        </div>
      </div>
    </div>
  );
};


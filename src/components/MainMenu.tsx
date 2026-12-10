import React from 'react';
import {
  Anchor,
  Bike,
  BookOpen,
  Bot,
  Flag,
  Globe,
  MapPin,
  Palette,
  Play,
  Settings,
  Shield,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getEffectiveEnvironment } from '../data/environments';
import {
  AudioSettings,
  EnvironmentConfig,
  FootballClub,
  GameMode,
  PlayerMode,
  ScreenState,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface MainMenuProps {
  gameMode: GameMode;
  playerMode: PlayerMode;
  selectedClub: FootballClub;
  p2Club: FootballClub;
  selectedEnv: EnvironmentConfig;
  audioSettings: AudioSettings;
  onlinePlayersCount?: number;
  onSelectGameMode: (mode: GameMode) => void;
  onSelectPlayerMode: (mode: PlayerMode) => void;
  onStartRace: () => void;
  onOpenOnlineLobby: () => void;
  onNavigate: (screen: ScreenState) => void;
  onToggleMute: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  gameMode,
  playerMode,
  selectedClub,
  p2Club,
  selectedEnv,
  audioSettings,
  onlinePlayersCount = 0,
  onSelectGameMode,
  onSelectPlayerMode,
  onStartRace,
  onOpenOnlineLobby,
  onNavigate,
  onToggleMute,
}) => {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const is2P = playerMode === '2p';
  const effectiveEnv = getEffectiveEnvironment(selectedEnv, gameMode);
  const displayDistance = effectiveEnv.trackLengthMeters;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8">
      {/* Top Header Strip */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto max-w-xl">
          <p className="text-xs font-semibold tracking-widest uppercase text-amber-400">
            {isSpeedboat
              ? 'Offshore Speedboat 1v1 · 400 km/h'
              : isF1
                ? 'Formula 1 Science Grand Prix'
                : 'Science Cycling Challenge'}
            {is2P ? ' · Boat Only Split Screen' : ''}
          </p>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-white drop-shadow-md sm:text-5xl">
            Y4 SHINANO
          </h1>
        </div>

        <button
          onClick={onToggleMute}
          className="pointer-events-auto flex h-11 items-center gap-2 rounded-lg border border-white/15 bg-slate-950/88 px-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-amber-400/60 hover:text-white"
          title={audioSettings.muted ? 'Unmute Audio' : 'Mute Audio'}
        >
          {audioSettings.muted ? (
            <VolumeX className="h-4 w-4 text-rose-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-amber-400" />
          )}
          <span className="hidden sm:inline whitespace-nowrap">
            {audioSettings.muted ? 'Muted' : 'Sound On'}
          </span>
        </button>
      </div>

      {/* Left Navigation Rail (keeps center-right 3D viewport clear) */}
      <div className="my-auto flex w-full max-w-sm flex-col gap-2.5">
        {/* Game Mode Toggle: Cycling (1P) vs F1 (1P) vs Boat 1v1 */}
        <div className="pointer-events-auto grid grid-cols-3 gap-1 rounded-xl border border-white/15 bg-slate-950/90 p-1.5">
          <button
            onClick={() => onSelectGameMode('cycling')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
              gameMode === 'cycling'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Bike className="h-3.5 w-3.5 shrink-0" />
            <span>CYCLING</span>
          </button>
          <button
            onClick={() => onSelectGameMode('f1')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
              isF1
                ? 'bg-rose-500 text-white shadow'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Flag className="h-3.5 w-3.5 shrink-0" />
            <span>F1 · 390</span>
          </button>
          <button
            onClick={() => onSelectGameMode('speedboat')}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
              isSpeedboat
                ? 'bg-cyan-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Anchor className="h-3.5 w-3.5 shrink-0" />
            <span>BOAT · 1V1</span>
          </button>
        </div>

        {/* Player Mode Toggle: 1P vs AI (Cycling/F1) vs 1v1 Boat Only (No AI) */}
        <div className="pointer-events-auto grid grid-cols-2 gap-1.5 rounded-xl border border-white/15 bg-slate-950/90 p-1.5">
          <button
            onClick={() => onSelectPlayerMode('1p')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              !is2P
                ? 'bg-sky-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>1P VS AI</span>
          </button>
          <button
            onClick={() => onSelectPlayerMode('2p')}
            className={`flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              is2P
                ? 'bg-cyan-500 text-slate-950 shadow'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>1V1 BOAT ONLY</span>
          </button>
        </div>

        <button
          onClick={onStartRace}
          className={`pointer-events-auto group flex h-14 items-center justify-between rounded-xl border px-5 text-left shadow-lg transition-transform duration-150 hover:scale-[1.015] active:scale-[0.99] ${
            isSpeedboat
              ? 'border-cyan-300/70 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
              : isF1
                ? 'border-rose-400/70 bg-rose-500 text-white hover:bg-rose-400'
                : 'border-amber-400/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
          }`}
        >
          <span className="font-display flex items-center gap-3 text-xl font-bold tracking-wide">
            <Play
              className={`h-5 w-5 ${isF1 ? 'fill-white' : 'fill-slate-950'}`}
            />
            {isSpeedboat
              ? 'START 1V1 BOAT'
              : isF1
                ? 'START F1 GP'
                : 'PLAY GAME'}
          </span>
          <span className="font-mono-tabular text-xs font-bold opacity-90">
            {displayDistance}M
          </span>
        </button>

        {/* Online Multiplayer Entry Point (Real Users) */}
        <button
          onClick={onOpenOnlineLobby}
          className="pointer-events-auto flex h-12 items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-950/85 px-4 text-left text-emerald-100 shadow-lg transition-colors hover:border-emerald-300 hover:bg-emerald-900/90"
        >
          <span className="flex items-center gap-2.5 text-sm font-bold tracking-wide">
            <Globe className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>ONLINE MULTIPLAYER</span>
          </span>
          <span className="font-mono-tabular text-[11px] font-semibold text-emerald-300">
            {onlinePlayersCount > 0 ? `${onlinePlayersCount} ONLINE` : '2–4 PLAYERS'}
          </span>
        </button>

        <div className="pointer-events-auto grid grid-cols-1 gap-2 rounded-xl border border-white/12 bg-slate-950/88 p-2.5">
          <button
            onClick={() => onNavigate('clubs')}
            className="flex h-12 items-center justify-between rounded-lg px-3.5 text-left text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <span className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-sky-400" />
              {is2P
                ? isF1
                  ? 'SELECT P1 & P2 TEAMS'
                  : 'SELECT P1 & P2 CLUBS'
                : isF1
                  ? 'SELECT RACING TEAM'
                  : 'SELECT FOOTBALL CLUB'}
            </span>
            <span className="text-xs font-medium text-slate-400 truncate max-w-[115px]">
              {is2P ? `${selectedClub.shortCode} / ${p2Club.shortCode}` : selectedClub.shortCode}
            </span>
          </button>

          <button
            onClick={() => onNavigate('customize')}
            className="flex h-12 items-center justify-between rounded-lg px-3.5 text-left text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <span className="flex items-center gap-3">
              <Palette className="h-4 w-4 text-emerald-400" />
              {isSpeedboat
                ? 'CUSTOMIZE P1 & P2 BOATS'
                : isF1
                  ? 'CUSTOMIZE F1 CAR'
                  : 'CUSTOMIZE BICYCLE'}
            </span>
            <span className="text-xs font-medium text-slate-400">
              {isSpeedboat ? 'Hull & Pilot' : isF1 ? 'Livery & Helmet' : 'Gear & Frame'}
            </span>
          </button>

          <button
            onClick={() => onNavigate('environment')}
            className="flex h-12 items-center justify-between rounded-lg px-3.5 text-left text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <span className="flex items-center gap-3">
              <MapPin className="h-4 w-4 text-amber-400" />
              SELECT ENVIRONMENT
            </span>
            <span className="text-xs font-medium text-slate-400 truncate max-w-[110px]">
              {selectedEnv.name}
            </span>
          </button>

          <div className="my-0.5 h-px bg-white/10" />

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onNavigate('howto')}
              className="flex h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
            >
              <BookOpen className="h-4 w-4 text-indigo-400 shrink-0" />
              <span className="whitespace-nowrap">HOW TO PLAY</span>
            </button>

            <button
              onClick={() => onNavigate('settings')}
              className="flex h-11 items-center gap-2 rounded-lg px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
            >
              <Settings className="h-4 w-4 text-slate-300 shrink-0" />
              <span className="whitespace-nowrap">SETTINGS</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Active Loadout Strip */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/12 bg-slate-950/88 px-4 py-3">
        <div className="flex items-center gap-3">
          <ClubBadge club={selectedClub} size="sm" />
          <div>
            <div className="text-xs text-slate-400">
              {is2P
                ? 'Player 1 vs Player 2 (No AI)'
                : isF1
                  ? 'Constructor / Club Livery'
                  : 'Representing Club'}
            </div>
            <div className="text-sm font-semibold text-white">
              {is2P ? (
                <>
                  {selectedClub.name}{' '}
                  <span className="text-amber-400">vs</span> {p2Club.name}
                </>
              ) : (
                <>
                  {selectedClub.name} ·{' '}
                  <span className="text-slate-400">{selectedClub.leagueLabel}</span>
                </>
              )}
            </div>
          </div>
          {is2P && <ClubBadge club={p2Club} size="sm" />}
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-300">
          <div>
            <span className="text-slate-400">Players: </span>
            <span className={`font-semibold ${is2P ? 'text-cyan-400' : 'text-sky-400'}`}>
              {is2P ? '1v1 Boat Only (No AI)' : '1P vs 4 AI'}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Mode: </span>
            <span
              className={`font-semibold ${
                isSpeedboat ? 'text-cyan-400' : isF1 ? 'text-rose-400' : 'text-amber-400'
              }`}
            >
              {isSpeedboat ? 'Speedboat 1v1 (400 km/h)' : isF1 ? 'Formula 1 (390 km/h)' : 'Road Cycling'}
            </span>
          </div>
          <div>
            <span className="text-slate-400">Track: </span>
            <span className="font-semibold text-white">{selectedEnv.name}</span>
          </div>
          <div className="hidden sm:block">
            <span className="text-slate-400">Distance: </span>
            <span className="font-mono-tabular font-semibold text-amber-400">
              {displayDistance} m
            </span>
          </div>
          <div className="hidden md:block">
            <span className="text-slate-400">Time Limit: </span>
            <span className="font-mono-tabular font-semibold text-white">
              {effectiveEnv.timeLimitSeconds}s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};


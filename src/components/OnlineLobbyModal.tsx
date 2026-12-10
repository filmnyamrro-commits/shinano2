import React, { useEffect, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  Bike,
  Check,
  Copy,
  Crown,
  Flag,
  Globe,
  Link2,
  Lock,
  Palette,
  Play,
  RefreshCw,
  Shield,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { ENVIRONMENTS } from '../data/environments';
import { FOOTBALL_CLUBS } from '../data/footballClubs';
import { GRADE_LEVELS, QUIZ_DIFFICULTIES } from '../data/scienceQuestions';
import { buildInviteUrl, ConnectionStatus } from '../network/OnlineMatchClient';
import type {
  EnvironmentConfig,
  EnvironmentId,
  FootballClub,
  GameMode,
  QuizDifficulty,
  ScienceGrade,
  ScreenState,
} from '../types/game';
import type { OnlinePublicRoomInfo, OnlineRoomState } from '../types/online';
import { ClubBadge } from './ClubBadge';

interface OnlineLobbyModalProps {
  connectionStatus: ConnectionStatus;
  onlinePlayersCount: number;
  publicRooms: OnlinePublicRoomInfo[];
  room: OnlineRoomState | null;
  selfId: string | null;
  errorMessage: string | null;
  playerName: string;
  selectedClub: FootballClub;
  gameMode: GameMode;
  selectedEnv: EnvironmentConfig;
  selectedGrade: ScienceGrade;
  selectedDifficulty: QuizDifficulty;
  initialRoomCode?: string;
  onDismissError: () => void;
  onPlayerNameChange: (name: string) => void;
  onQuickMatch: (preferredMode?: GameMode) => void;
  onCreateRoom: (options: {
    isPublic: boolean;
    gameMode: GameMode;
    environmentId: EnvironmentId;
    grade: ScienceGrade;
    difficulty: QuizDifficulty;
  }) => void;
  onJoinRoom: (roomCode: string) => void;
  onRefreshRooms: () => void;
  onLeaveRoom: () => void;
  onUpdateSettings: (patch: {
    gameMode?: GameMode;
    environmentId?: EnvironmentId;
    grade?: ScienceGrade;
    difficulty?: QuizDifficulty;
    isPublic?: boolean;
  }) => void;
  onSetReady: (ready: boolean) => void;
  onStartMatch: () => void;
  onNavigate: (screen: ScreenState) => void;
  onClose: () => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  speedboat: 'Speedboat · 400 km/h',
  f1: 'Formula 1 · 390 km/h',
  cycling: 'Road Cycling',
};

export const OnlineLobbyModal: React.FC<OnlineLobbyModalProps> = ({
  connectionStatus,
  onlinePlayersCount,
  publicRooms,
  room,
  selfId,
  errorMessage,
  playerName,
  selectedClub,
  gameMode,
  selectedEnv,
  selectedGrade,
  selectedDifficulty,
  initialRoomCode = '',
  onDismissError,
  onPlayerNameChange,
  onQuickMatch,
  onCreateRoom,
  onJoinRoom,
  onRefreshRooms,
  onLeaveRoom,
  onUpdateSettings,
  onSetReady,
  onStartMatch,
  onNavigate,
  onClose,
}) => {
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [createPublic, setCreatePublic] = useState(true);
  const [createMode, setCreateMode] = useState<GameMode>('speedboat');
  const [createEnvId, setCreateEnvId] = useState<EnvironmentId>('ocean');
  const [createGrade, setCreateGrade] = useState<ScienceGrade>(selectedGrade);
  const [createDifficulty, setCreateDifficulty] = useState<QuizDifficulty>(selectedDifficulty);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (initialRoomCode) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode]);

  const clubMap = new Map(FOOTBALL_CLUBS.map((c) => [c.id, c]));
  const isConnected = connectionStatus === 'connected';
  const selfPlayer = room?.players.find((p) => p.id === selfId) ?? null;
  const isHost = Boolean(room && selfId && room.hostId === selfId);
  const everyoneReady = Boolean(room && room.players.every((p) => p.isHost || p.isReady));
  const canHostStart = Boolean(
    room && isHost && room.players.length >= 2 && everyoneReady && isConnected
  );

  const handleCopyInvite = async () => {
    if (!room) return;
    const url = buildInviteUrl(room.roomCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback select
      setCopiedCode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/82 p-3 sm:p-6">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={room ? onLeaveRoom : onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 hover:bg-slate-700"
              aria-label={room ? 'Leave Room' : 'Back to Menu'}
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {room ? `ONLINE ROOM · ${room.roomCode}` : 'ONLINE MULTIPLAYER'}
              </h2>
              <p className="text-xs text-slate-400">
                Real users head-to-head in real time · Zero AI bots
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-950/80 px-3 py-1.5 text-xs">
              {isConnected ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="font-semibold text-emerald-300">Connected</span>
                  <span className="text-slate-500">·</span>
                  <span className="font-mono-tabular text-slate-300">
                    {onlinePlayersCount} online
                  </span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-400" />
                  <span className="font-semibold text-amber-300">
                    {connectionStatus === 'connecting' ? 'Connecting...' : 'Reconnecting...'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="custom-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {errorMessage && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/50 bg-rose-950/60 px-4 py-2.5 text-xs font-semibold text-rose-200">
              <span>{errorMessage}</span>
              <button
                type="button"
                onClick={onDismissError}
                className="rounded px-2 py-0.5 text-[11px] font-bold text-rose-100 hover:bg-rose-800/60"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Player Profile Strip (Nickname + Club + Quick Loadout Shortcuts) */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/70 p-3.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <ClubBadge club={selectedClub} size="sm" />
              <div className="flex-1 min-w-[160px] max-w-xs">
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Your Racer Name
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={playerName}
                  onChange={(e) => onPlayerNameChange(e.target.value)}
                  placeholder="Enter your name..."
                  className="mt-0.5 w-full rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('clubs')}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Shield className="h-3.5 w-3.5 text-sky-400" />
                <span>{selectedClub.shortCode}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('customize')}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                <Palette className="h-3.5 w-3.5 text-emerald-400" />
                <span>Customize</span>
              </button>
            </div>
          </div>

          {!room ? (
            /* ============================================================
               LOBBY BROWSER: Quick Match / Create Room / Join Code / Public
               ============================================================ */
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left Column: Quick Match + Join Code + Public Rooms */}
              <div className="space-y-4 lg:col-span-6">
                {/* Quick Match Card */}
                <div className="rounded-xl border border-cyan-400/35 bg-cyan-950/25 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                        <Zap className="h-3.5 w-3.5" />
                        Instant Matchmaking
                      </div>
                      <h3 className="mt-0.5 font-display text-lg font-bold text-white">
                        QUICK MATCH
                      </h3>
                    </div>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">
                    Automatically joins an open public room or opens a new Speedboat / Racing room for real opponents to join.
                  </p>
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={() => onQuickMatch(gameMode)}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 text-sm font-bold text-slate-950 transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-slate-950" />
                    FIND OR HOST QUICK MATCH
                  </button>
                </div>

                {/* Join by Room Code */}
                <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    Join with Room Code
                  </div>
                  <form
                    className="mt-2.5 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (joinCode.trim().length >= 4 && isConnected) {
                        onJoinRoom(joinCode.trim().toUpperCase());
                      }
                    }}
                  >
                    <input
                      type="text"
                      maxLength={8}
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      placeholder="e.g. A7K92M"
                      className="font-mono-tabular flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm font-bold tracking-widest text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!isConnected || joinCode.trim().length < 4}
                      className="rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      JOIN
                    </button>
                  </form>
                </div>

                {/* Open Public Rooms */}
                <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                      <Globe className="h-3.5 w-3.5 text-emerald-400" />
                      Open Public Rooms ({publicRooms.length})
                    </div>
                    <button
                      type="button"
                      onClick={onRefreshRooms}
                      className="flex items-center gap-1 rounded-md border border-white/10 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  </div>

                  {publicRooms.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/10 bg-slate-900/50 px-3 py-5 text-center text-xs text-slate-400">
                      No public rooms open right now. Create a room or click Quick Match — or open a second tab/device with the room invite link!
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {publicRooms.map((pr) => (
                        <div
                          key={pr.roomCode}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs font-bold text-white">
                              <span className="truncate">{pr.hostName}</span>
                              <span className="font-mono-tabular text-[11px] text-amber-400">
                                #{pr.roomCode}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {MODE_LABELS[pr.gameMode]} · G{pr.grade} · {pr.playerCount}/{pr.maxPlayers} racers
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!isConnected || pr.playerCount >= pr.maxPlayers}
                            onClick={() => onJoinRoom(pr.roomCode)}
                            className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                          >
                            Join
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Create Custom Online Room */}
              <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4 lg:col-span-6">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
                      Host New Match
                    </div>
                    <h3 className="font-display text-lg font-bold text-white">CREATE ONLINE ROOM</h3>
                  </div>

                  <div className="flex rounded-lg border border-white/15 bg-slate-900 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setCreatePublic(true)}
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                        createPublic ? 'bg-emerald-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      <Globe className="h-3 w-3" />
                      Public
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreatePublic(false)}
                      className={`flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                        !createPublic ? 'bg-amber-500 text-slate-950' : 'text-slate-300'
                      }`}
                    >
                      <Lock className="h-3 w-3" />
                      Private
                    </button>
                  </div>
                </div>

                {/* Vehicle Mode */}
                <div className="mt-3">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Vehicle Class
                  </label>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMode('speedboat');
                        setCreateEnvId('ocean');
                      }}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg border text-xs font-bold ${
                        createMode === 'speedboat'
                          ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                          : 'border-white/10 bg-slate-900 text-slate-300'
                      }`}
                    >
                      <Anchor className="h-3.5 w-3.5" />
                      Boat 400
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMode('f1');
                        if (createEnvId === 'ocean') setCreateEnvId(selectedEnv.id === 'ocean' ? 'city' : selectedEnv.id);
                      }}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg border text-xs font-bold ${
                        createMode === 'f1'
                          ? 'border-rose-400 bg-rose-500 text-white'
                          : 'border-white/10 bg-slate-900 text-slate-300'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" />
                      F1 · 390
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateMode('cycling');
                        if (createEnvId === 'ocean') setCreateEnvId(selectedEnv.id === 'ocean' ? 'city' : selectedEnv.id);
                      }}
                      className={`flex h-9 items-center justify-center gap-1 rounded-lg border text-xs font-bold ${
                        createMode === 'cycling'
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-white/10 bg-slate-900 text-slate-300'
                      }`}
                    >
                      <Bike className="h-3.5 w-3.5" />
                      Cycling
                    </button>
                  </div>
                </div>

                {/* Environment */}
                <div className="mt-3">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Course / Track
                  </label>
                  <select
                    value={createEnvId}
                    onChange={(e) => setCreateEnvId(e.target.value as EnvironmentId)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white focus:border-cyan-400 focus:outline-none"
                  >
                    {ENVIRONMENTS.map((env) => (
                      <option key={env.id} value={env.id}>
                        {env.name} ({env.subtitle})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Science Grade */}
                <div className="mt-3">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Science Grade
                  </label>
                  <div className="mt-1.5 grid grid-cols-6 gap-1.5">
                    {GRADE_LEVELS.map((g) => (
                      <button
                        key={g.grade}
                        type="button"
                        onClick={() => setCreateGrade(g.grade)}
                        className={`h-8 rounded-lg border text-xs font-bold ${
                          createGrade === g.grade
                            ? 'border-sky-400 bg-sky-500 text-slate-950'
                            : 'border-white/10 bg-slate-900 text-slate-300'
                        }`}
                      >
                        G{g.grade}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quiz Difficulty */}
                <div className="mt-3">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Quiz Difficulty
                  </label>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {QUIZ_DIFFICULTIES.map((diff) => (
                      <button
                        key={diff.id}
                        type="button"
                        onClick={() => setCreateDifficulty(diff.id)}
                        className={`h-8 rounded-lg border text-xs font-bold ${
                          createDifficulty === diff.id
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-white/10 bg-slate-900 text-slate-300'
                        }`}
                      >
                        {diff.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={() =>
                    onCreateRoom({
                      isPublic: createPublic,
                      gameMode: createMode,
                      environmentId: createEnvId,
                      grade: createGrade,
                      difficulty: createDifficulty,
                    })
                  }
                  className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Users className="h-4 w-4" />
                  CREATE {createPublic ? 'PUBLIC' : 'PRIVATE'} ROOM
                </button>
              </div>
            </div>
          ) : (
            /* ============================================================
               INSIDE ROOM WAITING LOUNGE (Invite Link + Roster + Settings)
               ============================================================ */
            <div className="space-y-4">
              {/* Room Code + Copy Invite Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/35 bg-cyan-950/25 px-4 py-3">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
                    <Link2 className="h-3.5 w-3.5" />
                    Invite Another Real Player
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-mono-tabular text-2xl font-bold tracking-widest text-white">
                      {room.roomCode}
                    </span>
                    <span className="text-xs text-slate-300">
                      ({room.isPublic ? 'Public Room' : 'Private Room'} · {room.players.length}/{room.maxPlayers} Racers)
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="flex h-10 items-center gap-2 rounded-lg border border-cyan-400/50 bg-cyan-500/20 px-4 text-xs font-bold text-cyan-200 hover:bg-cyan-500/30"
                >
                  {copiedCode ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-300" />
                      <span>Invite Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copy Invite Link</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Player Roster (1..4 Real Users) */}
                <div className="space-y-2 rounded-xl border border-white/10 bg-slate-950/70 p-4 lg:col-span-6">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                    <span>Starting Grid ({room.players.length}/{room.maxPlayers})</span>
                    <span className="text-cyan-400">Human Players Only</span>
                  </div>

                  <div className="space-y-2">
                    {[0, 1, 2, 3].map((slotIdx) => {
                      const p = room.players[slotIdx];
                      if (!p) {
                        return (
                          <div
                            key={`empty-${slotIdx}`}
                            className="flex h-12 items-center justify-between rounded-lg border border-dashed border-white/10 bg-slate-900/40 px-3 text-xs text-slate-500"
                          >
                            <span>Grid Slot #{slotIdx + 1} · Waiting for opponent...</span>
                            <span className="text-[10px]">No AI</span>
                          </div>
                        );
                      }

                      const pClub = clubMap.get(p.clubId) ?? FOOTBALL_CLUBS[0];
                      const isSelf = p.id === selfId;
                      return (
                        <div
                          key={p.id}
                          className={`flex h-12 items-center justify-between rounded-lg border px-3 ${
                            isSelf
                              ? 'border-amber-400/50 bg-amber-500/12'
                              : 'border-white/10 bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="font-mono-tabular text-xs font-bold text-slate-400">
                              #{slotIdx + 1}
                            </span>
                            <ClubBadge club={pClub} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-white truncate">
                                <span className="truncate">{p.name}</span>
                                {isSelf && <span className="text-[10px] text-amber-400">(YOU)</span>}
                                {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {pClub.name} · #{p.customization.raceNumber || slotIdx + 1}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-bold ${
                              p.isHost
                                ? 'bg-amber-500/20 text-amber-300'
                                : p.isReady
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {p.isHost ? 'HOST' : p.isReady ? 'READY' : 'NOT READY'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Match Settings (Editable by Host, Read-only for Guests) */}
                <div className="space-y-3 rounded-xl border border-white/10 bg-slate-950/70 p-4 lg:col-span-6">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-300">
                    <span>Match Settings</span>
                    <span className="text-[11px] font-normal text-slate-400">
                      {isHost ? 'You control the rules' : 'Controlled by Host'}
                    </span>
                  </div>

                  {/* Mode */}
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-slate-400">
                      Vehicle Class
                    </label>
                    <div className="mt-1 grid grid-cols-3 gap-1.5">
                      {(['speedboat', 'f1', 'cycling'] as GameMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={!isHost}
                          onClick={() =>
                            onUpdateSettings({
                              gameMode: m,
                              environmentId: m === 'speedboat' ? 'ocean' : room.environmentId === 'ocean' ? 'city' : room.environmentId,
                            })
                          }
                          className={`h-8 rounded-lg border text-xs font-bold transition-colors ${
                            room.gameMode === m
                              ? m === 'speedboat'
                                ? 'border-cyan-400 bg-cyan-500 text-slate-950'
                                : m === 'f1'
                                  ? 'border-rose-400 bg-rose-500 text-white'
                                  : 'border-amber-400 bg-amber-500 text-slate-950'
                              : 'border-white/10 bg-slate-900 text-slate-300'
                          } disabled:cursor-default disabled:opacity-90`}
                        >
                          {m === 'speedboat' ? 'Boat 400' : m === 'f1' ? 'F1 · 390' : 'Cycling'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Environment */}
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-slate-400">
                      Track / Watercourse
                    </label>
                    <select
                      disabled={!isHost}
                      value={room.environmentId}
                      onChange={(e) =>
                        onUpdateSettings({ environmentId: e.target.value as EnvironmentId })
                      }
                      className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-75"
                    >
                      {ENVIRONMENTS.map((env) => (
                        <option key={env.id} value={env.id}>
                          {env.name} ({env.subtitle})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Grade + Difficulty */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Science Grade
                      </label>
                      <select
                        disabled={!isHost}
                        value={room.grade}
                        onChange={(e) =>
                          onUpdateSettings({ grade: Number(e.target.value) as ScienceGrade })
                        }
                        className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-75"
                      >
                        {GRADE_LEVELS.map((g) => (
                          <option key={g.grade} value={g.grade}>
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Quiz Difficulty
                      </label>
                      <select
                        disabled={!isHost}
                        value={room.difficulty}
                        onChange={(e) =>
                          onUpdateSettings({ difficulty: e.target.value as QuizDifficulty })
                        }
                        className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-white disabled:opacity-75"
                      >
                        {QUIZ_DIFFICULTIES.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Waiting Lounge Actions */}
              <div className="flex flex-col-reverse gap-2.5 border-t border-white/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 px-5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Leave Room
                </button>

                {isHost ? (
                  <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
                    <button
                      type="button"
                      disabled={!canHostStart}
                      onClick={onStartMatch}
                      className="flex h-12 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-7 text-sm font-bold text-slate-950 shadow-lg transition-colors hover:bg-cyan-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      START ONLINE MATCH
                    </button>
                    {room.players.length < 2 ? (
                      <span className="text-[11px] text-amber-300">
                        Share the room code or invite link — need at least 2 real players to start.
                      </span>
                    ) : !everyoneReady ? (
                      <span className="text-[11px] text-amber-300">
                        Waiting for all players in the room to click Ready.
                      </span>
                    ) : (
                      <span className="text-[11px] text-emerald-300">
                        All racers ready! Hold W or Arrow Up to accelerate when the race begins.
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSetReady(!selfPlayer?.isReady)}
                    className={`flex h-12 items-center justify-center gap-2 rounded-xl px-7 text-sm font-bold shadow-lg transition-colors ${
                      selfPlayer?.isReady
                        ? 'border border-emerald-400 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                    }`}
                  >
                    <Check className="h-4 w-4" />
                    {selfPlayer?.isReady ? 'READY ✓ (Click to Cancel)' : 'READY UP'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

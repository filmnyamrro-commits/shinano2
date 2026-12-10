import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Gamepad2,
  Home,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Zap,
  AlertTriangle,
} from 'lucide-react';
import {
  AudioSettings,
  EnvironmentConfig,
  FootballClub,
  GameMode,
  InputState,
  ObstacleAlertType,
  RaceTelemetry,
  ScienceQuestion,
} from '../types/game';
import type { OnlinePublicQuestion } from '../types/online';
import { ClubBadge } from './ClubBadge';

export interface ActiveQuizState {
  question: ScienceQuestion | OnlinePublicQuestion;
  timeRemaining: number;
  maxTime: number;
  selectedOption: number | null;
  status: 'answering' | 'correct' | 'wrong';
  isMeteorCancel?: boolean;
  resolvedCorrectIndex?: 0 | 1 | 2 | 3;
  resolvedExplanation?: string;
}

interface RaceHUDProps {
  gameMode: GameMode;
  telemetry: RaceTelemetry;
  club: FootballClub;
  p2Club?: FootballClub;
  environment: EnvironmentConfig;
  quiz: ActiveQuizState | null;
  quizP2?: ActiveQuizState | null;
  isPaused: boolean;
  onlineRoomCode?: string | null;
  audioSettings: AudioSettings;
  showTouchControls: boolean;
  onToggleTouchControls: () => void;
  onToggleMute: () => void;
  onPauseToggle: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onAnswerQuestion: (optionIndex: number) => void;
  onAnswerQuestionP2?: (optionIndex: number) => void;
  onTouchInputChange: (patch: Partial<InputState>) => void;
  onTouchInputChangeP2?: (patch: Partial<InputState>) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function formatOrdinal(pos: number): string {
  if (pos === 1) return '1st';
  if (pos === 2) return '2nd';
  if (pos === 3) return '3rd';
  return `${pos}th`;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const P1_QUIZ_KEYS = ['1', '2', '3', '4'] as const;
const P2_QUIZ_KEYS = ['7', '8', '9', '0'] as const;

function renderAlertBanner(
  alert: ObstacleAlertType,
  timer: number,
  elapsedSeconds: number,
  isF1: boolean,
  isSpeedboat: boolean,
  isPaused: boolean
): React.ReactNode {
  if (timer > 0 && alert && !isPaused) {
    return (
      <div className="mx-auto flex items-center gap-2 rounded-lg border border-white/20 bg-slate-950/92 px-3 py-1 text-[11px] font-bold shadow-lg">
        {alert === 'ramp' ? (
          <span className="flex items-center gap-1.5 text-amber-400">
            <Zap className="h-3.5 w-3.5" />
            {isSpeedboat ? 'WAVE RAMP LAUNCH! CLEAR THE BUOY!' : 'RAMP LAUNCH! CLEAR THE HAZARD!'}
          </span>
        ) : alert === 'puddle' ? (
          <span className="flex items-center gap-1.5 text-sky-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            {isSpeedboat ? 'CHOPPY WAKE! STEER AROUND!' : 'WATER HAZARD! STEER AROUND!'}
          </span>
        ) : alert === 'tsunami_incoming' ? (
          <span className="flex items-center gap-1.5 text-cyan-300">
            <AlertTriangle className="h-3.5 w-3.5 text-cyan-400" />
            TSUNAMI INCOMING! ANSWER QUIZ TO CANCEL!
          </span>
        ) : alert === 'tsunami_fling' ? (
          <span className="flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            TSUNAMI HIT! WAVE FLINGING YOU BACK!
          </span>
        ) : alert === 'tsunami_canceled' ? (
          <span className="flex items-center gap-1.5 text-emerald-300">
            <Zap className="h-3.5 w-3.5 text-cyan-300" />
            TSUNAMI CANCELED! BACK ON PACE!
          </span>
        ) : alert === 'meteor_incoming' ? (
          <span className="flex items-center gap-1.5 text-orange-300">
            <AlertTriangle className="h-3.5 w-3.5 text-orange-400" />
            METEOR INCOMING! ANSWER QUIZ TO CANCEL!
          </span>
        ) : alert === 'meteor_fling' ? (
          <span className="flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            METEOR HIT! FLINGING YOU BACK!
          </span>
        ) : alert === 'meteor_canceled' ? (
          <span className="flex items-center gap-1.5 text-emerald-300">
            <Zap className="h-3.5 w-3.5 text-sky-400" />
            METEOR CANCELED! BACK ON PACE!
          </span>
        ) : (
          <span className="flex items-center gap-1.5 text-rose-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            CRASH! FLICKED UP!
          </span>
        )}
      </div>
    );
  }
  if (elapsedSeconds > 0 && elapsedSeconds < 1.8 && !isPaused) {
    return (
      <div className="mx-auto flex items-center gap-2 rounded-lg border border-emerald-400/40 bg-slate-950/92 px-3 py-1 text-[11px] font-bold text-emerald-300 shadow-lg">
        <Zap className="h-3.5 w-3.5 text-amber-400" />
        <span>
          {isSpeedboat
            ? 'GO! HOLD W OR UP TO BLAST AT 400 KM/H!'
            : isF1
              ? 'LIGHTS OUT — RACE UNDERWAY!'
              : 'GO! PEDAL FOR THE WIN!'}
        </span>
      </div>
    );
  }
  return null;
}

function renderQuizCard(
  quiz: ActiveQuizState,
  isF1: boolean,
  isSpeedboat: boolean,
  onAnswer: (idx: number) => void,
  keyHints: readonly string[],
  compact: boolean,
  playerLabel?: { text: string; badgeClass: string }
): React.ReactNode {
  const hazardName = isSpeedboat ? 'TSUNAMI' : 'METEOR';
  return (
    <div
      className={`pointer-events-auto rounded-xl border bg-slate-950/92 shadow-2xl ${
        compact ? 'w-full max-w-[300px] p-2.5' : 'ml-auto w-full max-w-[330px] sm:max-w-[360px] p-3.5'
      } ${quiz.isMeteorCancel ? 'border-orange-400/70' : 'border-white/20'}`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div
          className={`flex items-center gap-1.5 text-[11px] font-semibold min-w-0 ${
            quiz.isMeteorCancel ? 'text-orange-400' : 'text-sky-400'
          }`}
        >
          {playerLabel && (
            <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${playerLabel.badgeClass}`}>
              {playerLabel.text}
            </span>
          )}
          <span className="truncate">
            G{quiz.question.grade} · {quiz.isMeteorCancel ? hazardName : 'QUIZ'}
          </span>
          <span className="text-slate-500">·</span>
          <span className="truncate text-slate-300">{quiz.question.category}</span>
        </div>

        {quiz.status === 'answering' && (
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="h-1.5 w-12 overflow-hidden rounded-full bg-slate-800 sm:w-16">
              <div
                className={`h-full transition-all duration-100 ${
                  quiz.timeRemaining <= 3
                    ? 'bg-rose-500'
                    : quiz.isMeteorCancel
                      ? 'bg-orange-400'
                      : 'bg-sky-400'
                }`}
                style={{
                  width: `${Math.min(100, (quiz.timeRemaining / Math.max(1, quiz.maxTime)) * 100)}%`,
                }}
              />
            </div>
            <span
              className={`font-mono-tabular text-xs font-bold ${
                quiz.timeRemaining <= 3 ? 'text-rose-400' : 'text-white'
              }`}
            >
              {quiz.timeRemaining.toFixed(1)}s
            </span>
          </div>
        )}
      </div>

      {quiz.isMeteorCancel && quiz.status === 'answering' && (
        <div
          className={`mb-1.5 flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-bold ${
            isSpeedboat
              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
              : 'border-orange-400/50 bg-orange-500/20 text-orange-200'
          }`}
        >
          <AlertTriangle
            className={`h-3.5 w-3.5 shrink-0 ${isSpeedboat ? 'text-cyan-300' : 'text-orange-300'}`}
          />
          <span>ANSWER NOW TO CANCEL {hazardName}!</span>
        </div>
      )}

      {quiz.status === 'correct' && quiz.isMeteorCancel && (
        <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-2 py-1 text-[11px] font-bold text-emerald-200">
          <Zap className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>{hazardName} CANCELED! BACK ON PACE!</span>
        </div>
      )}

      {quiz.status === 'correct' && !quiz.isMeteorCancel && (
        <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-bold text-emerald-300">
          <Zap className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isSpeedboat
              ? 'CORRECT! HYDRO-JET BOOST!'
              : isF1
                ? 'CORRECT! ERS + DRS BOOST!'
                : 'CORRECT! TURBO BOOST!'}
          </span>
        </div>
      )}

      {quiz.status === 'wrong' && (
        <div className="mb-1.5 flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            {quiz.isMeteorCancel ? `WRONG! ${hazardName} FLING!` : 'WRONG! SPEED REDUCED!'}
          </span>
        </div>
      )}

      <div className={`${compact ? 'text-xs' : 'text-sm'} font-bold leading-snug text-white`}>
        {quiz.question.question}
      </div>

      <div className="mt-2 grid grid-cols-1 gap-1">
        {(() => {
          const correctIndex =
            quiz.resolvedCorrectIndex ??
            ('correctIndex' in quiz.question ? quiz.question.correctIndex : undefined);
          return quiz.question.options.map((opt, idx) => {
            const isCorrectOpt = correctIndex !== undefined && idx === correctIndex;
            const isPicked = idx === quiz.selectedOption;

            let btnClass =
              'border-white/15 bg-slate-900 text-slate-100 hover:border-amber-400/70 hover:bg-slate-800';
            if (quiz.status !== 'answering') {
              if (isCorrectOpt) {
                btnClass = 'border-emerald-400 bg-emerald-500/25 text-emerald-100';
              } else if (isPicked && !isCorrectOpt) {
                btnClass = 'border-rose-400 bg-rose-500/25 text-rose-100';
              } else {
                btnClass = 'border-white/10 bg-slate-900/50 text-slate-400';
              }
            }

            return (
              <button
                key={idx}
                disabled={quiz.status !== 'answering'}
                onClick={() => onAnswer(idx)}
                className={`flex items-center gap-2 rounded-lg border ${
                  compact ? 'px-2 py-1.5 text-[11px]' : 'px-2.5 py-2 text-xs'
                } text-left font-semibold transition-colors ${btnClass}`}
              >
                <span className="font-mono-tabular flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 text-[11px] font-bold text-amber-400">
                  {keyHints[idx] ?? OPTION_LETTERS[idx]}
                </span>
                <span className="leading-snug">{opt}</span>
              </button>
            );
          });
        })()}
      </div>

      {quiz.status === 'wrong' && (() => {
        const correctIndex =
          quiz.resolvedCorrectIndex ??
          ('correctIndex' in quiz.question ? quiz.question.correctIndex : undefined);
        const explanation =
          quiz.resolvedExplanation ??
          ('explanation' in quiz.question ? quiz.question.explanation : '');
        if (correctIndex === undefined) return null;
        return (
          <div className="mt-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/40 px-2 py-1.5 text-[11px] text-emerald-200">
            <strong>Answer:</strong> {OPTION_LETTERS[correctIndex]}.{' '}
            {quiz.question.options[correctIndex]}
            {!compact && explanation && <span className="text-slate-300"> — {explanation}</span>}
          </div>
        );
      })()}
    </div>
  );
}

export const RaceHUD: React.FC<RaceHUDProps> = ({
  gameMode,
  telemetry,
  club,
  p2Club,
  environment,
  quiz,
  quizP2,
  isPaused,
  onlineRoomCode,
  audioSettings,
  showTouchControls,
  onToggleTouchControls,
  onToggleMute,
  onPauseToggle,
  onRestart,
  onMainMenu,
  onAnswerQuestion,
  onAnswerQuestionP2,
  onTouchInputChange,
  onTouchInputChangeP2,
}) => {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const is2P = telemetry.playerMode === '2p' && Boolean(telemetry.p2);
  const isOnline = telemetry.playerMode === 'online';
  const p2 = telemetry.p2;

  const remainingMeters = Math.max(0, telemetry.totalDistanceMeters - telemetry.distanceMeters);
  const progressPct = Math.round(telemetry.progressRatio * 100);
  const isBoosted = telemetry.boostRemaining > 0;
  const isPenalized = telemetry.penaltyRemaining > 0;
  const isFlingingBack = telemetry.meteorFlingRemaining > 0;
  const isDrafting = telemetry.isDrafting && !isBoosted && !isPenalized && !isFlingingBack;

  const pauseOverlay = isPaused && (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 text-center shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-white">
          {isOnline ? 'MATCH MENU' : 'RACE PAUSED'}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          {isOnline
            ? `Online race keeps running live · Room ${onlineRoomCode ?? ''}`
            : `${environment.name} · ${remainingMeters}m to finish`}
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            onClick={onPauseToggle}
            className="flex h-12 items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-slate-950" />
            {isOnline ? 'Back to Race' : 'Resume Race'}
          </button>

          {!isOnline && (
            <button
              onClick={onRestart}
              className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800 text-sm font-semibold text-white hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              Restart Race
            </button>
          )}

          <button
            onClick={onMainMenu}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-950 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <Home className="h-4 w-4" />
            {isOnline ? 'Leave Online Match' : 'Main Menu'}
          </button>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // 2-PLAYER SPLIT-SCREEN HUD (Human vs Human · No AI)
  // =========================================================================
  if (is2P && p2) {
    const p2RemainingMeters = Math.max(0, telemetry.totalDistanceMeters - p2.distanceMeters);
    const p2ProgressPct = Math.round(p2.progressRatio * 100);
    const p2Boosted = p2.boostRemaining > 0;
    const p2Penalized = p2.penaltyRemaining > 0;
    const p2Flinging = p2.meteorFlingRemaining > 0;
    const p2Drafting = p2.isDrafting && !p2Boosted && !p2Penalized && !p2Flinging;

    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4">
        {/* Crisp 2px Center Vertical Split Divider */}
        <div
          className="pointer-events-none fixed top-0 bottom-0 left-1/2 z-10 w-[2px] -translate-x-1/2 bg-white/70 shadow-[0_0_10px_rgba(0,0,0,0.85)]"
          aria-hidden="true"
        />

        {/* Slim Unified Top Bar */}
        <div className="relative z-20 flex flex-col gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-slate-950/92 px-3 py-2 shadow-lg">
            {/* P1 Badge + Pos */}
            <div className="flex items-center gap-2">
              <ClubBadge club={club} size="sm" />
              <div className="leading-tight">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                  <span>P1 · {club.shortCode}</span>
                  <span className="font-mono-tabular text-white">
                    {formatOrdinal(telemetry.position)}
                  </span>
                </div>
                <div className="font-mono-tabular text-[10px] text-slate-400">
                  {telemetry.distanceMeters}m ({remainingMeters}m left)
                </div>
              </div>
            </div>

            {/* Center Dual-Racer Track Progress + Clock */}
            <div className="flex min-w-[170px] flex-1 max-w-md flex-col gap-1 px-2">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300">
                <span className="text-amber-300">P1 {progressPct}%</span>
                <span
                  className={`font-mono-tabular text-xs font-bold ${
                    telemetry.remainingSeconds <= 20 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {formatTime(telemetry.remainingSeconds)} · {isSpeedboat ? '1v1 BOAT' : '2P NO AI'}
                </span>
                <span className="text-sky-300">P2 {p2ProgressPct}%</span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 rounded-full border border-slate-950 bg-amber-400"
                  style={{ left: `${Math.min(98, Math.max(2, progressPct))}%` }}
                  title="Player 1"
                />
                <div
                  className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 rounded-full border border-slate-950 bg-sky-400"
                  style={{ left: `${Math.min(98, Math.max(2, p2ProgressPct))}%` }}
                  title="Player 2"
                />
              </div>
            </div>

            {/* P2 Pos + Controls */}
            <div className="flex items-center gap-2">
              {p2Club && (
                <div className="flex items-center gap-2">
                  <div className="text-right leading-tight">
                    <div className="flex items-center justify-end gap-1.5 text-[11px] font-bold text-sky-300">
                      <span className="font-mono-tabular text-white">
                        {formatOrdinal(p2.position)}
                      </span>
                      <span>{p2Club.shortCode} · P2</span>
                    </div>
                    <div className="font-mono-tabular text-[10px] text-slate-400">
                      {p2.distanceMeters}m ({p2RemainingMeters}m left)
                    </div>
                  </div>
                  <ClubBadge club={p2Club} size="sm" />
                </div>
              )}

              <button
                onClick={onToggleTouchControls}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs transition-colors ${
                  showTouchControls
                    ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                    : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
                title="Toggle On-Screen Touch Controls"
                aria-label="Toggle On-Screen Touch Controls"
              >
                <Gamepad2 className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={onToggleMute}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
                title={audioSettings.muted ? 'Unmute' : 'Mute'}
                aria-label={audioSettings.muted ? 'Unmute' : 'Mute'}
              >
                {audioSettings.muted ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                )}
              </button>

              <button
                onClick={onPauseToggle}
                className="flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-slate-800 px-2.5 text-xs font-bold text-white hover:bg-slate-700"
              >
                <Pause className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Pause</span>
              </button>
            </div>
          </div>

          {/* Per-Half Alerts + Per-Half Quizzes */}
          <div className="grid grid-cols-2 gap-3">
            {/* LEFT HALF: PLAYER 1 */}
            <div className="flex flex-col items-start gap-2 pr-1">
              <div className="flex w-full justify-center">
                {renderAlertBanner(
                  telemetry.obstacleAlert,
                  telemetry.obstacleAlertTimer,
                  telemetry.elapsedSeconds,
                  isF1,
                  isSpeedboat,
                  isPaused
                )}
              </div>
              {quiz &&
                !isPaused &&
                renderQuizCard(quiz, isF1, isSpeedboat, onAnswerQuestion, P1_QUIZ_KEYS, true, {
                  text: 'P1',
                  badgeClass: 'bg-amber-500 text-slate-950',
                })}
            </div>

            {/* RIGHT HALF: PLAYER 2 */}
            <div className="flex flex-col items-end gap-2 pl-1">
              <div className="flex w-full justify-center">
                {renderAlertBanner(
                  p2.obstacleAlert,
                  p2.obstacleAlertTimer,
                  telemetry.elapsedSeconds,
                  isF1,
                  isSpeedboat,
                  isPaused
                )}
              </div>
              {quizP2 &&
                !isPaused &&
                onAnswerQuestionP2 &&
                renderQuizCard(quizP2, isF1, isSpeedboat, onAnswerQuestionP2, P2_QUIZ_KEYS, true, {
                  text: 'P2',
                  badgeClass: 'bg-sky-500 text-slate-950',
                })}
            </div>
          </div>
        </div>

        {/* Bottom Split Speedometers + Touch Controls */}
        <div className="relative z-20 grid grid-cols-2 gap-3 items-end">
          {/* P1 Bottom Left */}
          <div className="flex flex-col items-start gap-2 pr-1">
            {showTouchControls && (
              <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChange({ left: true });
                  }}
                  onPointerUp={() => onTouchInputChange({ left: false })}
                  onPointerLeave={() => onTouchInputChange({ left: false })}
                  onPointerCancel={() => onTouchInputChange({ left: false })}
                  className="flex h-11 w-12 items-center justify-center rounded-lg border border-white/20 bg-slate-950/90 text-white active:bg-amber-500 active:text-slate-950"
                  aria-label="P1 Turn Left"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChange({ right: true });
                  }}
                  onPointerUp={() => onTouchInputChange({ right: false })}
                  onPointerLeave={() => onTouchInputChange({ right: false })}
                  onPointerCancel={() => onTouchInputChange({ right: false })}
                  className="flex h-11 w-12 items-center justify-center rounded-lg border border-white/20 bg-slate-950/90 text-white active:bg-amber-500 active:text-slate-950"
                  aria-label="P1 Turn Right"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChange({ jump: true });
                  }}
                  onPointerUp={() => onTouchInputChange({ jump: false })}
                  onPointerLeave={() => onTouchInputChange({ jump: false })}
                  onPointerCancel={() => onTouchInputChange({ jump: false })}
                  className="flex h-11 px-2.5 items-center justify-center rounded-lg border border-amber-400/50 bg-slate-950/90 text-[10px] font-bold text-amber-300"
                >
                  JUMP
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChange({ accelerate: true });
                  }}
                  onPointerUp={() => onTouchInputChange({ accelerate: false })}
                  onPointerLeave={() => onTouchInputChange({ accelerate: false })}
                  onPointerCancel={() => onTouchInputChange({ accelerate: false })}
                  className="flex h-11 px-3 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-600/90 text-[10px] font-bold text-white"
                >
                  GO
                </button>
              </div>
            )}

            <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-amber-400/35 bg-slate-950/90 px-3.5 py-2 shadow-lg">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  P1 Speed
                </div>
                <div className="flex items-baseline gap-1">
                  <span
                    className={`font-display font-mono-tabular text-2xl font-bold leading-none sm:text-3xl ${
                      isBoosted ? 'text-sky-400' : isPenalized ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {telemetry.speedKmh}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">km/h</span>
                </div>
              </div>

              <div className="h-7 w-px bg-white/10" />

              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Status</div>
                {isFlingingBack ? (
                  <div className="text-[11px] font-bold text-rose-400 font-mono-tabular">
                    FLUNG {telemetry.meteorFlingRemaining.toFixed(1)}s
                  </div>
                ) : isBoosted ? (
                  <div className="text-[11px] font-bold text-sky-400 font-mono-tabular">
                    {isSpeedboat ? 'HYDRO-JET' : isF1 ? 'ERS/DRS' : 'TURBO'}{' '}
                    {telemetry.boostRemaining.toFixed(1)}s
                  </div>
                ) : isPenalized ? (
                  <div className="text-[11px] font-bold text-rose-400 font-mono-tabular">
                    SLOW {telemetry.penaltyRemaining.toFixed(1)}s
                  </div>
                ) : isDrafting ? (
                  <div className="text-[11px] font-bold text-cyan-300">SLIPSTREAM</div>
                ) : (
                  <div className="text-[11px] font-semibold text-emerald-400">RACING</div>
                )}
              </div>

              {!showTouchControls && (
                <div className="hidden lg:block text-[10px] text-slate-400">
                  W Forward · A/D Steer · S Slow · Space Hop · 1–4
                </div>
              )}
            </div>
          </div>

          {/* P2 Bottom Right */}
          <div className="flex flex-col items-end gap-2 pl-1">
            {showTouchControls && onTouchInputChangeP2 && (
              <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChangeP2({ left: true });
                  }}
                  onPointerUp={() => onTouchInputChangeP2({ left: false })}
                  onPointerLeave={() => onTouchInputChangeP2({ left: false })}
                  onPointerCancel={() => onTouchInputChangeP2({ left: false })}
                  className="flex h-11 w-12 items-center justify-center rounded-lg border border-white/20 bg-slate-950/90 text-white active:bg-sky-500 active:text-slate-950"
                  aria-label="P2 Turn Left"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChangeP2({ right: true });
                  }}
                  onPointerUp={() => onTouchInputChangeP2({ right: false })}
                  onPointerLeave={() => onTouchInputChangeP2({ right: false })}
                  onPointerCancel={() => onTouchInputChangeP2({ right: false })}
                  className="flex h-11 w-12 items-center justify-center rounded-lg border border-white/20 bg-slate-950/90 text-white active:bg-sky-500 active:text-slate-950"
                  aria-label="P2 Turn Right"
                >
                  <ArrowRight className="h-5 w-5" />
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChangeP2({ jump: true });
                  }}
                  onPointerUp={() => onTouchInputChangeP2({ jump: false })}
                  onPointerLeave={() => onTouchInputChangeP2({ jump: false })}
                  onPointerCancel={() => onTouchInputChangeP2({ jump: false })}
                  className="flex h-11 px-2.5 items-center justify-center rounded-lg border border-sky-400/50 bg-slate-950/90 text-[10px] font-bold text-sky-300"
                >
                  JUMP
                </button>
                <button
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onTouchInputChangeP2({ accelerate: true });
                  }}
                  onPointerUp={() => onTouchInputChangeP2({ accelerate: false })}
                  onPointerLeave={() => onTouchInputChangeP2({ accelerate: false })}
                  onPointerCancel={() => onTouchInputChangeP2({ accelerate: false })}
                  className="flex h-11 px-3 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-600/90 text-[10px] font-bold text-white"
                >
                  GO
                </button>
              </div>
            )}

            <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-sky-400/35 bg-slate-950/90 px-3.5 py-2 shadow-lg">
              {!showTouchControls && (
                <div className="hidden lg:block text-[10px] text-slate-400">
                  ↑ Forward · ←/→ Steer · ↓ Slow · / Hop · 7–0
                </div>
              )}

              <div>
                <div className="text-[10px] font-semibold uppercase text-slate-400">Status</div>
                {p2Flinging ? (
                  <div className="text-[11px] font-bold text-rose-400 font-mono-tabular">
                    FLUNG {p2.meteorFlingRemaining.toFixed(1)}s
                  </div>
                ) : p2Boosted ? (
                  <div className="text-[11px] font-bold text-sky-400 font-mono-tabular">
                    {isSpeedboat ? 'HYDRO-JET' : isF1 ? 'ERS/DRS' : 'TURBO'}{' '}
                    {p2.boostRemaining.toFixed(1)}s
                  </div>
                ) : p2Penalized ? (
                  <div className="text-[11px] font-bold text-rose-400 font-mono-tabular">
                    SLOW {p2.penaltyRemaining.toFixed(1)}s
                  </div>
                ) : p2Drafting ? (
                  <div className="text-[11px] font-bold text-cyan-300">SLIPSTREAM</div>
                ) : (
                  <div className="text-[11px] font-semibold text-emerald-400">RACING</div>
                )}
              </div>

              <div className="h-7 w-px bg-white/10" />

              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  P2 Speed
                </div>
                <div className="flex items-baseline gap-1">
                  <span
                    className={`font-display font-mono-tabular text-2xl font-bold leading-none sm:text-3xl ${
                      p2Boosted ? 'text-sky-400' : p2Penalized ? 'text-rose-400' : 'text-white'
                    }`}
                  >
                    {p2.speedKmh}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">km/h</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {pauseOverlay}
      </div>
    );
  }

  // =========================================================================
  // 1-PLAYER HUD (vs 4 AI)
  // =========================================================================
  return (
    <div
      className={`pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5 transition-shadow duration-200 ${
        isBoosted && !isPaused
          ? 'shadow-[inset_0_0_90px_rgba(56,189,248,0.28)]'
          : isFlingingBack && !isPaused
            ? 'shadow-[inset_0_0_90px_rgba(244,63,94,0.34)]'
            : ''
      }`}
    >
      {/* Top Telemetry Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 shadow-lg">
          {/* Selected Club + Live Position */}
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <ClubBadge club={club} size="sm" />
              <div className="leading-tight">
                <div className="text-xs font-bold text-white truncate max-w-[130px]">
                  {club.name}
                </div>
                <div className="text-[11px] text-slate-400">
                  {environment.name}
                  {isOnline
                    ? ` · ONLINE ${onlineRoomCode ?? ''}`
                    : isSpeedboat
                      ? ' · Boat 400'
                      : isF1
                        ? ' · F1 GP'
                        : ''}
                </div>
              </div>
            </div>

            <div className="h-7 w-px bg-white/15" />

            <div className="leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Pos
              </div>
              <div className="font-display font-mono-tabular text-base font-bold text-white">
                <span className={telemetry.position === 1 ? 'text-amber-400' : 'text-white'}>
                  {formatOrdinal(telemetry.position)}
                </span>
                <span className="text-xs font-medium text-slate-400">
                  /{telemetry.totalRacers}
                </span>
              </div>
            </div>
          </div>

          {/* Race Progress & Distance */}
          <div className="flex min-w-[200px] flex-1 max-w-md flex-col gap-1 px-2">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 font-mono-tabular">
              <span>
                {telemetry.distanceMeters}m{' '}
                {isSpeedboat ? 'skimmed' : isF1 ? 'driven' : 'ridden'}
              </span>
              <span className="text-amber-400 font-bold">{progressPct}%</span>
              <span>{remainingMeters}m left</span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-100"
                style={{ width: `${progressPct}%` }}
              />
              {telemetry.standings
                .filter((s) => !s.isPlayer)
                .map((r) => (
                  <div
                    key={r.id}
                    className="absolute top-0 bottom-0 w-1 -translate-x-1/2"
                    style={{
                      left: `${Math.min(100, Math.max(0, r.progressRatio * 100))}%`,
                      backgroundColor: r.primaryColor,
                    }}
                    title={r.name}
                  />
                ))}
            </div>
          </div>

          {/* Timer + Action Controls */}
          <div className="flex items-center gap-2.5">
            <div className="text-right leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Time Left
              </div>
              <div
                className={`font-mono-tabular text-base font-bold ${
                  telemetry.remainingSeconds <= 20 ? 'text-rose-400' : 'text-white'
                }`}
              >
                {formatTime(telemetry.remainingSeconds)}
              </div>
            </div>

            <button
              onClick={onToggleTouchControls}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border text-xs transition-colors ${
                showTouchControls
                  ? 'border-amber-400 bg-amber-500/20 text-amber-300'
                  : 'border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
              title="Toggle On-Screen Touch Controls"
              aria-label="Toggle On-Screen Touch Controls"
            >
              <Gamepad2 className="h-4 w-4" />
            </button>

            <button
              onClick={onToggleMute}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
              title={audioSettings.muted ? 'Unmute' : 'Mute'}
              aria-label={audioSettings.muted ? 'Unmute' : 'Mute'}
            >
              {audioSettings.muted ? (
                <VolumeX className="h-4 w-4 text-rose-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-amber-400" />
              )}
            </button>

            <button
              onClick={onPauseToggle}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 text-xs font-bold text-white hover:bg-slate-700"
            >
              <Pause className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Pause</span>
            </button>
          </div>
        </div>

        {/* Obstacle / Ramp / Tsunami / Meteor Alert Banner or Launch Callout */}
        {renderAlertBanner(
          telemetry.obstacleAlert,
          telemetry.obstacleAlertTimer,
          telemetry.elapsedSeconds,
          isF1,
          isSpeedboat,
          isPaused
        )}

        {/* Peloton Standings + Science Question Row */}
        <div className="flex items-start justify-between gap-3">
          {/* Compact Left Peloton Standings (Desktop/Tablet) */}
          {telemetry.standings.length > 0 && !isPaused && (
            <div className="hidden sm:block w-52 rounded-xl border border-white/15 bg-slate-950/88 px-3 py-2.5 shadow-lg">
              <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {isOnline ? 'Live Online Standings' : 'Race Standings'}
              </div>
              <div className="space-y-1">
                {telemetry.standings.map((r) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between rounded px-1.5 py-0.5 text-[11px] ${
                      r.isPlayer
                        ? 'bg-amber-500/20 font-bold text-amber-300'
                        : 'text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono-tabular w-3.5 text-slate-400">{r.position}</span>
                      <span
                        className="h-2.5 w-1.5 shrink-0"
                        style={{ backgroundColor: r.primaryColor }}
                      />
                      <span className="truncate">{isOnline ? r.name : r.shortCode}</span>
                      {r.isPlayer && (
                        <span className="text-[9px] font-semibold text-amber-400">YOU</span>
                      )}
                    </div>
                    <span className="font-mono-tabular text-[10px] text-slate-400">
                      {r.position === 1 ? 'LEAD' : `+${r.gapSeconds.toFixed(1)}s`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Science Question Card (Docked to the right side so center road & cyclist stay clear) */}
          {quiz &&
            !isPaused &&
            renderQuizCard(quiz, isF1, isSpeedboat, onAnswerQuestion, OPTION_LETTERS, false)}
        </div>
      </div>

      {/* Bottom Speedometer + Boost Status + Optional Touch Controls */}
      <div className="flex items-end justify-between gap-3">
        {/* Left: Steering Touch Buttons (when enabled) + Speedometer */}
        <div className="flex flex-col gap-2.5">
          {showTouchControls && (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTouchInputChange({ left: true });
                }}
                onPointerUp={() => onTouchInputChange({ left: false })}
                onPointerLeave={() => onTouchInputChange({ left: false })}
                onPointerCancel={() => onTouchInputChange({ left: false })}
                className="flex h-14 w-16 items-center justify-center rounded-xl border border-white/20 bg-slate-950/90 text-white active:bg-amber-500 active:text-slate-950"
                aria-label="Turn Left"
              >
                <ArrowLeft className="h-6 w-6" />
              </button>
              <button
                onPointerDown={(e) => {
                  e.preventDefault();
                  onTouchInputChange({ right: true });
                }}
                onPointerUp={() => onTouchInputChange({ right: false })}
                onPointerLeave={() => onTouchInputChange({ right: false })}
                onPointerCancel={() => onTouchInputChange({ right: false })}
                className="flex h-14 w-16 items-center justify-center rounded-xl border border-white/20 bg-slate-950/90 text-white active:bg-amber-500 active:text-slate-950"
                aria-label="Turn Right"
              >
                <ArrowRight className="h-6 w-6" />
              </button>
            </div>
          )}

          <div className="pointer-events-auto flex items-center gap-4 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-2.5 shadow-lg">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Speed
              </div>
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`font-display font-mono-tabular text-3xl font-bold leading-none sm:text-4xl ${
                    isBoosted
                      ? 'text-sky-400'
                      : isPenalized
                        ? 'text-rose-400'
                        : 'text-white'
                  }`}
                >
                  {telemetry.speedKmh}
                </span>
                <span className="text-xs font-semibold text-slate-400">km/h</span>
              </div>
            </div>

            <div className="h-8 w-px bg-white/10" />

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Status
              </div>
              {isFlingingBack ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400 font-mono-tabular">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  FLUNG BACK {telemetry.meteorFlingRemaining.toFixed(1)}s
                </div>
              ) : isBoosted ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 font-mono-tabular">
                  <Zap className="h-3.5 w-3.5" />
                  {isSpeedboat ? 'HYDRO-JET' : isF1 ? 'ERS/DRS' : 'TURBO'}{' '}
                  {telemetry.boostRemaining.toFixed(1)}s
                </div>
              ) : isPenalized ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-400 font-mono-tabular">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  SLOW {telemetry.penaltyRemaining.toFixed(1)}s
                </div>
              ) : isDrafting ? (
                <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-300">
                  <Zap className="h-3.5 w-3.5" />
                  SLIPSTREAM
                </div>
              ) : (
                <div className="text-xs font-semibold text-emerald-400">RACING</div>
              )}
            </div>

            <div className="hidden sm:block h-8 w-px bg-white/10" />

            <div className="hidden sm:block">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Dodged
              </div>
              <div className="font-mono-tabular text-xs font-bold text-white">
                {telemetry.obstaclesCleared}{' '}
                <span className="text-slate-400 font-normal">
                  ({telemetry.obstaclesHit} hit)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Center subtle keyboard hint on desktop when touch controls hidden */}
        {!showTouchControls && (
          <div className="hidden md:flex items-center gap-4 rounded-lg border border-white/10 bg-slate-950/80 px-3.5 py-1.5 text-[11px] text-slate-300">
            <span>W / Up: Move Forward</span>
            <span>·</span>
            <span>A / D: Steer</span>
            <span>·</span>
            <span>S / Down: Brake</span>
            <span>·</span>
            <span>Space: Jump</span>
            <span>·</span>
            <span>1-4: Quiz</span>
          </div>
        )}

        {/* Right: Touch Jump, Brake & Accelerate Buttons */}
        {showTouchControls && (
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onTouchInputChange({ jump: true });
              }}
              onPointerUp={() => onTouchInputChange({ jump: false })}
              onPointerLeave={() => onTouchInputChange({ jump: false })}
              onPointerCancel={() => onTouchInputChange({ jump: false })}
              className="flex h-14 w-16 flex-col items-center justify-center rounded-xl border border-amber-400/50 bg-slate-950/90 text-amber-300 active:bg-amber-400 active:text-slate-950"
              aria-label="Jump"
            >
              <ChevronUp className="h-5 w-5" />
              <span className="text-[10px] font-bold">JUMP</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onTouchInputChange({ brake: true });
              }}
              onPointerUp={() => onTouchInputChange({ brake: false })}
              onPointerLeave={() => onTouchInputChange({ brake: false })}
              onPointerCancel={() => onTouchInputChange({ brake: false })}
              className="flex h-14 w-16 flex-col items-center justify-center rounded-xl border border-rose-500/40 bg-slate-950/90 text-rose-300 active:bg-rose-500 active:text-white"
              aria-label="Brake"
            >
              <ChevronDown className="h-5 w-5" />
              <span className="text-[10px] font-bold">BRAKE</span>
            </button>
            <button
              onPointerDown={(e) => {
                e.preventDefault();
                onTouchInputChange({ accelerate: true });
              }}
              onPointerUp={() => onTouchInputChange({ accelerate: false })}
              onPointerLeave={() => onTouchInputChange({ accelerate: false })}
              onPointerCancel={() => onTouchInputChange({ accelerate: false })}
              className="flex h-14 w-20 flex-col items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-600/90 text-white active:bg-emerald-400 active:text-slate-950"
              aria-label="Accelerate"
            >
              <ChevronUp className="h-5 w-5" />
              <span className="text-[10px] font-bold">
                {isSpeedboat || isF1 ? 'THROTTLE' : 'PEDAL'}
              </span>
            </button>
          </div>
        )}
      </div>

      {pauseOverlay}
    </div>
  );
};


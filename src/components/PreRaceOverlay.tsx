import React from 'react';
import { Anchor, ArrowLeft, Bot, Flag, Gauge, GraduationCap, Play, Trophy, Users, Zap } from 'lucide-react';
import { getEffectiveEnvironment } from '../data/environments';
import { getDifficultyConfig, GRADE_LEVELS, QUIZ_DIFFICULTIES } from '../data/scienceQuestions';
import {
  EnvironmentConfig,
  FootballClub,
  GameMode,
  PlayerMode,
  QuizDifficulty,
  ScienceGrade,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface PreRaceOverlayProps {
  gameMode: GameMode;
  playerMode: PlayerMode;
  club: FootballClub;
  p2Club?: FootballClub;
  environment: EnvironmentConfig;
  selectedGrade: ScienceGrade;
  selectedDifficulty: QuizDifficulty;
  isBayernLocked: boolean;
  winCount?: number;
  onSelectPlayerMode?: (mode: PlayerMode) => void;
  onSelectGrade: (grade: ScienceGrade) => void;
  onSelectDifficulty: (difficulty: QuizDifficulty) => void;
  onStartRace: () => void;
  onBackToMenu: () => void;
}

const TRACK_BRIEFINGS: Record<string, { cycling: string; f1: string; speedboat: string }> = {
  city: {
    cycling:
      'High-speed downtown avenues with tight traffic cones and sudden water puddles. Hold your line through the urban curves.',
    f1: 'Street circuit power run between city towers. Thread the barriers at 300+ km/h and use DRS boosts to break away.',
    speedboat:
      'High-speed city river regatta surging past downtown towers at up to 400 km/h. Dodge buoys and answer science quizzes to part incoming tsunami waves!',
  },
  mountain: {
    cycling:
      'Steep alpine switchbacks reward steady cadence and smart ramp launches. Save energy for the final climb to the summit arch.',
    f1: 'High-altitude Grand Prix climbing past rocky peaks. Smooth steering through sweeping bends will keep your apex speed high.',
    speedboat:
      'Fast glacial channel slicing between rocky peaks at 400 km/h. Ride wake ramps cleanly and watch for towering tsunami surges.',
  },
  forest: {
    cycling:
      'Fast woodland tarmac framed by towering pines. Watch for damp patches and fallen cones as the peloton surges.',
    f1: 'High-speed forest circuit reminiscent of classic European GP tracks. Stay off the grass kerbs and nail the science boosts.',
    speedboat:
      'Emerald river gorge framed by tall conifers. Thread floating timber booms and hit hydro boosts up to 400 km/h.',
  },
  countryside: {
    cycling:
      'Rolling open farmland with wide sightlines and rhythmic climbs. Ideal terrain for an early breakaway.',
    f1: 'Flowing countryside Grand Prix with long full-throttle straights. Chain ERS boosts together to gap the rival grid.',
    speedboat:
      'Wide sunlit valley waterway built for flat-out 400 km/h hydroplaning. Draft rival wakes and answer quickly when tsunami sirens sound.',
  },
  stadium: {
    cycling:
      'Packed grandstands roar on both sides of the circuit. Put on a show for the fans and sprint hard into the final straight.',
    f1: 'Floodlit stadium circuit surrounded by cheering supporters. Every overtake counts in front of a sold-out crowd.',
    speedboat:
      'Packed aquatic arena lined with cheering grandstands and CaseOh on deck. Hit full 400 km/h trim into the final buoy gate.',
  },
  desert: {
    cycling:
      'Sun-baked canyon highway stretching across arid mesas. Clear the ramps cleanly and keep your speed through the heat.',
    f1: 'Wide desert Grand Prix with blistering straights and sweeping canyon turns. Maximum throttle and sharp science answers win here.',
    speedboat:
      'Deep red-rock reservoir canyon surging at 400 km/h. Carve around reefs and part incoming tsunami walls with quick science answers.',
  },
  coastal: {
    cycling:
      'Oceanfront boardwalks and sea-breeze straights beside bright coastal cliffs. Watch for water hazards near the shoreline.',
    f1: 'Riviera waterfront Grand Prix along the harbor seawall. Precision braking and clean exits separate first from fifth.',
    speedboat:
      'Riviera offshore channel flanked by palms and sea cliffs. Carve the surf at 400 km/h and launch off yellow pontoon ramps.',
  },
  snow: {
    cycling:
      'Crisp alpine pass flanked by snowdrifts and evergreens. Keep your bike balanced around icy puddles and sharp markers.',
    f1: 'Sub-zero mountain circuit under crisp winter light. Stay smooth on steering inputs and launch over hazards cleanly.',
    speedboat:
      'Icy fjord regatta cutting between snow-capped peaks at 400 km/h. Steer clear of floating hazards and cancel any tsunami surge.',
  },
  night: {
    cycling:
      'Neon-lit midnight criterium under glowing streetlamps. Stay focused on upcoming cones and grab every science boost.',
    f1: 'Night Grand Prix under dramatic circuit floodlights. Bright sparks, roaring fans, and 300+ km/h science-fueled overtaking.',
    speedboat:
      'Floodlit midnight bay regatta with glowing buoys and roaring twin outboards at 400 km/h. Stay sharp for tsunami warnings in the dark!',
  },
  ocean: {
    cycling:
      'Boardwalk causeway across sparkling turquoise ocean swells, lighthouses, and tropical volcanic islands.',
    f1: 'Trans-oceanic causeway Grand Prix flanked by moored yachts, tropical islands, and endless azure horizon.',
    speedboat:
      'Open Pacific offshore regatta at 400 km/h across sparkling blue swells! Dodge reefs, jump pontoon ramps, and answer science quizzes to part incoming tsunami waves!',
  },
};

export const PreRaceOverlay: React.FC<PreRaceOverlayProps> = ({
  gameMode,
  playerMode,
  club,
  p2Club,
  environment,
  selectedGrade,
  selectedDifficulty,
  isBayernLocked,
  winCount = 0,
  onSelectPlayerMode,
  onSelectGrade,
  onSelectDifficulty,
  onStartRace,
  onBackToMenu,
}) => {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const is2P = playerMode === '2p';
  const effectiveEnv = getEffectiveEnvironment(environment, gameMode);
  const briefing = TRACK_BRIEFINGS[environment.id]?.[gameMode] ?? environment.description;
  const activeGradeInfo = GRADE_LEVELS.find((g) => g.grade === selectedGrade) ?? GRADE_LEVELS[3];
  const activeDifficultyInfo = getDifficultyConfig(selectedDifficulty);

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-end justify-center bg-slate-950/45 p-4 sm:items-center sm:p-6">
      <div className="custom-scroll max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/94 p-6 shadow-2xl">
        {/* Quiet unboxed kicker */}
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-400">
          <span>{isSpeedboat ? 'Starting Buoys' : 'Starting Grid'}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span className="text-slate-200">{environment.name}</span>
          <span className="text-slate-500" aria-hidden="true">·</span>
          <span
            className={
              isSpeedboat ? 'text-cyan-400' : isF1 ? 'text-rose-400' : 'text-amber-300'
            }
          >
            {isSpeedboat
              ? 'Speedboat · 400 km/h'
              : isF1
                ? 'Formula 1 · 390 km/h'
                : 'Road Cycling'}
          </span>
          {is2P && (
            <>
              <span className="text-slate-500" aria-hidden="true">·</span>
              <span className="text-emerald-400">2P Human vs Human · No AI</span>
            </>
          )}
        </div>

        {/* Team / Club Header */}
        <div className="mt-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <ClubBadge club={club} size="md" />
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-bold tracking-tight text-white text-balance">
                {is2P && p2Club
                  ? `${club.shortCode} vs ${p2Club.shortCode}`
                  : isSpeedboat
                    ? `${club.name} Ready on Water`
                    : isF1
                      ? `${club.name} Ready on Grid`
                      : `Ride for ${club.name}`}
              </h2>
              <p className="mt-0.5 truncate text-xs text-slate-400">
                {is2P && p2Club
                  ? `P1 ${club.name} · P2 ${p2Club.name} (Zero AI Racers)`
                  : `${club.leagueLabel} · ${club.country}`}
              </p>
            </div>
          </div>
          {is2P && p2Club && <ClubBadge club={p2Club} size="md" />}
        </div>

        {/* Quick 1P / 2P (No AI) Switch on Starting Grid */}
        {onSelectPlayerMode && (
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={() => onSelectPlayerMode('1p')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
                !is2P
                  ? 'border-sky-400 bg-sky-500 text-slate-950'
                  : 'border-white/15 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>1 Player (vs 4 AI)</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectPlayerMode('2p')}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
                is2P
                  ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                  : 'border-white/15 bg-slate-900 text-slate-300 hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>2 Players (No AI)</span>
            </button>
          </div>
        )}

        {/* Grade Selection Before Race */}
        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <GraduationCap className="h-4 w-4 text-sky-400" />
              <span>Select Science Grade</span>
            </div>
            <span className="text-xs font-semibold text-sky-400">
              {activeGradeInfo.label}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {GRADE_LEVELS.map((item) => {
              const active = item.grade === selectedGrade;
              return (
                <button
                  key={item.grade}
                  type="button"
                  onClick={() => onSelectGrade(item.grade)}
                  className={`flex h-10 items-center justify-center rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-500 text-slate-950 shadow'
                      : 'border-white/15 bg-slate-900 text-slate-300 hover:border-white/30 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-xs text-slate-400">
            Topics: {activeGradeInfo.topicSummary}
          </p>
        </div>

        {/* Quiz Difficulty Selection Before Race */}
        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Gauge className="h-4 w-4 text-amber-400" />
              <span>Quiz Difficulty</span>
            </div>
            <span className="text-xs font-semibold text-amber-400">
              {activeDifficultyInfo.label} · {activeDifficultyInfo.frequencyLabel}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {QUIZ_DIFFICULTIES.map((diff) => {
              const active = diff.id === selectedDifficulty;
              return (
                <button
                  key={diff.id}
                  type="button"
                  onClick={() => onSelectDifficulty(diff.id)}
                  className={`flex flex-col items-center justify-center rounded-lg border px-2 py-2 text-center transition-colors ${
                    active
                      ? 'border-amber-400 bg-amber-500 text-slate-950 shadow'
                      : 'border-white/15 bg-slate-900 text-slate-300 hover:border-white/30 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span className="text-xs font-bold">{diff.label}</span>
                  <span
                    className={`mt-0.5 text-[10px] font-medium ${
                      active ? 'text-slate-900' : 'text-slate-400'
                    }`}
                  >
                    {diff.frequencyLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-xs text-slate-400">
            {activeDifficultyInfo.description}
          </p>
        </div>

        {/* Pre-Race Briefing Message */}
        <div className="mt-4 border-t border-white/10 pt-4">
          <p className="text-sm leading-relaxed text-slate-200">{briefing}</p>
          <p className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed text-slate-300">
            <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>
              Answer {activeGradeInfo.label} Science Quiz questions for a{' '}
              <strong className="text-white">
                {isSpeedboat
                  ? '5s Hydro Boost (400 km/h)'
                  : isF1
                    ? '5s ERS + DRS Boost (390 km/h)'
                    : '5s Turbo Boost'}
              </strong>{' '}
              {isSpeedboat
                ? 'and to part incoming Tsunami waves!'
                : is2P
                  ? 'on your side of the split screen.'
                  : 'to surge ahead of the pack.'}
            </span>
          </p>
          {!is2P && isBayernLocked && (
            <p className="mt-2 flex items-start gap-2 text-xs leading-relaxed text-amber-200">
              <Trophy className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                Win 3 races in 1st place to unlock FC Bayern Munich ({Math.min(winCount, 3)}/3 wins).
              </span>
            </p>
          )}
        </div>

        {/* Clean Unboxed Race Specs & Controls */}
        <div className="mt-4 grid grid-cols-3 gap-4 border-t border-white/10 pt-4 text-xs">
          <div>
            <div className="text-slate-400">Distance</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
              {effectiveEnv.trackLengthMeters} m
            </div>
          </div>
          <div>
            <div className="text-slate-400">Time Limit</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-white">
              {effectiveEnv.timeLimitSeconds} s
            </div>
          </div>
          <div>
            <div className="text-slate-400">Quiz Setup</div>
            <div className="mt-0.5 font-mono-tabular text-sm font-bold text-sky-400">
              G{selectedGrade} · {activeDifficultyInfo.label}
            </div>
          </div>
        </div>

        {is2P ? (
          <div className="mt-3 space-y-1 text-xs text-slate-300">
            <div>
              <strong className="text-amber-300">P1 (Left):</strong> W/S/A/D · Space Jump · 1–4 Quiz
            </div>
            <div>
              <strong className="text-sky-300">P2 (Right):</strong> Arrow Keys · / or RShift Jump ·
              7–0 (or Numpad 1–4) Quiz
            </div>
          </div>
        ) : (
          <div className="mt-3 text-xs text-slate-400">
            Controls: W / Up to accelerate · A / D to steer · Space to jump · 1–4 to answer quiz
          </div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            onClick={onBackToMenu}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Menu</span>
          </button>

          <button
            onClick={onStartRace}
            className={`flex h-12 flex-1 items-center justify-center gap-2.5 rounded-xl px-6 text-sm font-bold shadow-lg transition-colors sm:flex-initial ${
              isSpeedboat
                ? 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
                : isF1
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
            }`}
          >
            {isSpeedboat ? (
              <Anchor className="h-4 w-4" />
            ) : isF1 ? (
              <Flag className="h-4 w-4" />
            ) : (
              <Play className="h-4 w-4 fill-slate-950" />
            )}
            <span>
              {isSpeedboat ? 'Launch Regatta' : isF1 ? 'Lights Out & Race' : 'Start Race'}
            </span>
          </button>
        </div>

        <div className="mt-2.5 text-center text-[11px] text-slate-500 sm:text-right">
          Press Enter or Space to start
        </div>
      </div>
    </div>
  );
};


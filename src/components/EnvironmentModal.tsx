import React, { useRef } from 'react';
import {
  Anchor,
  ArrowLeft,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  MoonStar,
  Mountain,
  Snowflake,
  Sun,
  SunMedium,
  Trees,
  Trophy,
  Waves,
} from 'lucide-react';
import { ENVIRONMENTS, getEffectiveEnvironment } from '../data/environments';
import { EnvironmentConfig, EnvironmentId, GameMode } from '../types/game';

interface EnvironmentModalProps {
  gameMode: GameMode;
  selectedEnv: EnvironmentConfig;
  onSelectEnv: (env: EnvironmentConfig) => void;
  onClose: () => void;
}

const ENV_ICONS: Record<EnvironmentId, React.ReactNode> = {
  city: <Building2 className="h-5 w-5 text-sky-400" />,
  mountain: <Mountain className="h-5 w-5 text-amber-400" />,
  forest: <Trees className="h-5 w-5 text-emerald-400" />,
  countryside: <Sun className="h-5 w-5 text-lime-400" />,
  stadium: <Trophy className="h-5 w-5 text-rose-400" />,
  desert: <SunMedium className="h-5 w-5 text-orange-400" />,
  coastal: <Waves className="h-5 w-5 text-cyan-400" />,
  ocean: <Anchor className="h-5 w-5 text-sky-400" />,
  snow: <Snowflake className="h-5 w-5 text-sky-300" />,
  night: <MoonStar className="h-5 w-5 text-violet-400" />,
};

export const EnvironmentModal: React.FC<EnvironmentModalProps> = ({
  gameMode,
  selectedEnv,
  onSelectEnv,
  onClose,
}) => {
  const railRef = useRef<HTMLDivElement | null>(null);

  const scrollRail = (dir: -1 | 1) => {
    railRef.current?.scrollBy({ left: dir * 480, behavior: 'smooth' });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Header */}
      <div className="pointer-events-auto flex items-center justify-between gap-4 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 transition-colors hover:bg-slate-700"
            aria-label="Back to Menu"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-lg font-bold text-white sm:text-xl">
              SELECT RACING ENVIRONMENT
            </h2>
            <p className="text-xs text-slate-400">
              {gameMode === 'speedboat'
                ? '1v1 Boat mode converts all courses into 400 km/h wave waterways'
                : `${ENVIRONMENTS.length} courses · Preview each 3D track live before racing`}
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
        >
          Confirm Track
        </button>
      </div>

      {/* Bottom Horizontal Scrollable Environment Rail */}
      <div className="pointer-events-auto mx-auto w-full max-w-6xl rounded-2xl border border-white/15 bg-slate-950/92 p-3.5 shadow-2xl">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <div className="text-xs font-medium text-slate-300">
            Selected: <span className="font-bold text-white">{selectedEnv.name}</span>{' '}
            <span className="text-slate-400">· {selectedEnv.subtitle}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollRail(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
              aria-label="Scroll courses left"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollRail(1)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
              aria-label="Scroll courses right"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={railRef}
          className="custom-scroll flex gap-3 overflow-x-auto pb-1.5"
        >
          {ENVIRONMENTS.map((env) => {
            const active = env.id === selectedEnv.id;
            return (
              <button
                key={env.id}
                onClick={() => onSelectEnv(env)}
                className={`flex w-[228px] shrink-0 flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/12'
                    : 'border-white/10 bg-slate-900/90 hover:border-white/25 hover:bg-slate-800/80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-950/80">
                      {ENV_ICONS[env.id]}
                    </span>
                    {active && (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-slate-950">
                        <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                    )}
                  </div>

                  <div className="mt-2.5 text-sm font-bold text-white">{env.name}</div>
                  <div className="text-[11px] font-medium text-amber-400/90">{env.subtitle}</div>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-400">
                    {env.description}
                  </p>
                </div>

                <div className="font-mono-tabular mt-3 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-slate-300">
                  <span>{getEffectiveEnvironment(env, gameMode).trackLengthMeters}m</span>
                  <span>{env.elevationGain}</span>
                  <span>{env.roadDifficulty}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

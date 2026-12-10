import React from 'react';
import { ArrowLeft, Gamepad2, Smartphone, Users, Zap, AlertTriangle } from 'lucide-react';
import { GameMode } from '../types/game';

interface HowToPlayModalProps {
  gameMode: GameMode;
  onClose: () => void;
}

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({ gameMode, onClose }) => {
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4 sm:p-6">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 hover:bg-slate-700"
              aria-label="Back to Menu"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
              HOW TO PLAY
            </h2>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Got It
          </button>
        </div>

        <div className="custom-scroll space-y-5 overflow-y-auto p-5 text-sm text-slate-300">
          {/* Controls Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
              <div className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
                <Gamepad2 className="h-4 w-4 text-sky-400" />
                1-Player Desktop Controls
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Move Forward</span>
                  <span className="font-mono-tabular font-bold text-white">W or Arrow Up</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Brake / Slow Down</span>
                  <span className="font-mono-tabular font-bold text-white">S or Arrow Down</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Steer Left / Right</span>
                  <span className="font-mono-tabular font-bold text-white">A / D or Left / Right</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Jump</span>
                  <span className="font-mono-tabular font-bold text-white">Space</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Quick Quiz Answer</span>
                  <span className="font-mono-tabular font-bold text-amber-400">Keys 1, 2, 3, 4</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Pause Race</span>
                  <span className="font-mono-tabular font-bold text-white">P or Esc</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
              <div className="mb-3 flex items-center gap-2 font-display text-base font-bold text-white">
                <Smartphone className="h-4 w-4 text-emerald-400" />
                Mobile &amp; Touch Controls
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Use the on-screen <strong>Left / Right</strong> steering buttons and{' '}
                <strong>Accelerate / Brake / Jump</strong> pedals. Tap any multiple-choice option
                directly to answer science questions mid-race!
              </p>
              <p className="mt-2.5 text-xs text-slate-400">
                You can also toggle touch controls anytime during a race from the top HUD bar.
              </p>
            </div>
          </div>

          {/* 2-Player 1v1 Boat Mode (Human vs Human, No AI) */}
          <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/25 p-4">
            <div className="mb-2 flex items-center gap-2 font-display text-base font-bold text-cyan-300">
              <Users className="h-4 w-4" />
              1v1 Boat Only Split Screen (Human vs Human · No AI)
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Head-to-head <strong>1v1</strong> mode is <strong>Boat Only</strong>! Race twin 400
              km/h offshore speedboats across dynamic ocean waves with zero AI bots. Each player
              gets their own camera viewport, wave hop, tsunami hazard quizzes, and turbo boosts.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-amber-400/25 bg-slate-950/70 p-3">
                <div className="font-bold text-amber-300">Player 1 Boat (Left Screen)</div>
                <div className="mt-1 space-y-1 text-slate-300">
                  <div>Move Forward / Slow: <strong className="text-white">W / S</strong></div>
                  <div>Steer Left / Right: <strong className="text-white">A / D</strong></div>
                  <div>Wave Hop: <strong className="text-white">Space</strong></div>
                  <div>Quiz Answer: <strong className="text-amber-300">Keys 1, 2, 3, 4</strong></div>
                </div>
              </div>
              <div className="rounded-lg border border-sky-400/25 bg-slate-950/70 p-3">
                <div className="font-bold text-sky-300">Player 2 Boat (Right Screen)</div>
                <div className="mt-1 space-y-1 text-slate-300">
                  <div>Move Forward / Slow: <strong className="text-white">Arrow Up / Down</strong></div>
                  <div>Steer Left / Right: <strong className="text-white">Arrow Left / Right</strong></div>
                  <div>Wave Hop: <strong className="text-white">/ , Right Shift, or Numpad 0</strong></div>
                  <div>Quiz Answer: <strong className="text-sky-300">Keys 7, 8, 9, 0 (or Numpad 1–4)</strong></div>
                </div>
              </div>
            </div>
          </div>

          {/* Science Quiz Mechanics */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <h3 className="font-display text-base font-bold text-white">
              Science Question Boost System
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Before each race, pick your <strong>Science Grade (1–6)</strong> and{' '}
              <strong>Quiz Difficulty</strong> (Easy for fewer questions, Normal for balanced
              pacing, or Hard for rapid-fire questions). During the race, questions from Physics,
              Biology, Chemistry, Astronomy, and General Science appear on screen with a countdown
              timer.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3">
                <Zap className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <div className="text-xs font-bold text-emerald-300">
                    {isSpeedboat
                      ? 'Correct Answer: 5s Hydro-Jet Boost'
                      : isF1
                        ? 'Correct Answer: 5s ERS + DRS Boost'
                        : 'Correct Answer: 5s Turbo Boost'}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    {isSpeedboat
                      ? 'Fires twin hydro-jet thrusters up to 400 km/h across ocean waves!'
                      : isF1
                        ? 'Triggers a 5-second aerodynamic ERS + DRS surge (up to 390 km/h) so you can rocket past rival F1 cars!'
                        : 'Triggers a 5-second aerodynamic speed surge (~100 km/h) so you can overtake rivals and climb hills effortlessly!'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
                <div>
                  <div className="text-xs font-bold text-rose-300">
                    Wrong Answer: 3s Speed Penalty
                  </div>
                  <div className="mt-0.5 text-xs text-slate-300">
                    Reduces your speed for 3 seconds and reveals the correct answer so you learn as
                    you race!
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Track Obstacles & Meteors / Tsunamis */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <h3 className="font-display text-base font-bold text-white">
              {isSpeedboat
                ? 'Ocean Hazards, Wave Ramps & Tsunamis'
                : 'Track Obstacles, Ramps & Meteors'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {isSpeedboat
                ? 'Steer around floating buoys, sea rocks, and logs or hop over wave ramps! When a towering Tsunami approaches, answer the Science Quiz fast to cancel the wave or get flung backward!'
                : `Watch the road ahead! Steer left or right or jump over traffic cones, road barriers, fallen logs, granite rocks, and slippery water puddles. Hitting an obstacle flicks your ${
                    isF1 ? 'F1 car' : 'bicycle'
                  } upward and slows you down—or aim for the bright yellow ramps for bigger air! Answer Meteor Warning quizzes quickly to cancel incoming meteors.`}
            </p>
          </div>

          {/* Rival Grid / 1v1 Boat */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <h3 className="font-display text-base font-bold text-white">
              {isSpeedboat
                ? '1v1 Boat Regatta & Wake Draft'
                : isF1
                  ? 'F1 Mode & Aerodynamic Slipstream'
                  : 'Rival Cyclists & Slipstream Drafting'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              {isSpeedboat
                ? '1v1 mode puts Player 1 and Player 2 head-to-head in offshore speedboats with zero AI! Tuck into your rival’s wake slipstream to gain extra speed across the swells.'
                : `In 1-Player mode you race against 4 rival ${
                    isF1 ? 'F1 drivers' : 'club cyclists'
                  }! Win 3 first-place races in 1-Player mode to unlock `}
              {!isSpeedboat && (
                <>
                  <strong className="text-amber-300">FC Bayern Munich</strong>! Switch to{' '}
                  <strong className="text-cyan-300">1v1 Boat Only</strong> anytime to race a
                  friend head-to-head on water!
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};


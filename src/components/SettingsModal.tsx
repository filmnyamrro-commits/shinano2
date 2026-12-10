import React from 'react';
import { ArrowLeft, Bot, Globe, Monitor, Music, Users, Volume2, VolumeX } from 'lucide-react';
import { AudioSettings, GraphicsQuality, PlayerMode } from '../types/game';

interface SettingsModalProps {
  settings: AudioSettings;
  playerMode: PlayerMode;
  graphicsQuality: GraphicsQuality;
  onChange: (next: AudioSettings) => void;
  onPlayerModeChange: (mode: PlayerMode) => void;
  onOpenOnlineLobby?: () => void;
  onGraphicsQualityChange: (quality: GraphicsQuality) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: {
  id: GraphicsQuality;
  label: string;
  sublabel: string;
}[] = [
  { id: 'high', label: 'High', sublabel: 'HiDPI · 2K Shadows' },
  { id: 'standard', label: 'Performance', sublabel: '1× · Fast FPS' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  playerMode,
  graphicsQuality,
  onChange,
  onPlayerModeChange,
  onOpenOnlineLobby,
  onGraphicsQualityChange,
  onClose,
}) => {
  const is2P = playerMode === '2p';
  const isOnline = playerMode === 'online';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/78 p-4 sm:p-6">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 hover:bg-slate-700"
              aria-label="Back to Menu"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h2 className="font-display text-xl font-bold text-white">GAME &amp; AUDIO SETTINGS</h2>
          </div>

          <button
            onClick={onClose}
            className="whitespace-nowrap shrink-0 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Save
          </button>
        </div>

        <div className="custom-scroll max-h-[82vh] space-y-4 overflow-y-auto p-5">
          {/* Graphics Quality Setting (High / Performance) */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold text-white">
                <Monitor className="h-4 w-4 text-sky-400" />
                Graphics Quality
              </span>
              <span className="text-xs font-semibold text-sky-400">
                {graphicsQuality === 'high' ? 'Native HiDPI' : 'Fast Frame Rate'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = graphicsQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onGraphicsQualityChange(opt.id)}
                    className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className="text-xs font-bold whitespace-nowrap">{opt.label}</span>
                    <span className="text-[10px] text-slate-400">{opt.sublabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Race Players Setting: 1P vs AI vs 2P Human vs Human (No AI) */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-bold text-white">
                <Users className="h-4 w-4 text-amber-400" />
                Race Players
              </span>
              <span className="text-xs font-semibold text-amber-400">
                {isOnline
                  ? 'Online · Real Users'
                  : is2P
                    ? '1v1 Boat Only · No AI'
                    : '1 Player · vs 4 AI'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => onPlayerModeChange('1p')}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                  playerMode === '1p'
                    ? 'border-amber-400 bg-amber-500/15 text-white'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                  <Bot className="h-3.5 w-3.5 text-sky-400" />
                  1 Player (vs AI)
                </span>
                <span className="text-[11px] text-slate-400">
                  Race 4 AI in Cycling or F1
                </span>
              </button>

              <button
                type="button"
                onClick={() => onPlayerModeChange('2p')}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                  is2P
                    ? 'border-cyan-400 bg-cyan-500/15 text-white'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                  <Users className="h-3.5 w-3.5 text-cyan-400" />
                  1v1 Boat (Local)
                </span>
                <span className="text-[11px] text-slate-400">
                  Local split-screen speedboats
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onOpenOnlineLobby) {
                    onOpenOnlineLobby();
                  } else {
                    onPlayerModeChange('online');
                  }
                }}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                  isOnline
                    ? 'border-emerald-400 bg-emerald-500/15 text-white'
                    : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold whitespace-nowrap">
                  <Globe className="h-3.5 w-3.5 text-emerald-400" />
                  Online Match
                </span>
                <span className="text-[11px] text-slate-400">
                  Race real users live across devices
                </span>
              </button>
            </div>

            {is2P && (
              <div className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-lg border border-cyan-500/25 bg-cyan-950/25 px-3 py-2 text-[11px] text-slate-200 sm:grid-cols-2">
                <div>
                  <span className="font-bold text-amber-300">P1 Boat (Left): </span>
                  W Forward · S Slow · A/D Steer · Space · 1–4
                </div>
                <div>
                  <span className="font-bold text-sky-300">P2 Boat (Right): </span>
                  Up Forward · Arrows · / Jump · 7–0
                </div>
              </div>
            )}
          </div>

          {/* Mute / Unmute Toggle */}
          <div className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="flex items-center gap-3">
              {settings.muted ? (
                <VolumeX className="h-5 w-5 text-rose-400" />
              ) : (
                <Volume2 className="h-5 w-5 text-emerald-400" />
              )}
              <div>
                <div className="text-sm font-bold text-white">Master Audio</div>
                <div className="text-xs text-slate-400">
                  {settings.muted ? 'All game audio is muted' : 'Music and racing SFX active'}
                </div>
              </div>
            </div>

            <button
              onClick={() => onChange({ ...settings, muted: !settings.muted })}
              className={`whitespace-nowrap shrink-0 rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                settings.muted
                  ? 'bg-rose-500 text-white hover:bg-rose-400'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              {settings.muted ? 'Unmute' : 'Mute'}
            </button>
          </div>

          {/* Music Volume */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <Music className="h-4 w-4 text-sky-400" />
                Music Volume
              </span>
              <span className="font-mono-tabular text-xs font-bold text-amber-400">
                {Math.round(settings.musicVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.musicVolume}
              onChange={(e) =>
                onChange({ ...settings, musicVolume: parseFloat(e.target.value) })
              }
              className="h-2 w-full cursor-pointer accent-amber-500"
            />
          </div>

          {/* Sound Effects Volume */}
          <div className="rounded-xl border border-white/10 bg-slate-950/70 p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                Sound Effects Volume
              </span>
              <span className="font-mono-tabular text-xs font-bold text-amber-400">
                {Math.round(settings.sfxVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) =>
                onChange({ ...settings, sfxVolume: parseFloat(e.target.value) })
              }
              className="h-2 w-full cursor-pointer accent-amber-500"
            />
            <p className="mt-2 text-[11px] text-slate-400">
              Controls bicycle chain clicks, F1 &amp; speedboat V8 engines, water spray, tsunami alerts, and crowd cheering.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};


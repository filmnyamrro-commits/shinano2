import React, { useState } from 'react';
import { ArrowLeft, Check, RotateCcw, Shuffle } from 'lucide-react';
import {
  CyclistCustomization,
  FootballClub,
  FrameStyle,
  GameMode,
  JerseyPattern,
  PlayerMode,
  TireCompound,
  VisorStyle,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface CustomizeModalProps {
  gameMode: GameMode;
  playerMode?: PlayerMode;
  activeSlot?: 1 | 2;
  onChangeSlot?: (slot: 1 | 2) => void;
  customization: CyclistCustomization;
  selectedClub: FootballClub;
  onChange: (next: CyclistCustomization) => void;
  onClose: () => void;
}

type CustomTab = 'player' | 'bike' | 'jersey' | 'kit';

const COLOR_SWATCHES = [
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#2563eb',
  '#8b5cf6',
  '#ec4899',
  '#f8fafc',
  '#64748b',
  '#111827',
];

const RIM_SWATCHES = [
  '#1e2430',
  '#cbd5e1',
  '#f59e0b',
  '#06b6d4',
  '#ef4444',
  '#10b981',
  '#8b5cf6',
  '#f8fafc',
];

const SKIN_TONES = [
  { hex: '#f5d0b5', label: 'Fair' },
  { hex: '#e5b895', label: 'Light' },
  { hex: '#d9a07c', label: 'Warm' },
  { hex: '#b67852', label: 'Tan' },
  { hex: '#8c5535', label: 'Deep' },
  { hex: '#593320', label: 'Rich' },
];

const VISOR_STYLES: { id: VisorStyle; label: string; previewHex: string }[] = [
  { id: 'obsidian', label: 'Obsidian', previewHex: '#0b1528' },
  { id: 'gold', label: '24K Gold', previewHex: '#f59e0b' },
  { id: 'cyan', label: 'Cyan Iridium', previewHex: '#06b6d4' },
  { id: 'emerald', label: 'Emerald', previewHex: '#10b981' },
  { id: 'ruby', label: 'Ruby Red', previewHex: '#ef4444' },
  { id: 'clear', label: 'Clear', previewHex: '#dbeafe' },
];

const TIRE_COMPOUNDS: { id: TireCompound; label: string; dotHex: string }[] = [
  { id: 'soft', label: 'Soft Red', dotHex: '#ef4444' },
  { id: 'medium', label: 'Medium Yellow', dotHex: '#eab308' },
  { id: 'hard', label: 'Hard White', dotHex: '#f8fafc' },
  { id: 'inter', label: 'Inter Green', dotHex: '#22c55e' },
  { id: 'wet', label: 'Wet Blue', dotHex: '#3b82f6' },
  { id: 'slick', label: 'Pro Gum', dotHex: '#94a3b8' },
];

const STATURE_OPTIONS: { value: number; label: string }[] = [
  { value: 0.92, label: 'Compact' },
  { value: 1.0, label: 'Athletic' },
  { value: 1.08, label: 'Pro Power' },
];

const QUICK_NUMBERS = ['1', '7', '10', '23', '44', '99'];

const FRAME_STYLES: { id: FrameStyle; label: string; desc: string }[] = [
  { id: 'aero-road', label: 'Aero Road', desc: 'Sculpted carbon tubes & drop bars' },
  { id: 'mountain-trail', label: 'Mountain Trail', desc: 'Wide flat bars & rugged tires' },
  { id: 'classic-track', label: 'Classic Track', desc: 'Sleek chromoly & silver rims' },
  { id: 'time-trial', label: 'Time Trial', desc: 'Aero bullhorn bars & rear disc' },
];

const JERSEY_PATTERNS: { id: JerseyPattern; label: string }[] = [
  { id: 'stripes', label: 'Vertical Stripes' },
  { id: 'hoops', label: 'Horizontal Hoops' },
  { id: 'sash', label: 'Diagonal Sash' },
  { id: 'chevron', label: 'Chest Band' },
  { id: 'halves', label: 'Two-Tone Halves' },
  { id: 'solid', label: 'Solid Pro Trim' },
];

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const CustomizeModal: React.FC<CustomizeModalProps> = ({
  gameMode,
  playerMode = '1p',
  activeSlot = 1,
  onChangeSlot,
  customization,
  selectedClub,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<CustomTab>('player');
  const isF1 = gameMode === 'f1';
  const isSpeedboat = gameMode === 'speedboat';
  const isVehicle = isF1 || isSpeedboat;

  const update = (patch: Partial<CyclistCustomization>) => {
    onChange({ ...customization, ...patch });
  };

  const handleRandomize = () => {
    const primary = pickRandom(COLOR_SWATCHES);
    const secondary = pickRandom(COLOR_SWATCHES.filter((c) => c !== primary));
    const accent = pickRandom(COLOR_SWATCHES.filter((c) => c !== primary && c !== secondary));
    onChange({
      ...customization,
      raceNumber: String(1 + Math.floor(Math.random() * 99)),
      skinTone: pickRandom(SKIN_TONES).hex,
      riderScale: pickRandom(STATURE_OPTIONS).value,
      visorStyle: pickRandom(VISOR_STYLES).id,
      bikeColor: primary,
      frameStyle: pickRandom(FRAME_STYLES).id,
      rimColor: pickRandom(RIM_SWATCHES),
      tireCompound: pickRandom(TIRE_COMPOUNDS).id,
      helmetColor: pickRandom(COLOR_SWATCHES),
      jerseyPrimary: primary,
      jerseySecondary: secondary,
      jerseyAccent: accent,
      jerseyPattern: pickRandom(JERSEY_PATTERNS).id,
      useClubColors: false,
      shortsColor: pickRandom(['#111827', '#1e293b', '#f8fafc', primary]),
      shoesColor: pickRandom(COLOR_SWATCHES),
      glovesColor: pickRandom(COLOR_SWATCHES),
      socksColor: pickRandom(['#f8fafc', '#111827', accent, primary]),
    });
  };

  const handleReset = () => {
    onChange({
      playerName: activeSlot === 2 ? 'Player 2' : '',
      raceNumber: activeSlot === 2 ? '22' : '10',
      skinTone: '#d9a07c',
      riderScale: 1.0,
      visorStyle: 'obsidian',
      rimColor: '#1e2430',
      tireCompound: isF1 ? 'soft' : 'slick',
      socksColor: '#f8fafc',
      bikeColor: activeSlot === 2 ? selectedClub.primaryColor : '#ef4444',
      frameStyle: 'aero-road',
      helmetColor: activeSlot === 2 ? selectedClub.secondaryColor : '#f8fafc',
      jerseyPrimary: selectedClub.primaryColor,
      jerseySecondary: selectedClub.secondaryColor,
      jerseyAccent: selectedClub.accentColor,
      jerseyPattern: selectedClub.pattern,
      useClubColors: true,
      shortsColor: '#111827',
      shoesColor: '#f8fafc',
      glovesColor: '#111827',
    });
  };

  const renderSwatches = (
    activeHex: string,
    onPick: (hex: string) => void,
    palette: string[] = COLOR_SWATCHES
  ) => (
    <div className="flex flex-wrap items-center gap-1.5">
      {palette.map((hex) => {
        const selected = activeHex.toLowerCase() === hex.toLowerCase();
        const isLight = hex.toLowerCase() === '#f8fafc' || hex.toLowerCase() === '#cbd5e1';
        return (
          <button
            key={hex}
            type="button"
            onClick={() => onPick(hex)}
            className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-transform hover:scale-105 ${
              selected ? 'border-amber-400 ring-2 ring-amber-400/50' : 'border-white/20'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`Select color ${hex}`}
          >
            {selected && (
              <Check className={`h-3.5 w-3.5 ${isLight ? 'text-slate-950' : 'text-white'}`} />
            )}
          </button>
        );
      })}
      <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-2 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0">
        <span>Custom</span>
        <input
          type="color"
          value={activeHex}
          onChange={(e) => onPick(e.target.value)}
          className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
        />
      </label>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-6">
      {/* Top Bar leaving center 3D vehicle completely unobstructed */}
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/15 bg-slate-950/90 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-800 text-slate-200 transition-colors hover:bg-slate-700"
            aria-label="Back to Menu"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-lg font-bold text-white sm:text-xl">
              {isSpeedboat
                ? 'CUSTOMIZE PILOT & SPEEDBOAT'
                : isF1
                  ? 'CUSTOMIZE F1 DRIVER & CAR'
                  : 'CUSTOMIZE PLAYER & BICYCLE'}
            </h2>
            <p className="text-xs text-slate-400">
              {isSpeedboat
                ? 'Live 3D preview updates immediately as you tailor pilot, hull paint, props & marine kit'
                : 'Live 3D preview updates immediately as you tailor athlete, paint, wheels & kit'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {playerMode === '2p' && onChangeSlot && (
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/15 bg-slate-900 p-0.5">
              <button
                type="button"
                onClick={() => onChangeSlot(1)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  activeSlot === 1
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Player 1
              </button>
              <button
                type="button"
                onClick={() => onChangeSlot(2)}
                className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  activeSlot === 2
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Player 2
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={handleRandomize}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 text-xs font-semibold text-sky-300 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>Randomize</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-slate-800 px-3 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg bg-amber-500 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>

      {/* Bottom Dock (keeps center viewport open to inspect 3D vehicle) */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl rounded-2xl border border-white/15 bg-slate-950/92 p-4 shadow-2xl">
        {/* Category Tabs */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              isSpeedboat
                ? [
                    { id: 'player', label: 'Pilot & Helmet' },
                    { id: 'bike', label: 'Hull & Outboards' },
                    { id: 'jersey', label: 'Livery & Trim' },
                    { id: 'kit', label: 'Marine Suit & Gloves' },
                  ]
                : isF1
                  ? [
                      { id: 'player', label: 'Driver & Helmet' },
                      { id: 'bike', label: 'Chassis & Wheels' },
                      { id: 'jersey', label: 'Livery & Trim' },
                      { id: 'kit', label: 'Race Suit & Gloves' },
                    ]
                  : [
                      { id: 'player', label: 'Player & Helmet' },
                      { id: 'bike', label: 'Frame & Wheels' },
                      { id: 'jersey', label: 'Jersey & Patterns' },
                      { id: 'kit', label: 'Shorts, Shoes & Socks' },
                    ]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as CustomTab)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  tab === t.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <ClubBadge club={selectedClub} size="sm" />
            <span className="hidden sm:inline font-medium">
              {customization.playerName.trim() || selectedClub.name} #{customization.raceNumber}
            </span>
          </div>
        </div>

        {/* Tab 1: Player Identity, Build, Skin, Helmet & Visor */}
        {tab === 'player' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    {isSpeedboat ? 'Pilot Name' : isF1 ? 'Driver Name' : 'Rider Name'}
                  </label>
                  <input
                    type="text"
                    maxLength={12}
                    value={customization.playerName}
                    onChange={(e) => update({ playerName: e.target.value })}
                    placeholder={selectedClub.name}
                    className="h-9 w-full rounded-lg border border-white/15 bg-slate-900 px-3 text-xs font-semibold text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-300">
                    Race #
                  </label>
                  <input
                    type="text"
                    maxLength={2}
                    value={customization.raceNumber}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/[^0-9]/g, '').slice(0, 2);
                      update({ raceNumber: clean || '1' });
                    }}
                    className="font-mono-tabular h-9 w-full rounded-lg border border-white/15 bg-slate-900 px-3 text-center text-xs font-bold text-amber-400 focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-slate-400">Quick #:</span>
                {QUICK_NUMBERS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => update({ raceNumber: num })}
                    className={`font-mono-tabular rounded px-2 py-1 text-[11px] font-bold transition-colors ${
                      customization.raceNumber === num
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    #{num}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {!isVehicle && (
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-300">Skin Tone</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SKIN_TONES.map((st) => {
                        const selected =
                          customization.skinTone.toLowerCase() === st.hex.toLowerCase();
                        return (
                          <button
                            key={st.hex}
                            type="button"
                            onClick={() => update({ skinTone: st.hex })}
                            title={st.label}
                            className={`h-7 w-7 rounded-full border transition-transform hover:scale-105 ${
                              selected
                                ? 'border-amber-400 ring-2 ring-amber-400/50'
                                : 'border-white/25'
                            }`}
                            style={{ backgroundColor: st.hex }}
                            aria-label={`Skin tone ${st.label}`}
                          />
                        );
                      })}
                      <input
                        type="color"
                        value={customization.skinTone}
                        onChange={(e) => update({ skinTone: e.target.value })}
                        className="h-7 w-7 cursor-pointer rounded border border-white/20 bg-slate-900 p-0.5"
                        aria-label="Custom skin tone"
                      />
                    </div>
                  </div>
                )}

                <div className={isVehicle ? 'col-span-2' : ''}>
                  <div className="mb-1.5 text-xs font-semibold text-slate-300">
                    {isSpeedboat ? 'Pilot Stature' : isF1 ? 'Driver Stature' : 'Rider Build'}
                  </div>
                  <div className="flex gap-1.5">
                    {STATURE_OPTIONS.map((opt) => {
                      const active = Math.abs(customization.riderScale - opt.value) < 0.02;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => update({ riderScale: opt.value })}
                          className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">
                  {isSpeedboat
                    ? 'Offshore Helmet Color'
                    : isF1
                      ? 'Driver Carbon Helmet Color'
                      : 'Aerodynamic Helmet Color'}
                </div>
                {renderSwatches(customization.helmetColor, (hex) => update({ helmetColor: hex }))}
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">
                  {isSpeedboat
                    ? 'Canopy & Visor Tint'
                    : isF1
                      ? 'Helmet Visor Tint'
                      : 'Cycling Eyewear / Visor'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {VISOR_STYLES.map((vs) => {
                    const active = customization.visorStyle === vs.id;
                    return (
                      <button
                        key={vs.id}
                        type="button"
                        onClick={() => update({ visorStyle: vs.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/30"
                          style={{ backgroundColor: vs.previewHex }}
                        />
                        <span>{vs.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Frame / Chassis & Wheels */}
        {tab === 'bike' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-3">
              {!isVehicle ? (
                <>
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-300">
                      Bicycle Frame Style
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {FRAME_STYLES.map((fs) => {
                        const active = customization.frameStyle === fs.id;
                        return (
                          <button
                            key={fs.id}
                            type="button"
                            onClick={() => update({ frameStyle: fs.id })}
                            className={`rounded-lg border p-2 text-left transition-colors ${
                              active
                                ? 'border-amber-400 bg-amber-500/15 text-white'
                                : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-bold">{fs.label}</div>
                            <div className="mt-0.5 text-[10px] text-slate-400">{fs.desc}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 text-xs font-semibold text-slate-300">
                      Bicycle Frame Paint
                    </div>
                    {renderSwatches(customization.bikeColor, (hex) => update({ bikeColor: hex }))}
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-300">
                      {isSpeedboat
                        ? 'Speedboat Hull Paint (Switches off Club Auto-Sync)'
                        : 'F1 Chassis Paint (Switches off Club Auto-Sync)'}
                    </div>
                    {!customization.useClubColors && (
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            useClubColors: true,
                            jerseyPrimary: selectedClub.primaryColor,
                            jerseySecondary: selectedClub.secondaryColor,
                            jerseyAccent: selectedClub.accentColor,
                            jerseyPattern: selectedClub.pattern,
                          })
                        }
                        className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-amber-300 hover:bg-slate-700 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Club Livery
                      </button>
                    )}
                  </div>
                  {renderSwatches(
                    customization.useClubColors
                      ? selectedClub.primaryColor
                      : customization.bikeColor,
                    (hex) => update({ bikeColor: hex, jerseyPrimary: hex, useClubColors: false })
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">
                  {isSpeedboat
                    ? 'Outboard Prop & Trim Finish'
                    : isF1
                      ? 'Wheel Rim & Aero Cover Finish'
                      : 'Wheel Rim Finish'}
                </div>
                {renderSwatches(
                  customization.rimColor,
                  (hex) => update({ rimColor: hex }),
                  RIM_SWATCHES
                )}
              </div>

              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">
                  {isSpeedboat
                    ? 'Sponson & Wake Stripe Accent'
                    : isF1
                      ? 'Pirelli Tire Compound Stripe'
                      : 'Tire Sidewall Stripe'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {TIRE_COMPOUNDS.map((tc) => {
                    const active = customization.tireCompound === tc.id;
                    return (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => update({ tireCompound: tc.id })}
                        className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-white'
                            : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/30"
                          style={{ backgroundColor: tc.dotHex }}
                        />
                        <span>{tc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Jersey / Livery Colors & Patterns */}
        {tab === 'jersey' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-900/90 px-3 py-2">
              <div className="flex items-center gap-2.5">
                <ClubBadge club={selectedClub} size="sm" />
                <div>
                  <div className="text-xs font-bold text-white">
                    {isSpeedboat
                      ? `Hull Livery (${selectedClub.name})`
                      : isF1
                        ? `Team Livery (${selectedClub.name})`
                        : `Club-Inspired Jersey (${selectedClub.name})`}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Sync automatically with selected club colors or design custom trim
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    update({
                      useClubColors: true,
                      jerseyPrimary: selectedClub.primaryColor,
                      jerseySecondary: selectedClub.secondaryColor,
                      jerseyAccent: selectedClub.accentColor,
                      jerseyPattern: selectedClub.pattern,
                    })
                  }
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    customization.useClubColors
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Use Club Colors
                </button>
                <button
                  type="button"
                  onClick={() => update({ useClubColors: false })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    !customization.useClubColors
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  Custom Colors
                </button>
              </div>
            </div>

            {!customization.useClubColors && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-300">Primary Color</div>
                  {renderSwatches(customization.jerseyPrimary, (hex) =>
                    update({ jerseyPrimary: hex, useClubColors: false })
                  )}
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-300">Secondary Color</div>
                  {renderSwatches(customization.jerseySecondary, (hex) =>
                    update({ jerseySecondary: hex, useClubColors: false })
                  )}
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-300">
                    Accent Trim &amp; Pattern
                  </div>
                  <div className="mb-2">
                    {renderSwatches(customization.jerseyAccent, (hex) =>
                      update({ jerseyAccent: hex, useClubColors: false })
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {JERSEY_PATTERNS.map((pat) => (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => update({ jerseyPattern: pat.id, useClubColors: false })}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          customization.jerseyPattern === pat.id
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {pat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Shorts / Race Suit, Shoes / Boots, Gloves & Socks */}
        {tab === 'kit' && (
          <div
            className={`grid grid-cols-1 gap-4 ${isVehicle ? 'md:grid-cols-3' : 'md:grid-cols-2 lg:grid-cols-4'}`}
          >
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-300">
                {isSpeedboat
                  ? 'Marine Life Vest & Suit'
                  : isF1
                    ? 'Fireproof Suit Lower'
                    : 'Cycling Shorts'}
              </div>
              {renderSwatches(customization.shortsColor, (hex) => update({ shortsColor: hex }))}
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-300">
                {isSpeedboat ? 'Deck Boots' : isF1 ? 'Racing Boots' : 'Cycling Shoes'}
              </div>
              {renderSwatches(customization.shoesColor, (hex) => update({ shoesColor: hex }))}
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-300">
                {isSpeedboat ? 'Pilot Gloves' : isF1 ? 'Driver Gloves' : 'Cycling Gloves'}
              </div>
              {renderSwatches(customization.glovesColor, (hex) => update({ glovesColor: hex }))}
            </div>
            {!isVehicle && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-slate-300">Pro Cycling Socks</div>
                {renderSwatches(customization.socksColor, (hex) => update({ socksColor: hex }))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

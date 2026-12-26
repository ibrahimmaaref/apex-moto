import { useState } from 'react';
import { X } from 'lucide-react';
import { FpsCap, GraphicsPreset, GraphicsSettings, ResolutionScale } from '../game/types';

interface SettingsModalProps {
  settings: GraphicsSettings;
  connectedGamepad?: string | null;
  onChange: (next: GraphicsSettings) => void;
  onClose: () => void;
  onResetProgress: () => void;
}

const PRESETS: { id: GraphicsPreset; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const FPS_OPTIONS: { value: FpsCap; label: string }[] = [
  { value: 30, label: '30 FPS' },
  { value: 60, label: '60 FPS' },
  { value: 90, label: '90 FPS' },
  { value: 120, label: '120 FPS' },
  { value: 0, label: 'Unlimited' },
];

const RES_OPTIONS: { value: ResolutionScale; label: string }[] = [
  { value: 0.6, label: '60%' },
  { value: 0.8, label: '80%' },
  { value: 1.0, label: '100%' },
  { value: 0, label: 'Auto' },
];

export function SettingsModal({ settings, connectedGamepad, onChange, onClose, onResetProgress }: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const update = <K extends keyof GraphicsSettings>(key: K, val: GraphicsSettings[K]) => {
    onChange({ ...settings, [key]: val });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-4">
      <div className="moto-scroll flex max-h-[90vh] w-full max-w-xl flex-col overflow-y-auto rounded-2xl border border-white/14 bg-[#0b1019] p-6 text-white">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight">Settings</h2>
            <p className="mt-0.5 text-sm text-white/60">Graphics, frame rate, controls, and audio</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/12 bg-white/5 text-white/80 transition-colors hover:bg-white/12 cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Graphics Quality */}
          <div>
            <div className="text-sm font-semibold text-white">Graphics Quality</div>
            <p className="mt-0.5 text-xs text-white/55">
              Lower presets shorten draw distance and disable shadows for smoother play on older devices.
            </p>
            <div className="mt-3 grid grid-cols-4 gap-2 rounded-lg bg-white/5 p-1">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => update('preset', p.id)}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.preset === p.id
                      ? 'bg-amber-500 text-[#0b1019]'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Target FPS Cap */}
          <div>
            <div className="text-sm font-semibold text-white">Target Frame Rate</div>
            <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-white/5 p-1 sm:grid-cols-5">
              {FPS_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('fpsCap', opt.value)}
                  className={`rounded-md px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.fpsCap === opt.value
                      ? 'bg-amber-500 text-[#0b1019]'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Resolution Scale */}
          <div>
            <div className="text-sm font-semibold text-white">Render Resolution</div>
            <div className="mt-2.5 grid grid-cols-4 gap-2 rounded-lg bg-white/5 p-1">
              {RES_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update('resolutionScale', opt.value)}
                  className={`rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.resolutionScale === opt.value
                      ? 'bg-amber-500 text-[#0b1019]'
                      : 'text-white/75 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles Grid */}
          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2">
            {(
              [
                ['showFps', 'Show FPS Counter'],
                ['speedEffects', 'Speed Lines & Dynamic FOV'],
                ['trafficShadows', 'Traffic Shadows'],
                ['autoAccel', 'Auto Throttle'],
              ] as [keyof GraphicsSettings, string][]
            ).map(([key, label]) => {
              const checked = Boolean(settings[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => update(key, !checked)}
                  className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left transition-colors hover:bg-white/[0.07] cursor-pointer"
                >
                  <span className="text-sm text-white/90">{label}</span>
                  <span
                    className={`h-5 w-9 rounded-full p-0.5 transition-colors ${
                      checked ? 'bg-amber-500' : 'bg-white/18'
                    }`}
                  >
                    <span
                      className={`block h-4 w-4 rounded-full bg-white transition-transform ${
                        checked ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>

          {/* Touch Controls & Steering */}
          <div className="space-y-4 border-t border-white/10 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-semibold text-white">On-Screen Touch Controls</span>
              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
                {(['auto', 'on', 'off'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => update('touchControls', val)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      settings.touchControls === val
                        ? 'bg-amber-500 text-[#0b1019]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-semibold text-white">Phone Steering Style</span>
              <div className="flex items-center gap-1 rounded-lg bg-white/5 p-1">
                {(['buttons', 'drag', 'tilt'] as const).map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => update('phoneSteerMode', val)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      (settings.phoneSteerMode ?? 'buttons') === val
                        ? 'bg-amber-500 text-[#0b1019]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {val}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/85">Steering Sensitivity</span>
                <span className="font-display tabular-nums text-amber-400">
                  {settings.steeringSensitivity.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.1}
                value={settings.steeringSensitivity}
                onChange={(e) => update('steeringSensitivity', Number(e.target.value))}
                className="moto-slider mt-2 w-full"
              />
            </div>
          </div>

          {/* Gamepad Support Guide */}
          <div className="space-y-2 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-white">Gamepad / Controller</span>
              <span className={`text-xs font-medium ${connectedGamepad ? 'text-emerald-400' : 'text-white/50'}`}>
                {connectedGamepad ? connectedGamepad : 'No controller detected'}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-white/60">
              Supports PS4 DualShock 4, PS5 DualSense, Xbox, Switch Pro, and USB/Bluetooth pads. Plug in or pair, then press any button.
            </p>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 text-xs text-white/75">
              <span>Steer · Left Stick / D-Pad</span>
              <span>Throttle · R2 / RT / X (A)</span>
              <span>Brake · L2 / LT / Square (X)</span>
              <span>Wheelie · L1 / LB / R1 / RB</span>
              <span>Camera · Triangle / Y</span>
              <span>Horn · Circle / B · Pause · Options</span>
            </div>
          </div>

          {/* Audio */}
          <div className="space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">Engine & SFX Audio</span>
              <button
                type="button"
                onClick={() => update('soundEnabled', !settings.soundEnabled)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  settings.soundEnabled
                    ? 'bg-amber-500 text-[#0b1019]'
                    : 'bg-white/10 text-white/75'
                }`}
              >
                {settings.soundEnabled ? 'Enabled' : 'Muted'}
              </button>
            </div>
            <div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-white/85">Volume</span>
                <span className="font-display tabular-nums text-white/75">
                  {Math.round(settings.soundVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundVolume}
                onChange={(e) => update('soundVolume', Number(e.target.value))}
                className="moto-slider mt-2 w-full"
              />
            </div>
          </div>

          {/* Reset Progress */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <span className="text-xs text-white/55">
              Saved locally in your browser. Reset clears bikes, cash, and missions.
            </span>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="rounded-lg border border-red-400/35 bg-red-950/40 px-3.5 py-2 text-xs font-semibold text-red-200 transition-colors hover:bg-red-900/55 whitespace-nowrap cursor-pointer"
              >
                Reset Progress
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-lg border border-white/14 bg-white/8 px-3 py-2 text-xs font-medium text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onResetProgress();
                  }}
                  className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer"
                >
                  Confirm Reset
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

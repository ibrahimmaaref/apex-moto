import { useRef } from 'react';
import { ArrowLeft, ArrowRight, Camera, Pause, Volume2 } from 'lucide-react';
import { ControlInput } from '../game/MotoEngine';
import { CameraMode, GraphicsSettings, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  settings: GraphicsSettings;
  isMission: boolean;
  missionTitle?: string;
  showTouch: boolean;
  onCycleCamera: () => void;
  onPause: () => void;
  onHorn: () => void;
  onSetControl: (patch: Partial<ControlInput>) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  cockpit: 'Cockpit',
  nose: 'Nose',
  chase: 'Chase',
};

export function GameHud({
  hud,
  settings,
  isMission,
  missionTitle,
  showTouch,
  onCycleCamera,
  onPause,
  onHorn,
  onSetControl,
}: GameHudProps) {
  const timerLow = isMission && hud.timeRemainingSec < 12;
  const dragOriginX = useRef<number | null>(null);
  const activePointerId = useRef<number | null>(null);

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    dragOriginX.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId || dragOriginX.current === null) return;
    const dx = e.clientX - dragOriginX.current;
    const norm = Math.max(-1, Math.min(1, dx / 52));
    onSetControl({ steerAnalog: norm, left: false, right: false });
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    dragOriginX.current = null;
    onSetControl({ steerAnalog: 0 });
  };

  const steerMode = settings.phoneSteerMode ?? 'buttons';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Analog Touch Drag Zone (left half of screen when Drag steering is active) */}
      {showTouch && steerMode === 'drag' && (
        <div
          className="pointer-events-auto fixed inset-y-20 left-0 w-[46%] touch-none"
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          aria-label="Drag to steer"
        />
      )}

      {/* Top Bar */}
      <div className="safe-pad-top flex items-start justify-between gap-2 px-3 pt-2.5 sm:px-6 sm:pt-3">
        <div className="pointer-events-auto min-w-0 max-w-[220px] rounded-xl border border-white/12 bg-[#080c14]/78 px-3 py-2 sm:max-w-[300px] sm:px-3.5 sm:py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="truncate text-[11px] font-medium text-white/70 sm:text-xs">
              {isMission ? missionTitle ?? 'Mission' : 'Free Road'}
            </span>
            {settings.showFps && (
              <span className="font-display shrink-0 text-[11px] font-semibold tabular-nums text-amber-400 sm:text-xs">
                {hud.fps} FPS
              </span>
            )}
          </div>

          {isMission ? (
            <>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-display text-xs font-semibold tabular-nums text-white sm:text-base">
                  {hud.objectiveText}
                </span>
                <span
                  className={`font-display shrink-0 text-xs font-bold tabular-nums sm:text-sm ${
                    timerLow ? 'text-red-400' : 'text-amber-400'
                  }`}
                >
                  {hud.timeRemainingSec.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className="h-full bg-amber-400 transition-transform duration-100 ease-out"
                  style={{
                    transformOrigin: 'left center',
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.progressRatio))})`,
                  }}
                />
              </div>
            </>
          ) : (
            <div className="mt-0.5 flex items-baseline gap-2.5 text-sm tabular-nums text-white">
              <span className="font-display text-base font-bold sm:text-lg">{hud.score.toLocaleString()}</span>
              <span className="text-xs text-white/50">·</span>
              <span className="font-display text-xs font-semibold text-white/85 sm:text-sm">
                {hud.distanceKm.toFixed(2)} km
              </span>
              {hud.combo > 1 && (
                <>
                  <span className="text-xs text-white/50">·</span>
                  <span className="font-display text-xs font-bold text-amber-400 sm:text-sm">{hud.combo}×</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onCycleCamera}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-white/14 bg-[#080c14]/78 px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#131b29] whitespace-nowrap shrink-0 cursor-pointer sm:h-10 sm:px-3"
            title="Switch Camera (C)"
          >
            <Camera className="h-4 w-4 text-amber-400" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>
          <button
            type="button"
            onPointerDown={onHorn}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/14 bg-[#080c14]/78 text-white transition-colors hover:bg-[#131b29] shrink-0 cursor-pointer sm:h-10 sm:w-10"
            title="Horn (H)"
            aria-label="Horn"
          >
            <Volume2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onPause}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/14 bg-[#080c14]/78 text-white transition-colors hover:bg-[#131b29] shrink-0 cursor-pointer sm:h-10 sm:w-10"
            title="Pause (Esc)"
            aria-label="Pause"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Transient Callout */}
      {hud.lastCallout && (
        <div className="pointer-events-none flex justify-center -mt-10">
          <div
            key={hud.lastCallout.id}
            className="rounded-lg border border-white/12 bg-[#080c14]/82 px-3.5 py-1 text-center sm:px-4 sm:py-1.5"
          >
            <span
              className={`font-display text-sm font-bold tracking-wide sm:text-base ${
                hud.lastCallout.tone === 'cyan'
                  ? 'text-cyan-300'
                  : hud.lastCallout.tone === 'red'
                  ? 'text-red-400'
                  : 'text-amber-400'
              }`}
            >
              {hud.lastCallout.label}
              {hud.lastCallout.points > 0 && ` +${hud.lastCallout.points}`}
            </span>
          </div>
        </div>
      )}

      {/* Bottom Bar: Mobile Touch Controls + Compact Speedometer */}
      <div className="safe-pad-bottom flex items-end justify-between gap-2 px-3 pb-2.5 sm:px-6 sm:pb-3">
        {/* Left: Touch Steer */}
        {showTouch ? (
          steerMode === 'buttons' ? (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                aria-label="Steer Left"
                onPointerDown={() => onSetControl({ left: true })}
                onPointerUp={() => onSetControl({ left: false })}
                onPointerLeave={() => onSetControl({ left: false })}
                onPointerCancel={() => onSetControl({ left: false })}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/22 bg-[#080c14]/76 text-white active:bg-amber-500/45 sm:h-16 sm:w-16"
              >
                <ArrowLeft className="h-6 w-6 sm:h-7 sm:w-7" />
              </button>
              <button
                type="button"
                aria-label="Steer Right"
                onPointerDown={() => onSetControl({ right: true })}
                onPointerUp={() => onSetControl({ right: false })}
                onPointerLeave={() => onSetControl({ right: false })}
                onPointerCancel={() => onSetControl({ right: false })}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/22 bg-[#080c14]/76 text-white active:bg-amber-500/45 sm:h-16 sm:w-16"
              >
                <ArrowRight className="h-6 w-6 sm:h-7 sm:w-7" />
              </button>
            </div>
          ) : (
            <div className="rounded-lg border border-white/12 bg-[#080c14]/65 px-2.5 py-1.5 text-[11px] font-medium text-white/75">
              {steerMode === 'drag' ? 'Slide left side to steer' : 'Tilt phone to steer'}
            </div>
          )
        ) : (
          <div className="hidden rounded-lg border border-white/10 bg-[#080c14]/65 px-3 py-1.5 text-xs text-white/65 md:block">
            W/Up Throttle · S/Down Brake · A/D Steer · Shift Wheelie · C Cam · H Horn
          </div>
        )}

        {/* Center Compact Digital Speedometer */}
        <div className="pointer-events-none mx-auto flex items-center gap-3 rounded-xl border border-white/12 bg-[#080c14]/82 px-3 py-1.5 sm:gap-4 sm:px-5 sm:py-2">
          <div className="flex items-baseline gap-1">
            <span className="font-display text-2xl font-bold leading-none tabular-nums text-white sm:text-4xl">
              {hud.speedKmh}
            </span>
            <span className="text-[10px] font-medium text-white/55 sm:text-xs">km/h</span>
          </div>

          <div className="hidden flex-col gap-1 sm:flex">
            <div className="flex items-center justify-between gap-4 text-[11px] text-white/60">
              <span className="tabular-nums">Gear {hud.gear}</span>
              <span className="tabular-nums">Max {hud.topSpeedKmh}</span>
            </div>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/12">
              <div
                className={`h-full transition-transform duration-75 ${
                  hud.rpmRatio > 0.88 ? 'bg-red-500' : 'bg-amber-400'
                }`}
                style={{
                  transformOrigin: 'left center',
                  transform: `scaleX(${Math.max(0.04, Math.min(1, hud.rpmRatio))})`,
                }}
              />
            </div>
          </div>

          {isMission && (
            <div className="hidden border-l border-white/12 pl-3 sm:block">
              <div className="text-[10px] text-white/55">Score</div>
              <div className="font-display text-sm font-bold tabular-nums text-white">
                {hud.score.toLocaleString()}
              </div>
            </div>
          )}
        </div>

        {/* Right: Touch Throttle / Brake / Wheelie */}
        {showTouch ? (
          <div className="pointer-events-auto flex items-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onPointerDown={() => onSetControl({ brake: true })}
              onPointerUp={() => onSetControl({ brake: false })}
              onPointerLeave={() => onSetControl({ brake: false })}
              onPointerCancel={() => onSetControl({ brake: false })}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-red-400/45 bg-red-950/78 text-[11px] font-semibold text-red-100 active:bg-red-500/60 sm:h-14 sm:w-14 sm:text-xs"
            >
              Brake
            </button>
            <div className="flex flex-col gap-1.5 sm:gap-2">
              <button
                type="button"
                onPointerDown={() => onSetControl({ wheelie: true })}
                onPointerUp={() => onSetControl({ wheelie: false })}
                onPointerLeave={() => onSetControl({ wheelie: false })}
                onPointerCancel={() => onSetControl({ wheelie: false })}
                className="flex h-8 w-14 items-center justify-center rounded-lg border border-white/20 bg-[#080c14]/78 text-[10px] font-semibold text-amber-300 active:bg-amber-500/45 sm:h-9 sm:w-16 sm:text-[11px]"
              >
                Wheelie
              </button>
              <button
                type="button"
                onPointerDown={() => onSetControl({ accel: true })}
                onPointerUp={() => onSetControl({ accel: false })}
                onPointerLeave={() => onSetControl({ accel: false })}
                onPointerCancel={() => onSetControl({ accel: false })}
                className="flex h-14 w-14 items-center justify-center rounded-xl border border-amber-400/55 bg-amber-500/28 text-xs font-bold text-amber-100 active:bg-amber-500/65 sm:h-16 sm:w-16"
              >
                Gas
              </button>
            </div>
          </div>
        ) : (
          <div className="hidden w-[112px] text-right text-xs tabular-nums text-white/60 sm:block">
            {hud.closeCalls} close · {hud.overtakes} pass
          </div>
        )}
      </div>
    </div>
  );
}

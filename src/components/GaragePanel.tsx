import { ArrowLeft, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { BIKES } from '../game/data';
import { BikeSpec } from '../game/types';

interface GaragePanelProps {
  previewBike: BikeSpec;
  selectedBikeId: string;
  unlockedBikes: string[];
  cash: number;
  onBack: () => void;
  onInspectBike: (bikeId: string) => void;
  onSelectBike: (bikeId: string) => void;
  onBuyBike: (bikeId: string) => void;
}

export function GaragePanel({
  previewBike,
  selectedBikeId,
  unlockedBikes,
  cash,
  onBack,
  onInspectBike,
  onSelectBike,
  onBuyBike,
}: GaragePanelProps) {
  const idx = BIKES.findIndex((b) => b.id === previewBike.id);
  const isUnlocked = unlockedBikes.includes(previewBike.id);
  const isEquipped = selectedBikeId === previewBike.id;
  const canAfford = cash >= previewBike.price;

  const goPrev = () => {
    const nextIdx = (idx - 1 + BIKES.length) % BIKES.length;
    onInspectBike(BIKES[nextIdx].id);
  };

  const goNext = () => {
    const nextIdx = (idx + 1) % BIKES.length;
    onInspectBike(BIKES[nextIdx].id);
  };

  const stats: { label: string; value: number; max: number; display: string }[] = [
    { label: 'Top Speed', value: previewBike.topSpeedKmh, max: 400, display: `${previewBike.topSpeedKmh} km/h` },
    { label: 'Acceleration', value: previewBike.accelRate, max: 100, display: `${previewBike.accelRate} / 100` },
    { label: 'Braking', value: previewBike.brakePower, max: 100, display: `${previewBike.brakePower} / 100` },
    { label: 'Handling', value: previewBike.handling, max: 100, display: `${previewBike.handling} / 100` },
  ];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar over Open 3D Showroom */}
      <div className="safe-pad-top pointer-events-auto flex items-center justify-between gap-4 px-5 pt-4 sm:px-8">
        <button
          type="button"
          onClick={onBack}
          className="flex h-10 items-center gap-2 rounded-lg border border-white/14 bg-[#0b1019]/82 px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#151e2e] whitespace-nowrap cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        <div className="text-center">
          <div className="font-display text-lg font-bold tracking-tight text-white">Garage Showroom</div>
          <div className="text-xs text-white/55">Drag on bike to rotate</div>
        </div>

        <div className="font-display text-base font-bold tabular-nums text-amber-400">
          ${cash.toLocaleString()}
        </div>
      </div>

      {/* Left / Right Showroom Carousel Arrows */}
      <div className="pointer-events-none flex items-center justify-between px-4 sm:px-8">
        <button
          type="button"
          onClick={goPrev}
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/16 bg-[#0b1019]/78 text-white transition-colors hover:bg-[#192336] cursor-pointer"
          aria-label="Previous Motorcycle"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
        <button
          type="button"
          onClick={goNext}
          className="pointer-events-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/16 bg-[#0b1019]/78 text-white transition-colors hover:bg-[#192336] cursor-pointer"
          aria-label="Next Motorcycle"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      </div>

      {/* Compact Bottom Dock keeping 3D Bike Centerpiece Clear */}
      <div className="safe-pad-bottom pointer-events-auto mx-auto w-full max-w-4xl px-4 pb-4">
        <div className="rounded-2xl border border-white/12 bg-[#0b1019]/88 p-4 sm:p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs text-white/60">
                <span>{previewBike.classLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{previewBike.displacement}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{previewBike.powerHp} hp</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{previewBike.weightKg} kg</span>
                <span aria-hidden="true">·</span>
                <span>{previewBike.gears} Gears</span>
              </div>
              <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
                {previewBike.name}
              </h2>
              <p className="mt-1 max-w-xl text-sm text-white/65">{previewBike.description}</p>
            </div>

            <div className="flex shrink-0 flex-col items-stretch gap-2 md:items-end">
              {isUnlocked ? (
                <button
                  type="button"
                  onClick={() => onSelectBike(previewBike.id)}
                  className={`rounded-lg px-6 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isEquipped
                      ? 'border border-amber-400/50 bg-amber-500/20 text-amber-300'
                      : 'bg-amber-500 text-[#0b1019] hover:bg-amber-400'
                  }`}
                >
                  {isEquipped ? 'Equipped' : 'Select Bike'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyBike(previewBike.id)}
                    className={`flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                      canAfford
                        ? 'bg-amber-500 text-[#0b1019] hover:bg-amber-400 cursor-pointer'
                        : 'border border-white/12 bg-white/8 text-white/45 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="h-4 w-4" />
                    Buy · ${previewBike.price.toLocaleString()}
                  </button>
                  {previewBike.unlockMissionId && (
                    <span className="text-center text-xs text-white/55 md:text-right">
                      Or win Mission {previewBike.unlockMissionId} to unlock free
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Performance Bars */}
          <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5 border-t border-white/10 pt-3.5 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/60">{s.label}</span>
                  <span className="font-display font-semibold tabular-nums text-white">{s.display}</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                  <div
                    className="h-full bg-amber-400"
                    style={{ width: `${Math.min(100, (s.value / s.max) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Bike Quick-Select Strip */}
          <div className="moto-scroll mt-3.5 flex gap-2 overflow-x-auto pb-0.5">
            {BIKES.map((b) => {
              const owned = unlockedBikes.includes(b.id);
              const active = b.id === previewBike.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onInspectBike(b.id)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-amber-400 bg-amber-500/18 text-white'
                      : 'border-white/10 bg-white/[0.04] text-white/70 hover:bg-white/[0.09]'
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: b.paintHex }}
                  />
                  <span>{b.name.split(' ')[0]}</span>
                  <span className="font-display tabular-nums text-white/50">{b.topSpeedKmh}</span>
                  {!owned && <Lock className="h-3 w-3 text-white/40" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

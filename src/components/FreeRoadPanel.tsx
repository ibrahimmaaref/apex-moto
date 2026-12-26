import { useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { MAPS } from '../game/data';
import { MapId, TrafficDensity, TrafficDirection } from '../game/types';

interface FreeRoadPanelProps {
  bestScore: number;
  bestDistanceKm: number;
  selectedBikeName: string;
  selectedBikeSpeed: number;
  onBack: () => void;
  onLaunch: (mapId: MapId, trafficMode: TrafficDirection, density: TrafficDensity) => void;
}

const MAP_SWATCHES: Record<MapId, string> = {
  coastal: 'linear-gradient(135deg, #1d5d9b 0%, #63ace5 62%, #d8c69e 100%)',
  canyon: 'linear-gradient(135deg, #2b274f 0%, #aa4b3c 55%, #f0a156 100%)',
  alpine: 'linear-gradient(135deg, #2f4b6e 0%, #7d9cba 55%, #3b5241 100%)',
  metro: 'linear-gradient(135deg, #060a17 0%, #152544 60%, #2563eb 100%)',
};

export function FreeRoadPanel({
  bestScore,
  bestDistanceKm,
  selectedBikeName,
  selectedBikeSpeed,
  onBack,
  onLaunch,
}: FreeRoadPanelProps) {
  const [mapId, setMapId] = useState<MapId>('coastal');
  const [trafficMode, setTrafficMode] = useState<TrafficDirection>('two-way');
  const [density, setDensity] = useState<TrafficDensity>('medium');

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080c14]/92 text-white">
      <div className="safe-pad-top flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-8">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 items-center gap-2 rounded-lg border border-white/14 bg-white/5 px-3.5 text-sm font-medium text-white transition-colors hover:bg-white/12 whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div>
            <h2 className="font-display text-2xl font-bold leading-none tracking-tight">Free Road</h2>
            <p className="mt-1 text-xs text-white/60">
              Unlimited highway with no timer · Best {bestDistanceKm.toFixed(2)} km · {bestScore.toLocaleString()} pts
            </p>
          </div>
        </div>

        <div className="hidden text-right sm:block">
          <div className="text-sm font-semibold text-white">{selectedBikeName}</div>
          <div className="font-display text-xs tabular-nums text-amber-400">
            Top Speed {selectedBikeSpeed} km/h
          </div>
        </div>
      </div>

      <div className="moto-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-7">
          {/* Map Selection */}
          <div>
            <h3 className="font-display text-lg font-bold text-white">Select Highway Map</h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {MAPS.map((m) => {
                const active = m.id === mapId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMapId(m.id)}
                    className={`group overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-400 bg-[#131b2b]'
                        : 'border-white/12 bg-[#0e1420] hover:border-white/30'
                    }`}
                  >
                    <div
                      className="h-24 w-full"
                      style={{ background: MAP_SWATCHES[m.id] }}
                    />
                    <div className="p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-lg font-bold text-white">{m.name}</span>
                        <span className="text-xs text-white/55">{m.timeLabel}</span>
                      </div>
                      <p className="mt-1 text-xs text-white/65">{m.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Traffic Options */}
          <div className="grid grid-cols-1 gap-6 border-t border-white/10 pt-6 sm:grid-cols-2">
            <div>
              <div className="text-sm font-semibold text-white">Traffic Direction</div>
              <p className="mt-0.5 text-xs text-white/55">
                Two-way adds oncoming lanes for high-risk bonus points.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-white/5 p-1">
                {(
                  [
                    ['one-way', 'One-Way'],
                    ['two-way', 'Two-Way'],
                  ] as [TrafficDirection, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTrafficMode(val)}
                    className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      trafficMode === val
                        ? 'bg-amber-500 text-[#0b1019]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-semibold text-white">Traffic Density</div>
              <p className="mt-0.5 text-xs text-white/55">
                Choose how tightly packed the highway runs.
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-white/5 p-1">
                {(
                  [
                    ['low', 'Low'],
                    ['medium', 'Medium'],
                    ['high', 'High'],
                  ] as [TrafficDensity, string][]
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setDensity(val)}
                    className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                      density === val
                        ? 'bg-amber-500 text-[#0b1019]'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end border-t border-white/10 pt-5">
            <button
              type="button"
              onClick={() => onLaunch(mapId, trafficMode, density)}
              className="flex items-center gap-2 rounded-lg bg-amber-500 px-7 py-3 text-sm font-bold text-[#0b1019] transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Free Road
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

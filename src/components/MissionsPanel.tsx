import { useState } from 'react';
import { ArrowLeft, Check, Trophy } from 'lucide-react';
import { getBikeById, getMapById, MAPS, MISSIONS } from '../game/data';
import { MapId, MissionSpec } from '../game/types';

interface MissionsPanelProps {
  completedMissions: number[];
  bestTimes: Record<number, number>;
  selectedBikeName: string;
  selectedBikeSpeed: number;
  cash: number;
  onBack: () => void;
  onPlayMission: (mission: MissionSpec) => void;
}

export function MissionsPanel({
  completedMissions,
  bestTimes,
  selectedBikeName,
  selectedBikeSpeed,
  cash,
  onBack,
  onPlayMission,
}: MissionsPanelProps) {
  const [mapFilter, setMapFilter] = useState<'all' | MapId>('all');

  const filtered = mapFilter === 'all' ? MISSIONS : MISSIONS.filter((m) => m.mapId === mapFilter);

  const objectiveSummary = (m: MissionSpec): string => {
    switch (m.objectiveType) {
      case 'distance_time':
        return `Ride ${m.targetValue.toFixed(1)} km in ${m.timeLimitSec}s`;
      case 'overtakes_time':
        return `${m.targetValue} passes at ${m.minSpeedKmh ?? 85}+ km/h in ${m.timeLimitSec}s`;
      case 'score_time':
        return `Score ${m.targetValue.toLocaleString()} pts in ${m.timeLimitSec}s`;
      case 'speed_sustain':
        return `Hold ${m.minSpeedKmh}+ km/h for ${m.targetValue}s`;
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080c14]/92 text-white">
      {/* Header */}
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
            <h2 className="font-display text-2xl font-bold leading-none tracking-tight">Career Missions</h2>
            <p className="mt-1 text-xs text-white/60">
              {completedMissions.length} / {MISSIONS.length} completed · Win missions to unlock faster bikes
            </p>
          </div>
        </div>

        <div className="hidden text-right sm:block">
          <div className="font-display text-base font-bold tabular-nums text-amber-400">
            ${cash.toLocaleString()}
          </div>
          <div className="text-xs text-white/55">
            {selectedBikeName} · {selectedBikeSpeed} km/h
          </div>
        </div>
      </div>

      {/* Map Filter Bar */}
      <div className="moto-scroll flex items-center gap-2 overflow-x-auto border-b border-white/10 px-5 py-3 sm:px-8">
        <button
          type="button"
          onClick={() => setMapFilter('all')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mapFilter === 'all' ? 'bg-amber-500 text-[#0b1019]' : 'bg-white/6 text-white/75 hover:text-white'
          }`}
        >
          All Maps
        </button>
        {MAPS.map((map) => (
          <button
            key={map.id}
            type="button"
            onClick={() => setMapFilter(map.id)}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mapFilter === map.id ? 'bg-amber-500 text-[#0b1019]' : 'bg-white/6 text-white/75 hover:text-white'
            }`}
          >
            {map.name}
          </button>
        ))}
      </div>

      {/* Mission Grid */}
      <div className="moto-scroll flex-1 overflow-y-auto px-5 py-6 sm:px-8">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((m) => {
            const done = completedMissions.includes(m.id);
            const map = getMapById(m.mapId);
            const unlockBike = m.unlockBikeId ? getBikeById(m.unlockBikeId) : undefined;
            const underPowered = selectedBikeSpeed + 18 < m.recommendedSpeedKmh;

            return (
              <div
                key={m.id}
                className="flex flex-col justify-between rounded-xl border border-white/12 bg-[#101622] p-5 transition-colors hover:border-white/25"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-white/55">
                    <span>
                      {String(m.id).padStart(2, '0')} · {map.name} · {map.timeLabel}
                    </span>
                    {done && (
                      <span className="flex items-center gap-1 font-semibold text-emerald-400">
                        <Check className="h-3.5 w-3.5" />
                        Cleared
                      </span>
                    )}
                  </div>

                  <h3 className="font-display mt-2 text-xl font-bold text-white">{m.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/70">{m.briefing}</p>

                  <div className="mt-3 text-xs font-medium text-white/85">
                    {objectiveSummary(m)}
                  </div>
                  <div className="mt-1 text-xs text-white/50">
                    {m.trafficMode === 'two-way' ? 'Two-Way Traffic' : 'One-Way Traffic'} ·{' '}
                    {m.density.charAt(0).toUpperCase() + m.density.slice(1)} density · Rec.{' '}
                    <span className="tabular-nums">{m.recommendedSpeedKmh} km/h</span>
                  </div>

                  {underPowered && (
                    <div className="mt-2 text-xs text-amber-300/90">
                      Tip: A faster bike makes this mission easier.
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-end justify-between gap-3 border-t border-white/10 pt-3.5">
                  <div className="min-w-0">
                    <div className="font-display text-sm font-bold tabular-nums text-amber-400">
                      ${m.rewardCash.toLocaleString()}
                    </div>
                    {unlockBike ? (
                      <div className="mt-0.5 flex items-center gap-1 truncate text-xs text-emerald-300">
                        <Trophy className="h-3 w-3 shrink-0" />
                        <span className="truncate">Unlocks {unlockBike.name}</span>
                      </div>
                    ) : bestTimes[m.id] ? (
                      <div className="mt-0.5 text-xs tabular-nums text-white/50">
                        Best {bestTimes[m.id].toFixed(1)}s
                      </div>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    onClick={() => onPlayMission(m)}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#0b1019] transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {done ? 'Replay' : 'Ride'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

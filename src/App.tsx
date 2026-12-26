import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bike, Compass, Flag, Play, RotateCcw, Settings, Trophy } from 'lucide-react';
import { FreeRoadPanel } from './components/FreeRoadPanel';
import { GameHud } from './components/GameHud';
import { GaragePanel } from './components/GaragePanel';
import { MissionsPanel } from './components/MissionsPanel';
import { SettingsModal } from './components/SettingsModal';
import { BIKES, getBikeById, MISSIONS } from './game/data';
import { ControlInput, MotoEngine } from './game/MotoEngine';
import { loadSaveData, persistSaveData, resetSaveData } from './game/storage';
import {
  ActiveRunConfig,
  CameraMode,
  GraphicsSettings,
  HudSnapshot,
  MapId,
  MissionSpec,
  RunResult,
  SaveData,
  ScreenView,
  TrafficDensity,
  TrafficDirection,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  topSpeedKmh: 148,
  rpmRatio: 0.25,
  gear: 1,
  distanceKm: 0,
  score: 0,
  combo: 1,
  comboTimer: 0,
  overtakes: 0,
  closeCalls: 0,
  oncomingTimeSec: 0,
  highSpeedSec: 0,
  timeRemainingSec: 0,
  elapsedSec: 0,
  progressRatio: 0,
  objectiveText: '',
  fps: 60,
  lastCallout: null,
  cameraMode: 'cockpit',
  isWheelie: false,
  isBraking: false,
  isCrash: false,
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    window.innerWidth < 820
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MotoEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [screen, setScreen] = useState<ScreenView>('home');
  const [showSettings, setShowSettings] = useState(false);
  const [garageBikeId, setGarageBikeId] = useState<string>(() => loadSaveData().selectedBikeId);
  const [activeRun, setActiveRun] = useState<ActiveRunConfig | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [result, setResult] = useState<RunResult | null>(null);
  const [isTouchViewport, setIsTouchViewport] = useState<boolean>(detectTouchDevice);
  const [unlockToast, setUnlockToast] = useState<string | null>(null);
  const [connectedGamepad, setConnectedGamepad] = useState<string | null>(null);

  const selectedBike = useMemo(() => getBikeById(save.selectedBikeId), [save.selectedBikeId]);
  const garageBike = useMemo(() => getBikeById(garageBikeId), [garageBikeId]);

  const showTouch =
    save.settings.touchControls === 'on' ||
    (save.settings.touchControls === 'auto' && isTouchViewport);

  // Keep latest refs for engine callbacks so WebGL renderer is mounted ONCE
  const activeRunRef = useRef<ActiveRunConfig | null>(null);
  activeRunRef.current = activeRun;
  const screenRef = useRef<ScreenView>(screen);
  screenRef.current = screen;
  const showSettingsRef = useRef(showSettings);
  showSettingsRef.current = showSettings;
  const gamepadActionRef = useRef<(action: 'pause' | 'camera' | 'confirm' | 'back') => void>(() => {});

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  }, []);

  // Initialize Three.js MotoEngine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = loadSaveData();
    const engine = new MotoEngine(container, initial.settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onRunComplete: (res) => {
        let newUnlockName: string | undefined;
        let isNewBest = false;

        setSave((prev) => {
          const nextUnlocked = [...prev.unlockedBikes];
          const nextCompleted = [...prev.completedMissions];
          const nextBestTimes = { ...prev.missionBestTimes };

          if (res.victory && res.mission) {
            if (!nextCompleted.includes(res.mission.id)) {
              nextCompleted.push(res.mission.id);
            }
            const prevBest = nextBestTimes[res.mission.id];
            if (prevBest === undefined || res.timeSec < prevBest) {
              nextBestTimes[res.mission.id] = res.timeSec;
              isNewBest = true;
            }
            if (res.mission.unlockBikeId && !nextUnlocked.includes(res.mission.unlockBikeId)) {
              nextUnlocked.push(res.mission.unlockBikeId);
              newUnlockName = getBikeById(res.mission.unlockBikeId).name;
            }
          }

          let freeBestScore = prev.freeRoadBestScore;
          let freeBestDist = prev.freeRoadBestDistanceKm;
          if (res.mode === 'freeroad') {
            if (res.score > freeBestScore) {
              freeBestScore = res.score;
              isNewBest = true;
            }
            if (res.distanceKm > freeBestDist) {
              freeBestDist = res.distanceKm;
            }
          }

          const updated: SaveData = {
            ...prev,
            cash: prev.cash + res.cashEarned,
            unlockedBikes: nextUnlocked,
            completedMissions: nextCompleted,
            missionBestTimes: nextBestTimes,
            freeRoadBestScore: freeBestScore,
            freeRoadBestDistanceKm: freeBestDist,
            totalDistanceKm: prev.totalDistanceKm + res.distanceKm,
          };
          persistSaveData(updated);
          return updated;
        });

        if (newUnlockName) {
          engine.playUnlockSound();
          setUnlockToast(`Unlocked ${newUnlockName}`);
        }
        setResult({
          ...res,
          isNewBest,
          unlockedBike: newUnlockName ? res.unlockedBike : undefined,
        });
        setScreen('result');
      },
      onGamepadChange: (name) => {
        setConnectedGamepad(name);
        if (name) setUnlockToast(`Controller connected: ${name}`);
      },
      onGamepadAction: (action) => gamepadActionRef.current(action),
    });
    engineRef.current = engine;

    const onResize = () => setIsTouchViewport(detectTouchDevice());
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Auto-dismiss unlock toast
  useEffect(() => {
    if (!unlockToast) return;
    const t = window.setTimeout(() => setUnlockToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [unlockToast]);

  const cycleCamera = useCallback(() => {
    const order: CameraMode[] = ['cockpit', 'nose', 'chase'];
    const cur = save.settings.cameraMode;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    engineRef.current?.setCameraMode(next);
    updateSave((prev) => ({
      ...prev,
      settings: { ...prev.settings, cameraMode: next },
    }));
  }, [save.settings.cameraMode, updateSave]);

  const handlePauseToggle = useCallback(() => {
    if (screenRef.current === 'playing') {
      engineRef.current?.pause();
      setScreen('paused');
    } else if (screenRef.current === 'paused') {
      engineRef.current?.resume();
      setScreen('playing');
    }
  }, []);

  // Keyboard controls for desktop riding
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        if (screenRef.current === 'playing') e.preventDefault();
      }
      const eng = engineRef.current;
      if (!eng) return;

      if (code === 'Escape' || code === 'KeyP') {
        if (showSettings) {
          setShowSettings(false);
        } else {
          handlePauseToggle();
        }
        return;
      }

      if (screenRef.current !== 'playing') return;

      if (code === 'ArrowLeft' || code === 'KeyA') eng.input.left = true;
      if (code === 'ArrowRight' || code === 'KeyD') eng.input.right = true;
      if (code === 'ArrowUp' || code === 'KeyW') eng.input.accel = true;
      if (code === 'ArrowDown' || code === 'KeyS') eng.input.brake = true;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') eng.input.wheelie = true;
      if (code === 'KeyC' && !e.repeat) cycleCamera();
      if (code === 'KeyH' && !e.repeat) eng.triggerHorn();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      const code = e.code;
      if (code === 'ArrowLeft' || code === 'KeyA') eng.input.left = false;
      if (code === 'ArrowRight' || code === 'KeyD') eng.input.right = false;
      if (code === 'ArrowUp' || code === 'KeyW') eng.input.accel = false;
      if (code === 'ArrowDown' || code === 'KeyS') eng.input.brake = false;
      if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') eng.input.wheelie = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [cycleCamera, handlePauseToggle, showSettings]);

  // Phone Tilt Steering via DeviceOrientationEvent (supports portrait & landscape!)
  useEffect(() => {
    if (screen !== 'playing' || save.settings.phoneSteerMode !== 'tilt') {
      if (engineRef.current && save.settings.phoneSteerMode === 'tilt') {
        engineRef.current.input.steerAnalog = 0;
      }
      return;
    }

    const onTilt = (e: DeviceOrientationEvent) => {
      const eng = engineRef.current;
      if (!eng) return;
      const isLandscape = window.innerWidth > window.innerHeight;
      const angle = isLandscape
        ? (typeof e.beta === 'number' ? e.beta : 0)
        : (typeof e.gamma === 'number' ? e.gamma : 0);
      const deadzone = 2.5;
      const adj = Math.abs(angle) < deadzone ? 0 : angle - Math.sign(angle) * deadzone;
      eng.input.steerAnalog = Math.max(-1, Math.min(1, adj / 22));
    };

    window.addEventListener('deviceorientation', onTilt);
    return () => {
      window.removeEventListener('deviceorientation', onTilt);
      if (engineRef.current) engineRef.current.input.steerAnalog = 0;
    };
  }, [screen, save.settings.phoneSteerMode]);

  const handleSetControl = useCallback((patch: Partial<ControlInput>) => {
    const eng = engineRef.current;
    if (!eng) return;
    Object.assign(eng.input, patch);
  }, []);

  const handleSettingsChange = useCallback(
    (next: GraphicsSettings) => {
      engineRef.current?.applyGraphicsSettings(next);
      updateSave((prev) => ({ ...prev, settings: next }));
    },
    [updateSave]
  );

  const handleResetProgress = useCallback(() => {
    const fresh = resetSaveData();
    setSave(fresh);
    setGarageBikeId(fresh.selectedBikeId);
    engineRef.current?.applyGraphicsSettings(fresh.settings);
    engineRef.current?.setPlayerBike(fresh.selectedBikeId);
    setShowSettings(false);
  }, []);

  const startMission = useCallback(
    (mission: MissionSpec) => {
      const cfg: ActiveRunConfig = {
        mode: 'mission',
        mapId: mission.mapId,
        trafficMode: mission.trafficMode,
        density: mission.density,
        mission,
        bikeId: save.selectedBikeId,
      };
      setActiveRun(cfg);
      setResult(null);
      setScreen('playing');
      engineRef.current?.startRun(cfg);
    },
    [save.selectedBikeId]
  );

  const startFreeRoad = useCallback(
    (mapId: MapId, trafficMode: TrafficDirection, density: TrafficDensity) => {
      const cfg: ActiveRunConfig = {
        mode: 'freeroad',
        mapId,
        trafficMode,
        density,
        bikeId: save.selectedBikeId,
      };
      setActiveRun(cfg);
      setResult(null);
      setScreen('playing');
      engineRef.current?.startRun(cfg);
    },
    [save.selectedBikeId]
  );

  const goHome = useCallback(() => {
    setScreen('home');
    setResult(null);
    engineRef.current?.enterPreview();
    engineRef.current?.loadEnvironment('coastal', 'one-way');
    engineRef.current?.setPlayerBike(save.selectedBikeId);
  }, [save.selectedBikeId]);

  const openGarage = useCallback(() => {
    setGarageBikeId(save.selectedBikeId);
    setScreen('garage');
    engineRef.current?.enterShowroom(save.selectedBikeId);
  }, [save.selectedBikeId]);

  const handleInspectBike = useCallback((bikeId: string) => {
    setGarageBikeId(bikeId);
    engineRef.current?.setPlayerBike(bikeId);
  }, []);

  const handleSelectBike = useCallback(
    (bikeId: string) => {
      updateSave((prev) => ({ ...prev, selectedBikeId: bikeId }));
      engineRef.current?.setPlayerBike(bikeId);
    },
    [updateSave]
  );

  const handleBuyBike = useCallback(
    (bikeId: string) => {
      const bike = getBikeById(bikeId);
      if (save.cash < bike.price || save.unlockedBikes.includes(bikeId)) return;
      engineRef.current?.playUnlockSound();
      updateSave((prev) => ({
        ...prev,
        cash: prev.cash - bike.price,
        unlockedBikes: [...prev.unlockedBikes, bikeId],
        selectedBikeId: bikeId,
      }));
      setUnlockToast(`Purchased ${bike.name}`);
    },
    [save.cash, save.unlockedBikes, updateSave]
  );

  const retryRun = useCallback(() => {
    if (!activeRun) return;
    setResult(null);
    setScreen('playing');
    engineRef.current?.startRun(activeRun);
  }, [activeRun]);

  const nextMission = useMemo(() => {
    if (!result?.mission) return null;
    return MISSIONS.find((m) => m.id === result.mission!.id + 1) ?? null;
  }, [result]);

  // Keep gamepad button handler synced with current React state
  gamepadActionRef.current = (action) => {
    if (action === 'pause') {
      if (showSettingsRef.current) setShowSettings(false);
      else handlePauseToggle();
    } else if (action === 'camera') {
      cycleCamera();
    } else if (action === 'back') {
      if (showSettingsRef.current) setShowSettings(false);
      else if (screenRef.current === 'paused') handlePauseToggle();
      else if (screenRef.current !== 'home' && screenRef.current !== 'playing') goHome();
    } else if (action === 'confirm') {
      if (showSettingsRef.current) return;
      if (screenRef.current === 'paused') handlePauseToggle();
      else if (screenRef.current === 'result') {
        if (result?.victory && nextMission) startMission(nextMission);
        else retryRun();
      } else if (screenRef.current === 'home') {
        setScreen('missions');
      }
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#080b10]">
      {/* Dedicated Persistent WebGL Viewport (zero React teardown!) */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Home Title Overlay — floating cleanly over live cruising 3D highway */}
      {screen === 'home' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-t from-[#06090f]/82 via-transparent to-[#06090f]/58">
          {/* Top Bar */}
          <header className="safe-pad-top pointer-events-auto flex items-center justify-between gap-8 px-6 pt-5 sm:px-10">
            <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              Apex Moto
            </span>
            <div className="flex items-center gap-5">
              <span className="font-display text-sm font-bold tabular-nums text-amber-400 whitespace-nowrap shrink-0">
                ${save.cash.toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="flex h-10 items-center gap-2 rounded-lg border border-white/14 bg-[#0b1019]/75 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#162032] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
            </div>
          </header>

          {/* Bottom-Left Hero Title + Actions leaving the live 3D road unobstructed */}
          <div className="safe-pad-bottom pointer-events-auto px-6 pb-8 sm:px-10 sm:pb-12">
            <div className="max-w-xl">
              <p className="text-xs font-medium text-white/75">
                {selectedBike.name} · {selectedBike.topSpeedKmh} km/h top speed ·{' '}
                {save.completedMissions.length}/{MISSIONS.length} missions ·{' '}
                {save.unlockedBikes.length}/{BIKES.length} bikes
              </p>
              <h1 className="font-display mt-2 text-4xl font-bold leading-tight tracking-tight text-white text-balance sm:text-6xl">
                Highway riding at full speed
              </h1>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => setScreen('missions')}
                  className="flex h-12 items-center gap-2 rounded-lg bg-amber-500 px-6 text-sm font-bold text-[#0b1019] transition-colors hover:bg-amber-400 whitespace-nowrap cursor-pointer"
                >
                  <Flag className="h-4 w-4" />
                  Missions
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('freeroad')}
                  className="flex h-12 items-center gap-2 rounded-lg border border-white/22 bg-[#0b1019]/82 px-6 text-sm font-semibold text-white transition-colors hover:bg-[#162032] whitespace-nowrap cursor-pointer"
                >
                  <Compass className="h-4 w-4 text-amber-400" />
                  Free Road
                </button>
                <button
                  type="button"
                  onClick={openGarage}
                  className="flex h-12 items-center gap-2 rounded-lg border border-white/18 bg-[#0b1019]/78 px-5 text-sm font-semibold text-white transition-colors hover:bg-[#162032] whitespace-nowrap cursor-pointer"
                >
                  <Bike className="h-4 w-4 text-white/85" />
                  Garage
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Career Missions */}
      {screen === 'missions' && (
        <MissionsPanel
          completedMissions={save.completedMissions}
          bestTimes={save.missionBestTimes}
          selectedBikeName={selectedBike.name}
          selectedBikeSpeed={selectedBike.topSpeedKmh}
          cash={save.cash}
          onBack={goHome}
          onPlayMission={startMission}
        />
      )}

      {/* Free Road Configurator */}
      {screen === 'freeroad' && (
        <FreeRoadPanel
          bestScore={save.freeRoadBestScore}
          bestDistanceKm={save.freeRoadBestDistanceKm}
          selectedBikeName={selectedBike.name}
          selectedBikeSpeed={selectedBike.topSpeedKmh}
          onBack={goHome}
          onLaunch={startFreeRoad}
        />
      )}

      {/* 3D Garage Showroom */}
      {screen === 'garage' && (
        <GaragePanel
          previewBike={garageBike}
          selectedBikeId={save.selectedBikeId}
          unlockedBikes={save.unlockedBikes}
          cash={save.cash}
          onBack={goHome}
          onInspectBike={handleInspectBike}
          onSelectBike={handleSelectBike}
          onBuyBike={handleBuyBike}
        />
      )}

      {/* Live Game HUD */}
      {screen === 'playing' && (
        <GameHud
          hud={hud}
          settings={save.settings}
          isMission={activeRun?.mode === 'mission'}
          missionTitle={activeRun?.mission?.title}
          showTouch={showTouch}
          onCycleCamera={cycleCamera}
          onPause={handlePauseToggle}
          onHorn={() => engineRef.current?.triggerHorn()}
          onSetControl={handleSetControl}
        />
      )}

      {/* Pause Overlay */}
      {screen === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/14 bg-[#0b1019] p-6 text-center text-white">
            <h2 className="font-display text-3xl font-bold">Paused</h2>
            <p className="mt-1 text-sm text-white/60">
              {activeRun?.mode === 'mission' ? activeRun.mission?.title : 'Free Road'}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handlePauseToggle}
                className="flex h-11 items-center justify-center gap-2 rounded-lg bg-amber-500 text-sm font-bold text-[#0b1019] hover:bg-amber-400 cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={retryRun}
                className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/14 bg-white/6 text-sm font-semibold text-white hover:bg-white/12 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => setShowSettings(true)}
                className="flex h-11 items-center justify-center gap-2 rounded-lg border border-white/14 bg-white/6 text-sm font-semibold text-white hover:bg-white/12 cursor-pointer"
              >
                <Settings className="h-4 w-4" />
                Settings
              </button>
              <button
                type="button"
                onClick={goHome}
                className="mt-1 h-10 text-sm font-medium text-white/65 hover:text-white cursor-pointer"
              >
                Exit to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Run Result Overlay */}
      {screen === 'result' && result && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/72 p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/14 bg-[#0b1019] p-6 text-white">
            <div className="text-center">
              <div
                className={`font-display text-xs font-semibold tracking-wider uppercase ${
                  result.victory ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {result.mode === 'mission'
                  ? result.victory
                    ? 'Mission Complete'
                    : 'Mission Failed'
                  : 'Run Finished'}
              </div>
              <h2 className="font-display mt-1 text-3xl font-bold">
                {result.mission ? result.mission.title : result.mapName}
              </h2>
              <p className="mt-1 text-sm text-white/65">{result.reason}</p>
            </div>

            {result.unlockedBike && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-400/35 bg-emerald-950/45 px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Trophy className="h-5 w-5 text-emerald-300" />
                  <div>
                    <div className="text-xs text-emerald-200/80">New Motorcycle Unlocked</div>
                    <div className="font-display text-base font-bold text-white">
                      {result.unlockedBike.name} · {result.unlockedBike.topSpeedKmh} km/h
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateSave((p) => ({ ...p, selectedBikeId: result.unlockedBike!.id }));
                    setGarageBikeId(result.unlockedBike!.id);
                    setScreen('garage');
                    engineRef.current?.enterShowroom(result.unlockedBike!.id);
                  }}
                  className="rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-bold text-[#06150e] hover:bg-emerald-400 whitespace-nowrap cursor-pointer"
                >
                  Inspect
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4 text-sm">
              <div>
                <div className="text-xs text-white/55">Score</div>
                <div className="font-display text-lg font-bold tabular-nums text-white">
                  {result.score.toLocaleString()}
                  {result.isNewBest && (
                    <span className="ml-2 text-xs font-medium text-amber-400">Best</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/55">Cash Earned</div>
                <div className="font-display text-lg font-bold tabular-nums text-amber-400">
                  +${result.cashEarned.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/55">Distance</div>
                <div className="font-display text-base font-semibold tabular-nums text-white/90">
                  {result.distanceKm.toFixed(2)} km
                </div>
              </div>
              <div>
                <div className="text-xs text-white/55">Top Speed</div>
                <div className="font-display text-base font-semibold tabular-nums text-white/90">
                  {result.maxSpeedKmh} km/h
                </div>
              </div>
              <div>
                <div className="text-xs text-white/55">Close Calls</div>
                <div className="font-display text-base font-semibold tabular-nums text-white/90">
                  {result.closeCalls}
                </div>
              </div>
              <div>
                <div className="text-xs text-white/55">Time</div>
                <div className="font-display text-base font-semibold tabular-nums text-white/90">
                  {result.timeSec.toFixed(1)}s
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2.5">
              {result.victory && nextMission ? (
                <button
                  type="button"
                  onClick={() => startMission(nextMission)}
                  className="flex-1 rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-[#0b1019] hover:bg-amber-400 cursor-pointer"
                >
                  Next Mission
                </button>
              ) : (
                <button
                  type="button"
                  onClick={retryRun}
                  className="flex-1 rounded-lg bg-amber-500 py-2.5 text-sm font-bold text-[#0b1019] hover:bg-amber-400 cursor-pointer"
                >
                  Ride Again
                </button>
              )}
              <button
                type="button"
                onClick={openGarage}
                className="rounded-lg border border-white/14 bg-white/6 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/12 cursor-pointer"
              >
                Garage
              </button>
              <button
                type="button"
                onClick={goHome}
                className="rounded-lg border border-white/14 bg-white/6 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/12 cursor-pointer"
              >
                Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <SettingsModal
          settings={save.settings}
          connectedGamepad={connectedGamepad}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
          onResetProgress={handleResetProgress}
        />
      )}

      {/* Subtle Unlock Toast */}
      {unlockToast && (
        <div className="pointer-events-none fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#061812] px-4 py-2 text-sm font-semibold text-emerald-200">
          {unlockToast}
        </div>
      )}
    </div>
  );
}

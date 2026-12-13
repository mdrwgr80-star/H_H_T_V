import { useCallback, useEffect, useRef, useState } from 'react';
import { DrivingHUD } from './components/DrivingHUD';
import { LobbyOverlay } from './components/LobbyOverlay';
import { TouchControls } from './components/TouchControls';
import {
  formatToman,
  getCarById,
  getDefaultCustomization,
  loadSaveData,
  persistSaveData,
} from './data/cars';
import { DrivingEngine, InputState } from './engine/DrivingEngine';
import {
  CarCustomization,
  GameMode,
  GameSettings,
  LiveTelemetry,
  PlayerSaveData,
} from './types/game';

const INITIAL_TELEMETRY: LiveTelemetry = {
  speedKmh: 0,
  rpm: 900,
  gear: 1,
  fuel: 100,
  health: 100,
  dirt: 0,
  driftScore: 0,
  currentDriftCombo: 0,
  isDrifting: false,
  absActive: false,
  tcActive: false,
  headlightsOn: false,
  doorsOpen: false,
  hoodOpen: false,
  cameraMode: 'chase',
  posX: 0,
  posZ: 34,
  heading: 0,
  zoneName: 'میدان آزادی',
  nearbyFacility: null,
  modeStatus: {
    mode: 'free_roam',
    active: false,
    title: 'رانندگی آزاد',
    objective: '',
    progress: 0,
    target: 1,
    timerSec: 0,
    finished: false,
    rewardEarned: 0,
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DrivingEngine | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const saveRef = useRef<PlayerSaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<'lobby' | 'driving'>('lobby');
  const [activeMode, setActiveMode] = useState<GameMode>('free_roam');
  const [paused, setPaused] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveTelemetry>(INITIAL_TELEMETRY);
  const [lobbyDoors, setLobbyDoors] = useState(false);
  const [lobbyHood, setLobbyHood] = useState(false);
  const [lobbyLights, setLobbyLights] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimeoutRef.current) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => setToastMsg(null), 2800);
  }, []);

  // Persist save data to localStorage
  useEffect(() => {
    persistSaveData(save);
  }, [save]);

  // Initialize Three.js DrivingEngine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const initialSave = saveRef.current;
    const car = getCarById(initialSave.selectedCarId);
    const cust = initialSave.customizations[car.id] || getDefaultCustomization(car);

    const engine = new DrivingEngine(mountEl, car, cust, initialSave.settings, {
      onTelemetry: (t) => setTelemetry(t),
      onModeReward: (money, xp, isRaceWin, isMission, driftScore) => {
        setSave((prev) => {
          const nextXp = prev.xp + xp;
          const nextLevel = 1 + Math.floor(nextXp / 250);
          return {
            ...prev,
            money: prev.money + money,
            xp: nextXp,
            level: nextLevel,
            stats: {
              ...prev.stats,
              racesWon: prev.stats.racesWon + (isRaceWin ? 1 : 0),
              missionsCompleted: prev.stats.missionsCompleted + (isMission ? 1 : 0),
              bestDriftScore: Math.max(prev.stats.bestDriftScore, driftScore),
            },
          };
        });
        if (money > 0) {
          showToast(`+${formatToman(money)} جایزه دریافت شد!`);
        }
      },
      onDistanceTick: (kmDelta) => {
        setSave((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            totalDistanceKm: prev.stats.totalDistanceKm + kmDelta,
          },
        }));
      },
      onDirtyTick: (dirtDelta, damageDelta) => {
        if (dirtDelta <= 0 && damageDelta <= 0) return;
        setSave((prev) => {
          const id = prev.selectedCarId;
          const cur = prev.customizations[id] || getDefaultCustomization(getCarById(id));
          const updated: CarCustomization = {
            ...cur,
            dirtLevel: Math.min(1, cur.dirtLevel + dirtDelta),
            damageLevel: Math.min(1, cur.damageLevel + damageDelta),
          };
          engineRef.current?.updateCustomization(updated);
          return {
            ...prev,
            customizations: { ...prev.customizations, [id]: updated },
          };
        });
      },
      onFacilityAction: (type) => {
        if (type === 'gas') {
          showToast('باک بنزین به صورت کامل پر شد');
        } else if (type === 'wash') {
          setSave((prev) => {
            const id = prev.selectedCarId;
            const cur = prev.customizations[id];
            const updated = { ...cur, dirtLevel: 0 };
            engineRef.current?.updateCustomization(updated);
            return { ...prev, customizations: { ...prev.customizations, [id]: updated } };
          });
          showToast('خودرو در کارواش شسته و براق شد!');
        } else if (type === 'repair') {
          setSave((prev) => {
            const id = prev.selectedCarId;
            const cur = prev.customizations[id];
            const updated = { ...cur, damageLevel: 0 };
            engineRef.current?.updateCustomization(updated);
            return { ...prev, customizations: { ...prev.customizations, [id]: updated } };
          });
          showToast('تعمیر کامل بدنه و موتور انجام شد!');
        }
      },
    });

    engineRef.current = engine;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      window.removeEventListener('keydown', handleEsc);
      engine.dispose();
      engineRef.current = null;
    };
  }, [showToast]);

  // Handlers
  const handleSelectCar = useCallback((carId: string) => {
    const spec = getCarById(carId);
    setSave((prev) => {
      const cust = prev.customizations[carId] || getDefaultCustomization(spec);
      engineRef.current?.setCar(spec, cust);
      return { ...prev, selectedCarId: carId };
    });
    setLobbyDoors(false);
    setLobbyHood(false);
  }, []);

  const handleBuyCar = useCallback((carId: string) => {
    const spec = getCarById(carId);
    setSave((prev) => {
      if (prev.ownedCars.includes(carId) || prev.money < spec.price) return prev;
      const cust = prev.customizations[carId] || getDefaultCustomization(spec);
      engineRef.current?.setCar(spec, cust);
      return {
        ...prev,
        money: prev.money - spec.price,
        ownedCars: [...prev.ownedCars, carId],
        selectedCarId: carId,
      };
    });
  }, []);

  const handleSellCar = useCallback((carId: string) => {
    const spec = getCarById(carId);
    if (spec.price <= 0) return;
    setSave((prev) => {
      if (!prev.ownedCars.includes(carId) || prev.selectedCarId === carId) return prev;
      const refund = Math.round(spec.price * 0.7);
      return {
        ...prev,
        money: prev.money + refund,
        ownedCars: prev.ownedCars.filter((id) => id !== carId),
      };
    });
  }, []);

  const handleUpdateCustomization = useCallback(
    (carId: string, partial: Partial<CarCustomization>) => {
      setSave((prev) => {
        const cur = prev.customizations[carId] || getDefaultCustomization(getCarById(carId));
        const updated = { ...cur, ...partial };
        if (carId === prev.selectedCarId) {
          engineRef.current?.updateCustomization(updated);
        }
        return {
          ...prev,
          customizations: { ...prev.customizations, [carId]: updated },
        };
      });
    },
    []
  );

  const handleUpgradePart = useCallback(
    (carId: string, part: 'engineLevel' | 'brakeLevel' | 'turboLevel') => {
      const baseCost = part === 'engineLevel' ? 15_000_000 : part === 'turboLevel' ? 18_000_000 : 10_000_000;
      setSave((prev) => {
        const cur = prev.customizations[carId];
        const lvl = cur[part];
        const price = baseCost * lvl;
        if (lvl >= 3 || prev.money < price) return prev;
        const updated = { ...cur, [part]: lvl + 1 };
        if (carId === prev.selectedCarId) {
          engineRef.current?.updateCustomization(updated);
        }
        return {
          ...prev,
          money: prev.money - price,
          customizations: { ...prev.customizations, [carId]: updated },
        };
      });
    },
    []
  );

  const handleWashCar = useCallback(
    (carId: string) => {
      handleUpdateCustomization(carId, { dirtLevel: 0 });
    },
    [handleUpdateCustomization]
  );

  const handleRepairCar = useCallback(
    (carId: string) => {
      handleUpdateCustomization(carId, { damageLevel: 0 });
      engineRef.current?.repairHealth();
    },
    [handleUpdateCustomization]
  );

  const handleUpdateSettings = useCallback((partial: Partial<GameSettings>) => {
    setSave((prev) => {
      const nextSettings = { ...prev.settings, ...partial };
      engineRef.current?.updateSettings(nextSettings);
      return { ...prev, settings: nextSettings };
    });
  }, []);

  const handleStartDrive = useCallback((mode: GameMode) => {
    setActiveMode(mode);
    setPaused(false);
    setScreen('driving');
    engineRef.current?.startDriving(mode);
  }, []);

  const handleReturnLobby = useCallback(() => {
    setPaused(false);
    setScreen('lobby');
    setLobbyDoors(false);
    setLobbyHood(false);
    engineRef.current?.enterLobby();
  }, []);

  const handleTouchInput = useCallback((partial: Partial<InputState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0a0c10]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full z-0" />

      {screen === 'lobby' && (
        <LobbyOverlay
          save={save}
          doorsOpen={lobbyDoors}
          hoodOpen={lobbyHood}
          headlightsOn={lobbyLights}
          onSelectCar={handleSelectCar}
          onBuyCar={handleBuyCar}
          onSellCar={handleSellCar}
          onUpdateCustomization={handleUpdateCustomization}
          onUpgradePart={handleUpgradePart}
          onWashCar={handleWashCar}
          onRepairCar={handleRepairCar}
          onUpdateSettings={handleUpdateSettings}
          onUpdatePlayerName={(playerName) => setSave((p) => ({ ...p, playerName }))}
          onToggleDoors={() => {
            setLobbyDoors((v) => !v);
            engineRef.current?.toggleDoors();
          }}
          onToggleHood={() => {
            setLobbyHood((v) => !v);
            engineRef.current?.toggleHood();
          }}
          onToggleHeadlights={() => {
            setLobbyLights((v) => !v);
            engineRef.current?.toggleHeadlights();
          }}
          onStartDrive={handleStartDrive}
        />
      )}

      {screen === 'driving' && (
        <>
          <DrivingHUD
            telemetry={telemetry}
            carId={save.selectedCarId}
            settings={save.settings}
            paused={paused}
            toastMsg={toastMsg}
            onTogglePause={() => setPaused((p) => !p)}
            onReturnLobby={handleReturnLobby}
            onCycleCamera={() => engineRef.current?.cycleCamera()}
            onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
            onToggleDoors={() => engineRef.current?.toggleDoors()}
            onToggleHood={() => engineRef.current?.toggleHood()}
            onHonk={() => engineRef.current?.honk()}
            onResetPos={() => engineRef.current?.teleportToCityCenter()}
            onRestartMode={() => handleStartDrive(activeMode)}
            onChangeWeather={(weather) => handleUpdateSettings({ weather })}
            onChangeTime={(timeOfDay) => handleUpdateSettings({ timeOfDay })}
          />
          <TouchControls
            visible={save.settings.touchControlsVisible && !paused && !telemetry.modeStatus.finished}
            isManual={save.settings.transmission === 'manual'}
            onInput={handleTouchInput}
            onShiftGear={(delta) => engineRef.current?.shiftGear(delta)}
          />
        </>
      )}
    </div>
  );
}

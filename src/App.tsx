/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useEffect, useRef, useState} from 'react';
import {Game} from './app/Game';
import {createInitialSnapshot, type GameSnapshot} from './app/GameState';
import {OfflineIndicator} from './pwa/OfflineIndicator';
import {HUD} from './ui/HUD';
import {LoadingScreen} from './ui/LoadingScreen';
import {PauseMenu} from './ui/PauseMenu';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => createInitialSnapshot());

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const game = new Game(container);
    gameRef.current = game;
    const unsubscribe = game.subscribe((next) => setSnapshot(next));

    void game.init();

    return () => {
      unsubscribe();
      game.dispose();
      gameRef.current = null;
    };
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0b0f16]">
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
        onContextMenu={(e) => e.preventDefault()}
      />

      <HUD
        snapshot={snapshot}
        onToggleCamera={() => gameRef.current?.toggleCamera()}
        onTogglePause={() => gameRef.current?.togglePause()}
        onReset={() => gameRef.current?.resetVehicle()}
        onCycleTimeOfDay={() => gameRef.current?.cycleTimeOfDay()}
        onToggleMute={() => gameRef.current?.toggleMute()}
        onTouchInput={(key, pressed, pointerId) =>
          gameRef.current?.setTouchInput(key, pressed, pointerId)
        }
      />

      <PauseMenu
        snapshot={snapshot}
        onResume={() => gameRef.current?.resume()}
        onReset={() => gameRef.current?.resetVehicle()}
        onCameraModeChange={(mode) => gameRef.current?.setCameraMode(mode)}
        onFovChange={(fov) => gameRef.current?.setCameraFov(fov)}
        onSensitivityChange={(val) => gameRef.current?.setCameraSensitivity(val)}
        onTimeOfDayChange={(time) => gameRef.current?.setTimeOfDay(time)}
        onVolumeChange={(vol) => gameRef.current?.setVolume(vol)}
        onToggleMute={() => gameRef.current?.toggleMute()}
        onQualityChange={(quality) => gameRef.current?.setQuality(quality)}
        onToggleTouchControls={(show) => gameRef.current?.setShowTouchControls(show)}
        onToggleStats={(show) => gameRef.current?.setShowStats(show)}
        onToggleMinimap={(show) => gameRef.current?.setShowMinimap(show)}
        onImportModel={(file) => void gameRef.current?.importCustomMotorcycleFile(file)}
        onRotateModel={() => gameRef.current?.rotateCustomMotorcycle()}
        onClearModel={() => gameRef.current?.clearCustomMotorcycle()}
      />

      <LoadingScreen snapshot={snapshot} onRetry={() => void gameRef.current?.retry()} />

      <OfflineIndicator />
    </div>
  );
}

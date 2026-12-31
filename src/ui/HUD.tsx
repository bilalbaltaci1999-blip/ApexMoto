import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Moon,
  Pause,
  RotateCcw,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useState, type PointerEvent} from 'react';
import type {GameSnapshot} from '../app/GameState';
import type {TouchControlKey} from '../controls/MobileControls';
import {Minimap} from './Minimap';

interface HUDProps {
  snapshot: GameSnapshot;
  onToggleCamera: () => void;
  onTogglePause: () => void;
  onReset: () => void;
  onCycleTimeOfDay: () => void;
  onToggleMute: () => void;
  onTouchInput: (key: TouchControlKey, pressed: boolean, pointerId: number) => void;
}

interface TouchButtonProps {
  controlKey: TouchControlKey;
  label: string;
  className: string;
  activeClassName: string;
  children: React.ReactNode;
  onTouchInput: (key: TouchControlKey, pressed: boolean, pointerId: number) => void;
}

function TouchButton({
  controlKey,
  label,
  className,
  activeClassName,
  children,
  onTouchInput,
}: TouchButtonProps) {
  const [pressedCount, setPressedCount] = useState(0);

  const handleDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer capture support
    }
    setPressedCount((c) => c + 1);
    onTouchInput(controlKey, true, e.pointerId);
  };

  const handleUp = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    setPressedCount((c) => Math.max(0, c - 1));
    onTouchInput(controlKey, false, e.pointerId);
  };

  const isActive = pressedCount > 0;

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={isActive}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(e) => e.preventDefault()}
      className={`select-none touch-none flex flex-col items-center justify-center rounded-xl border transition-transform duration-75 ${className} ${
        isActive ? activeClassName : ''
      }`}
    >
      {children}
    </button>
  );
}

export function HUD({
  snapshot,
  onToggleCamera,
  onTogglePause,
  onReset,
  onCycleTimeOfDay,
  onToggleMute,
  onTouchInput,
}: HUDProps) {
  if (snapshot.status !== 'playing') return null;

  const gearLabel = snapshot.gear === 0 ? 'R' : String(snapshot.gear);
  const cameraLabel = snapshot.cameraMode === 'third-person' ? 'Üçüncü Şahıs' : 'Motor Üstü';
  const rpmPct = Math.round(Math.min(1, Math.max(0, snapshot.rpmNormalized)) * 100);
  const boostPct = Math.round(Math.min(1, Math.max(0, snapshot.boostFuel)) * 100);
  const rpmColor =
    rpmPct > 86 ? 'bg-red-500' : rpmPct > 68 ? 'bg-amber-400' : 'bg-amber-500';

  const TimeIcon =
    snapshot.timeOfDay === 'night'
      ? Moon
      : snapshot.timeOfDay === 'sunset'
        ? Sunset
        : Sun;
  const timeTitle =
    snapshot.timeOfDay === 'night'
      ? 'Gece (T ile değiştir)'
      : snapshot.timeOfDay === 'sunset'
        ? 'Gün Batımı (T ile değiştir)'
        : 'Gündüz (T ile değiştir)';

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Top Bar: Minimal Edge-Anchored Info + Functional Controls */}
      <div className="safe-top safe-left safe-right flex items-start justify-between gap-3 px-3 pt-2.5 sm:px-5 sm:pt-3">
        <div className="min-w-0">
          <div className="rounded-lg border border-white/10 bg-[#0b0f16]/82 px-3 py-2 w-fit">
            <div className="flex items-baseline gap-2.5 whitespace-nowrap">
              <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-100">
                ApexMoto
              </span>
              <span className="text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-amber-400">{cameraLabel}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-2 font-telemetry text-[11px] text-slate-400 whitespace-nowrap">
              <span>
                {snapshot.posX}, {snapshot.posZ} m
              </span>
              <span className="text-slate-600" aria-hidden="true">
                /
              </span>
              <span>{snapshot.activeChunks} blok</span>
            </div>

            {snapshot.showStats && (
              <div className="mt-2 pt-2 border-t border-white/10 grid grid-cols-2 gap-x-4 gap-y-1 font-telemetry text-[11px] text-slate-300">
                <span>{snapshot.fps} FPS</span>
                <span>{snapshot.frameTimeMs} ms</span>
                <span>{snapshot.drawCalls} çizim</span>
                <span>{Math.round(snapshot.triangles / 1000)}K üçgen</span>
              </div>
            )}
          </div>

          {snapshot.showMinimap && (
            <Minimap
              posX={snapshot.posX}
              posZ={snapshot.posZ}
              heading={snapshot.heading}
              trafficDots={snapshot.trafficDots}
            />
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={snapshot.muted ? 'Sesi aç (M)' : 'Sesi kapat (M)'}
            aria-label={snapshot.muted ? 'Sesi aç' : 'Sesi kapat'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/12 bg-[#0b0f16]/82 text-slate-100 transition-colors hover:bg-[#172030] active:bg-[#1f2c40] cursor-pointer"
          >
            {snapshot.muted ? (
              <VolumeX className="w-4 h-4 text-slate-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400" />
            )}
          </button>
          <button
            type="button"
            onClick={onCycleTimeOfDay}
            title={timeTitle}
            aria-label={timeTitle}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/12 bg-[#0b0f16]/82 text-slate-100 transition-colors hover:bg-[#172030] active:bg-[#1f2c40] cursor-pointer"
          >
            <TimeIcon className="w-4 h-4 text-amber-300" />
          </button>
          <button
            type="button"
            onClick={onReset}
            title="Motoru sıfırla (R)"
            aria-label="Motoru sıfırla"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/12 bg-[#0b0f16]/82 text-slate-100 transition-colors hover:bg-[#172030] active:bg-[#1f2c40] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleCamera}
            title="Kamera değiştir (C)"
            aria-label="Kamera değiştir"
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-[#0b0f16]/82 px-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-[#172030] active:bg-[#1f2c40] cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="hidden sm:inline">Kamera</span>
          </button>
          <button
            type="button"
            onClick={onTogglePause}
            title="Duraklat (P / Esc)"
            aria-label="Duraklat"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-white/12 bg-[#0b0f16]/82 text-slate-100 transition-colors hover:bg-[#172030] active:bg-[#1f2c40] cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Warning Notice if WebGL Context Had Issues */}
      {snapshot.warningMessage && (
        <div className="mx-auto mt-2 rounded-lg border border-amber-400/40 bg-[#1c160b]/95 px-4 py-2 text-xs font-medium text-amber-200">
          {snapshot.warningMessage}
        </div>
      )}

      {/* Bottom Zone: Speedometer + Optional Touch Controls */}
      <div className="safe-bottom safe-left safe-right flex items-end justify-between gap-3 px-3 pb-3 sm:px-5 sm:pb-4">
        {/* Left: Touch Steering Controls */}
        <div className="flex items-end gap-2.5 min-w-[1px]">
          {snapshot.showTouchControls ? (
            <div className="pointer-events-auto flex items-center gap-2.5">
              <TouchButton
                controlKey="left"
                label="Sola dön"
                onTouchInput={onTouchInput}
                className="w-[64px] h-[64px] sm:w-[74px] sm:h-[74px] border-white/15 bg-[#0b0f16]/80 text-slate-100"
                activeClassName="scale-95 border-amber-400 bg-amber-500/30 text-amber-200"
              >
                <ChevronLeft className="w-8 h-8" />
              </TouchButton>
              <TouchButton
                controlKey="right"
                label="Sağa dön"
                onTouchInput={onTouchInput}
                className="w-[64px] h-[64px] sm:w-[74px] sm:h-[74px] border-white/15 bg-[#0b0f16]/80 text-slate-100"
                activeClassName="scale-95 border-amber-400 bg-amber-500/30 text-amber-200"
              >
                <ChevronRight className="w-8 h-8" />
              </TouchButton>
            </div>
          ) : (
            <div className="hidden lg:block text-[11px] font-medium text-slate-200/80 rounded-lg border border-white/10 bg-[#0b0f16]/72 px-3 py-1.5 whitespace-nowrap">
              WASD Sür · Sürükle Kamera · Space Drift · Shift Boost · Q Tek Teker · T Zaman · M Ses
            </div>
          )}
        </div>

        {/* Center Compact Digital Instrument Cluster */}
        <div className="mx-auto rounded-xl border border-white/12 bg-[#0b0f16]/84 px-4 py-2.5 min-w-[152px] sm:min-w-[196px]">
          {(snapshot.drifting || snapshot.boosting || snapshot.wheelieDeg >= 8) && (
            <div className="mb-1 flex items-center justify-center gap-3 text-[11px] font-display font-bold tracking-wider">
              {snapshot.boosting && <span className="text-sky-400">BOOST</span>}
              {snapshot.drifting && <span className="text-amber-400">DRİFT</span>}
              {snapshot.wheelieDeg >= 8 && (
                <span className="text-orange-400">TEK TEKER {snapshot.wheelieDeg}°</span>
              )}
            </div>
          )}
          <div className="flex items-end justify-between gap-4">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display font-bold text-3xl sm:text-4xl leading-none tracking-tight text-slate-100 font-telemetry">
                {snapshot.speedKmh}
              </span>
              <span className="text-[11px] font-medium text-slate-400">km/s</span>
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-telemetry text-[11px] text-slate-400">
                {snapshot.leanDeg}°
              </span>
              <span className="font-display text-lg font-bold leading-none text-amber-400">
                {gearLabel}
              </span>
            </div>
          </div>
          {/* RPM Bar */}
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className={`h-full transition-[width] duration-75 ${rpmColor}`}
              style={{width: `${rpmPct}%`}}
            />
          </div>
          {/* Boost Reserve Bar */}
          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className={`h-full transition-[width] duration-75 ${
                snapshot.boosting ? 'bg-sky-300' : 'bg-sky-500/85'
              }`}
              style={{width: `${boostPct}%`}}
            />
          </div>
        </div>

        {/* Right: Touch Action & Pedal Cluster */}
        <div className="flex items-end gap-2 min-w-[1px]">
          {snapshot.showTouchControls && (
            <div className="pointer-events-auto flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <TouchButton
                  controlKey="wheelie"
                  label="Tek teker"
                  onTouchInput={onTouchInput}
                  className="w-[54px] h-[44px] border-orange-400/35 bg-[#1c130b]/82 text-orange-300"
                  activeClassName="scale-95 border-orange-300 bg-orange-500/45 text-white"
                >
                  <span className="font-display text-[10px] font-bold">ÖN</span>
                </TouchButton>
                <TouchButton
                  controlKey="drift"
                  label="Drift"
                  onTouchInput={onTouchInput}
                  className="w-[58px] h-[44px] border-amber-400/35 bg-[#1b1509]/82 text-amber-300"
                  activeClassName="scale-95 border-amber-300 bg-amber-500/45 text-white"
                >
                  <span className="font-display text-[10px] font-bold">DRİFT</span>
                </TouchButton>
                <TouchButton
                  controlKey="boost"
                  label="Boost"
                  onTouchInput={onTouchInput}
                  className="w-[58px] h-[44px] border-sky-400/40 bg-[#0b1622]/82 text-sky-300"
                  activeClassName="scale-95 border-sky-300 bg-sky-500/45 text-white"
                >
                  <span className="font-display text-[10px] font-bold">BOOST</span>
                </TouchButton>
              </div>
              <div className="flex items-end gap-2">
                <TouchButton
                  controlKey="brake"
                  label="Fren ve geri"
                  onTouchInput={onTouchInput}
                  className="w-[62px] h-[64px] sm:w-[68px] sm:h-[72px] border-red-400/35 bg-[#1b0e10]/82 text-red-200"
                  activeClassName="scale-95 border-red-400 bg-red-600/45 text-white"
                >
                  <span className="font-display text-xs font-bold tracking-wide">FREN</span>
                </TouchButton>
                <TouchButton
                  controlKey="throttle"
                  label="Gaz"
                  onTouchInput={onTouchInput}
                  className="w-[68px] h-[78px] sm:w-[74px] sm:h-[88px] border-amber-400/45 bg-[#1a1409]/84 text-amber-300"
                  activeClassName="scale-95 border-amber-300 bg-amber-500/45 text-white"
                >
                  <span className="font-display text-xs font-bold tracking-wide">GAZ</span>
                </TouchButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

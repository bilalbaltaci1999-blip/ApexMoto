import {Camera, Play, RotateCcw, RotateCw, Sun, Upload, Volume2} from 'lucide-react';
import {useRef} from 'react';
import type {GameSnapshot} from '../app/GameState';
import {
  CAMERA_CONFIG,
  QUALITY_PRESETS,
  type CameraMode,
  type QualityPreset,
} from '../config/GameConfig';
import type {TimeOfDay} from '../core/SceneManager';
import {PWAInstallButton} from '../pwa/PWAInstallButton';

interface PauseMenuProps {
  snapshot: GameSnapshot;
  onResume: () => void;
  onReset: () => void;
  onCameraModeChange: (mode: CameraMode) => void;
  onFovChange: (fov: number) => void;
  onSensitivityChange: (value: number) => void;
  onTimeOfDayChange: (time: TimeOfDay) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onQualityChange: (quality: QualityPreset) => void;
  onToggleTouchControls: (show: boolean) => void;
  onToggleStats: (show: boolean) => void;
  onToggleMinimap: (show: boolean) => void;
  onImportModel: (file: File) => void;
  onRotateModel: () => void;
  onClearModel: () => void;
}

export function PauseMenu({
  snapshot,
  onResume,
  onReset,
  onCameraModeChange,
  onFovChange,
  onSensitivityChange,
  onTimeOfDayChange,
  onVolumeChange,
  onToggleMute,
  onQualityChange,
  onToggleTouchControls,
  onToggleStats,
  onToggleMinimap,
  onImportModel,
  onRotateModel,
  onClearModel,
}: PauseMenuProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  if (snapshot.status !== 'paused') return null;

  const qualityKeys: QualityPreset[] = ['low', 'medium', 'high'];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl border border-white/12 bg-[#111722] p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-3">
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100">
            Duraklatıldı
          </h2>
          <span className="font-telemetry text-xs text-slate-400">
            {snapshot.fps} FPS
          </span>
        </div>

        {/* Primary actions */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Devam Et</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onReset();
              onResume();
            }}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-lg border border-white/12 bg-white/5 px-4 py-2 text-sm font-medium text-slate-100 transition-colors hover:bg-white/10 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>Sıfırla</span>
          </button>
        </div>

        {/* Time of Day */}
        <div className="mt-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Günün Zamanı</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-black/30 p-1">
            {(
              [
                ['day', 'Gündüz'],
                ['sunset', 'Gün Batımı'],
                ['night', 'Gece'],
              ] as const
            ).map(([t, label]) => {
              const active = snapshot.timeOfDay === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onTimeOfDayChange(t)}
                  className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Camera mode */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span>Kamera Modu</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-black/30 p-1">
            {(
              [
                ['third-person', 'Üçüncü Şahıs'],
                ['rider', 'Motor Üstü'],
              ] as const
            ).map(([mode, label]) => {
              const active = snapshot.cameraMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onCameraModeChange(mode)}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Camera & Audio sliders */}
        <div className="mt-4 space-y-3">
          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-300">
                <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                Motor Sesi
              </span>
              <button
                type="button"
                onClick={onToggleMute}
                className="font-telemetry text-amber-400 cursor-pointer"
              >
                {snapshot.muted ? 'Kapalı' : `%${Math.round(snapshot.volume * 100)}`}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={snapshot.muted ? 0 : snapshot.volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (snapshot.muted && v > 0) onToggleMute();
                onVolumeChange(v);
              }}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Görüş Alanı (FOV)</span>
              <span className="font-telemetry text-slate-400">{Math.round(snapshot.cameraFov)}°</span>
            </div>
            <input
              type="range"
              min={CAMERA_CONFIG.minFov}
              max={CAMERA_CONFIG.maxFov - 8}
              step={1}
              value={snapshot.cameraFov}
              onChange={(e) => onFovChange(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-slate-300">Kamera Hassasiyeti</span>
              <span className="font-telemetry text-slate-400">
                {snapshot.cameraSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.1}
              value={snapshot.cameraSensitivity}
              onChange={(e) => onSensitivityChange(Number(e.target.value))}
              className="w-full accent-amber-500 cursor-pointer"
            />
          </label>
        </div>

        {/* Quality preset */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Grafik Kalitesi</span>
            {snapshot.isSoftwareGl && (
              <span className="text-amber-400">Yazılımsal WebGL</span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-black/30 p-1">
            {qualityKeys.map((q) => {
              const active = snapshot.quality === q;
              return (
                <button
                  key={q}
                  type="button"
                  onClick={() => onQualityChange(q)}
                  className={`min-h-[38px] rounded-md px-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active ? 'bg-slate-200 text-slate-950' : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  {QUALITY_PRESETS[q].label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom 3D Motorcycle Model Importer */}
        <div className="mt-4 space-y-2 border-t border-white/10 pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">3D Motor Modeli (.glb / .gltf)</span>
            {snapshot.customModelName && (
              <span className="font-telemetry text-amber-400 truncate max-w-[140px]">
                {snapshot.customModelYawDeg}°
              </span>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportModel(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-100 transition-colors hover:bg-white/10 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">
              {snapshot.customModelName ?? 'Motor Dosyası Seç (.glb / .gltf)'}
            </span>
          </button>
          {snapshot.customModelName && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRotateModel}
                className="min-h-[36px] flex items-center justify-center gap-1.5 rounded-md border border-white/12 bg-white/5 px-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>90° Çevir</span>
              </button>
              <button
                type="button"
                onClick={onClearModel}
                className="min-h-[36px] rounded-md border border-white/12 bg-white/5 px-2 text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Varsayılana Dön
              </button>
            </div>
          )}
          {snapshot.customModelError && (
            <p className="text-xs leading-relaxed text-red-300">{snapshot.customModelError}</p>
          )}
        </div>

        {/* Toggles */}
        <div className="mt-4 space-y-1.5 border-t border-white/10 pt-3">
          <label className="flex min-h-[38px] items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Dokunmatik kontroller</span>
            <input
              type="checkbox"
              checked={snapshot.showTouchControls}
              onChange={(e) => onToggleTouchControls(e.target.checked)}
              className="h-4 w-4 accent-amber-500 cursor-pointer"
            />
          </label>
          <label className="flex min-h-[38px] items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Mini harita</span>
            <input
              type="checkbox"
              checked={snapshot.showMinimap}
              onChange={(e) => onToggleMinimap(e.target.checked)}
              className="h-4 w-4 accent-amber-500 cursor-pointer"
            />
          </label>
          <label className="flex min-h-[38px] items-center justify-between text-sm text-slate-200 cursor-pointer">
            <span>Performans göstergesi</span>
            <input
              type="checkbox"
              checked={snapshot.showStats}
              onChange={(e) => onToggleStats(e.target.checked)}
              className="h-4 w-4 accent-amber-500 cursor-pointer"
            />
          </label>
        </div>

        <div className="mt-4">
          <PWAInstallButton />
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          WASD/Oklar: Sürüş · Space: Drift · Shift: Boost · Q/E: Tek Teker · T: Zaman · M: Ses
        </p>
      </div>
    </div>
  );
}

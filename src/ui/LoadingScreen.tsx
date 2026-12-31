import {AlertTriangle, RotateCcw} from 'lucide-react';
import type {GameSnapshot} from '../app/GameState';

interface LoadingScreenProps {
  snapshot: GameSnapshot;
  onRetry: () => void;
}

export function LoadingScreen({snapshot, onRetry}: LoadingScreenProps) {
  if (snapshot.status === 'playing' || snapshot.status === 'paused') {
    return null;
  }

  const isError = snapshot.status === 'error';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0f16] px-6">
      <div className="w-full max-w-md border border-white/10 bg-[#111722] rounded-xl p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-100">
            ApexMoto
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Açık dünya 3D motosiklet simülatörü
          </p>
        </div>

        {isError ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-950/35 p-4 text-sm text-red-100">
              <AlertTriangle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Başlatma başarısız</p>
                <p className="text-xs leading-relaxed text-red-200/90">
                  {snapshot.errorMessage || 'Bilinmeyen bir grafik hatası oluştu.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRetry}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Tekrar Dene</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-4 text-xs">
              <span className="text-slate-300 truncate">{snapshot.loadingStage}</span>
              <span className="font-telemetry font-semibold text-amber-400 shrink-0">
                %{Math.min(100, Math.max(0, Math.round(snapshot.loadingProgress)))}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-500 transition-[width] duration-150 ease-out"
                style={{width: `${Math.min(100, Math.max(4, snapshot.loadingProgress))}%`}}
              />
            </div>
            <p className="pt-2 text-xs text-slate-500">
              Klavye: WASD / Ok tuşları · C: Kamera · R: Sıfırla · P: Duraklat
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

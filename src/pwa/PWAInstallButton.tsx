import {Download, Share} from 'lucide-react';
import {useState} from 'react';
import {usePWAInstall} from './usePWAInstall';

export function PWAInstallButton() {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 active:bg-amber-600 cursor-pointer whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Ana Ekrana Ekle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-white/10 cursor-pointer whitespace-nowrap"
        >
          <Share className="w-4 h-4 shrink-0 text-amber-400" />
          <span>iOS Cihaza Yükle</span>
        </button>
        {showIOSGuide && (
          <div className="mt-2 rounded-lg border border-white/10 bg-slate-900/95 p-3 text-xs leading-relaxed text-slate-300">
            Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun ve{' '}
            <strong>Ana Ekrana Ekle</strong> seçeneğini belirleyin.
          </div>
        )}
      </>
    );
  }

  return null;
}

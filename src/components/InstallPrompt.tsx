import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const DISMISS_KEY = 'tandem_install_prompt_dismissed';

export function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIOSPrompt, setShowIOSPrompt] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;

    if (isStandalone || localStorage.getItem(DISMISS_KEY) === 'true') {
      return;
    }

    const isIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if (isIOS) {
      setShowIOSPrompt(true);
      return;
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, 'true');
    setDeferredPrompt(null);
    setShowIOSPrompt(false);
  };

  const handleAndroidInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  if (!deferredPrompt && !showIOSPrompt) {
    return null;
  }

  return (
    <div className="relative w-full max-w-md mx-auto rounded-2xl border border-zinc-800 bg-zinc-900/90 p-4 text-left shadow-lg backdrop-blur">
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="absolute right-3 top-3 rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <img
          src="/pwa-192x192.png"
          alt="Tandem app icon"
          className="h-11 w-11 shrink-0 rounded-xl border border-zinc-800"
        />

        <div className="flex-1">
          <h2 className="text-sm font-semibold text-white">Install Tandem</h2>

          {deferredPrompt ? (
            <>
              <p className="mt-0.5 text-xs text-zinc-400">
                Add Tandem to your home screen for quick full-screen court access.
              </p>
              <button
                type="button"
                onClick={handleAndroidInstall}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-lime-400 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-lime-300"
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            </>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-zinc-300">
              Tap{' '}
              <span className="inline-flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 font-medium text-white">
                <Share className="h-3 w-3 text-lime-400" /> Share
              </span>{' '}
              in your browser bar, then select{' '}
              <span className="inline-flex items-center gap-1 rounded bg-zinc-800 px-1.5 py-0.5 font-medium text-white">
                <PlusSquare className="h-3 w-3 text-lime-400" /> Add to Home Screen
              </span>
              .
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
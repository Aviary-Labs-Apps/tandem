import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { getTandemLogoSrc } from '../constants/logo';
import { useThemeContext } from '../context/ThemeContext';
import { m3ButtonPrimary, m3Card, m3IconButton } from './ui/surfaces';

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
  const { theme } = useThemeContext();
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
    <div className={`${m3Card} relative w-full max-w-md mx-auto p-4 text-left`}>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className={`${m3IconButton} absolute right-2.5 top-2.5 p-1.5`}
      >
        <X className="h-4 w-4" />
      </button>

      <div className="flex items-start gap-3 pr-6">
        <img
          src={getTandemLogoSrc(theme)}
          alt="Tandem app icon"
          className="h-11 w-11 shrink-0 rounded-xl border border-outline-variant bg-surface-container-low object-contain p-1.5"
        />

        <div className="flex-1">
          <h2 className="text-sm font-semibold text-ink-strong">Install Tandem</h2>

          {deferredPrompt ? (
            <>
              <p className="mt-0.5 text-xs text-ink-muted">
                Add Tandem to your home screen for quick full-screen court access.
              </p>
              <button
                type="button"
                onClick={handleAndroidInstall}
                className={`${m3ButtonPrimary} mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs`}
              >
                <Download className="h-3.5 w-3.5" />
                Install App
              </button>
            </>
          ) : (
            <p className="mt-1 text-xs leading-relaxed text-ink-tertiary">
              Tap{' '}
              <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-highest px-1.5 py-0.5 font-semibold text-ink-strong">
                <Share className="h-3 w-3 text-accent-icon" /> Share
              </span>{' '}
              in your browser bar, then select{' '}
              <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-highest px-1.5 py-0.5 font-semibold text-ink-strong">
                <PlusSquare className="h-3 w-3 text-accent-icon" /> Add to Home Screen
              </span>
              .
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
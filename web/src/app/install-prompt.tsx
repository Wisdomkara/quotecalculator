"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { BorderBeam } from "@/components/ui/border-beam";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface RelatedApp {
  platform?: string;
  url?: string;
  id?: string;
}

const INSTALLED_KEY = "quotation-maker-pwa-installed";
const DISMISSED_KEY = "quotation-maker-pwa-dismissed";
const POPUP_DELAY_MS = 5000;

function isRunningInstalled() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.referrer.startsWith("android-app://")
  );
}

function warmDeviceCache() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const assetUrls: string[] = [];
  for (const el of document.querySelectorAll<HTMLScriptElement>("script[src]")) {
    if (el.src.startsWith(window.location.origin)) assetUrls.push(new URL(el.src).pathname);
  }
  for (const el of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href]')) {
    if (el.href.startsWith(window.location.origin)) assetUrls.push(new URL(el.href).pathname);
  }
  navigator.serviceWorker.ready
    .then((registration) => {
      registration.active?.postMessage({ type: "WARM_CACHE", urls: assetUrls });
    })
    .catch(() => {});
}

type InstallContextValue = {
  installed: boolean;
  isIos: boolean;
  canPrompt: boolean;
  promptInstall: () => Promise<void>;
  markInstalled: () => void;
  openPopup: () => void;
};

const InstallContext = React.createContext<InstallContextValue>({
  installed: false,
  isIos: false,
  canPrompt: false,
  promptInstall: async () => {},
  markInstalled: () => {},
  openPopup: () => {},
});

export function InstallProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isQuoteApp = pathname?.startsWith("/QuotationManagementSystem") ?? false;
  const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = React.useState(false);
  const [installed, setInstalled] = React.useState(false);
  const [popupOpen, setPopupOpen] = React.useState(false);
  const [dismissed, setDismissed] = React.useState(false);

  const persistInstalled = React.useCallback(() => {
    setInstalled(true);
    setPopupOpen(false);
    setDeferredPrompt(null);
    try {
      localStorage.setItem(INSTALLED_KEY, "1");
    } catch {
      /* Ignore storage errors */
    }
    warmDeviceCache();
  }, []);

  const dismissPopup = React.useCallback(() => {
    setPopupOpen(false);
    setDismissed(true);
    try {
      localStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      /* Ignore storage errors */
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    let promptTimer: number | undefined;
    const standalone = isRunningInstalled();
    let storedInstalled = false;
    let storedDismissed = false;
    try {
      storedInstalled = localStorage.getItem(INSTALLED_KEY) === "1";
      storedDismissed = localStorage.getItem(DISMISSED_KEY) === "1";
    } catch {
      /* Ignore storage errors */
    }

    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);

    const initTimer = window.setTimeout(() => {
      if (!active) return;
      if (standalone || storedInstalled) {
        persistInstalled();
        return;
      }
      if (storedDismissed) setDismissed(true);
      if (iosDevice) {
        setIsIos(true);
        if (!storedDismissed) {
          setPopupOpen(true);
        }
      }
    }, standalone || storedInstalled ? 0 : POPUP_DELAY_MS);

    // Check if already installed on supported Chromium browsers even when opened in a tab.
    const navWithApps = navigator as Navigator & {
      getInstalledRelatedApps?: () => Promise<RelatedApp[]>;
    };
    if (!standalone && !storedInstalled && typeof navWithApps.getInstalledRelatedApps === "function") {
      navWithApps
        .getInstalledRelatedApps()
        .then((apps) => {
          if (active && Array.isArray(apps) && apps.length > 0) {
            persistInstalled();
          }
        })
        .catch(() => {});
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      if (!active) return;
      const promptEvent = event as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);
      let alreadyInstalled = false;
      let alreadyDismissed = false;
      try {
        alreadyInstalled = localStorage.getItem(INSTALLED_KEY) === "1";
        alreadyDismissed = localStorage.getItem(DISMISSED_KEY) === "1";
      } catch {
        /* Ignore storage errors */
      }
      if (!isRunningInstalled() && !alreadyInstalled && !alreadyDismissed) {
        if (promptTimer) window.clearTimeout(promptTimer);
        promptTimer = window.setTimeout(() => {
          if (active && !isRunningInstalled()) {
            setPopupOpen(true);
          }
        }, POPUP_DELAY_MS);
      }
    };

    const onInstalled = () => {
      if (promptTimer) window.clearTimeout(promptTimer);
      if (active) persistInstalled();
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    return () => {
      active = false;
      window.clearTimeout(initTimer);
      if (promptTimer) window.clearTimeout(promptTimer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [persistInstalled]);

  const promptInstall = React.useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        persistInstalled();
      } else {
        setPopupOpen(false);
      }
      setDeferredPrompt(null);
      return;
    }
    if (isIos) {
      setPopupOpen(true);
    }
  }, [deferredPrompt, isIos, persistInstalled]);

  const openPopup = React.useCallback(() => {
    if (!installed) setPopupOpen(true);
  }, [installed]);

  const contextValue = React.useMemo(
    () => ({
      installed,
      isIos,
      canPrompt: Boolean(deferredPrompt),
      promptInstall,
      markInstalled: persistInstalled,
      openPopup,
    }),
    [installed, isIos, deferredPrompt, promptInstall, persistInstalled, openPopup],
  );

  const showModal = isQuoteApp && popupOpen && !installed && (Boolean(deferredPrompt) || isIos);

  return (
    <InstallContext.Provider value={contextValue}>
      {children}

      {showModal && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="install-popup-title"
          className="panel-enter fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md lg:inset-x-auto lg:bottom-6 lg:right-6 lg:mx-0 lg:w-96"
        >
          <BorderBeam size="md" colorVariant="colorful" borderRadius={20} className="block w-full">
            <div className="arch-card overflow-hidden rounded-2xl shadow-2xl">
              <div className="brand-rule w-full" aria-hidden="true" />
              <div className="p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#0f3b6e] text-white shadow-sm">
                      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                      </svg>
                    </span>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#e04826]">Install app</p>
                      <h2 id="install-popup-title" className="text-base font-bold text-[#0f3b6e]">
                        Crystal Water Quotes
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss install prompt"
                    onClick={dismissPopup}
                    className="tap grid size-9 shrink-0 place-items-center rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] text-base text-[#5c6a78] hover:bg-white"
                  >
                    ×
                  </button>
                </div>

                {deferredPrompt ? (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-[#5c6a78]">
                      Install on your device for one-tap access, offline letterhead caching, and a full-screen workspace. Once opened from your device, this prompt will not appear again.
                    </p>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => void promptInstall()}
                        className="tap min-h-11 flex-1 rounded-xl bg-[#0f3b6e] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#0c2f59]"
                      >
                        Install now
                      </button>
                      <button
                        type="button"
                        onClick={dismissPopup}
                        className="tap min-h-11 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-xs font-bold text-[#5c6a78] hover:bg-white"
                      >
                        {dismissed ? "Close" : "Not now"}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-xs leading-relaxed text-[#5c6a78]">
                      Add this app to your iPhone or iPad Home Screen for instant launch and cached offline assets:
                    </p>
                    <ol className="mt-2.5 space-y-1.5 rounded-xl border border-[#eceae4] bg-[#faf9f6] px-3.5 py-2.5 text-xs text-[#2d3e50]">
                      <li>
                        <strong>1.</strong> Tap Safari&apos;s <strong>Share</strong> button at the bottom of the screen.
                      </li>
                      <li>
                        <strong>2.</strong> Scroll down and tap <strong>Add to Home Screen</strong>.
                      </li>
                    </ol>
                    <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        onClick={persistInstalled}
                        className="tap min-h-11 flex-1 rounded-xl bg-[#0f3b6e] px-4 text-xs font-bold text-white hover:bg-[#0c2f59]"
                      >
                        I&apos;ve installed it
                      </button>
                      <button
                        type="button"
                        onClick={dismissPopup}
                        className="tap min-h-11 rounded-xl border border-[#dcd9d0] bg-[#fcfbf9] px-4 text-xs font-bold text-[#5c6a78] hover:bg-white"
                      >
                        Not now
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </BorderBeam>
        </div>
      )}
    </InstallContext.Provider>
  );
}

export default function InstallAppButton({ variant = "header" }: { variant?: "header" | "sidebar" }) {
  const { installed, isIos, canPrompt, promptInstall } = React.useContext(InstallContext);

  if (installed || (!canPrompt && !isIos)) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className={
        variant === "sidebar"
          ? "tap flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#0f3b6e] bg-white/80 px-3.5 text-xs font-bold text-[#0f3b6e] hover:bg-white"
          : "tap flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0f3b6e] px-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#0c2f59] sm:px-3"
      }
    >
      <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
      <span className={variant === "header" ? "hidden sm:inline" : ""}>Install app</span>
      {variant === "header" && <span className="sm:hidden">Install</span>}
    </button>
  );
}

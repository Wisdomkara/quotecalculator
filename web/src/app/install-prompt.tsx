"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function InstallAppButton({ variant = "header" }: { variant?: "header" | "sidebar" }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isIos, setIsIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [showIosHelp, setShowIosHelp] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);

    const timer = window.setTimeout(() => {
      if (standalone) {
        setInstalled(true);
        return;
      }
      if (iosDevice) setIsIos(true);
    }, 0);

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setShowIosHelp(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!deferredPrompt && !isIos)) return null;

  async function handleInstall() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setDeferredPrompt(null);
    } else if (isIos) {
      setShowIosHelp((open) => !open);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void handleInstall()}
        className={
          variant === "sidebar"
            ? "tap flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#0f3b6e] bg-white/80 px-3.5 text-xs font-bold text-[#0f3b6e] hover:bg-white"
            : "tap flex min-h-10 items-center gap-1.5 rounded-xl bg-[#0f3b6e] px-2.5 sm:px-3 text-xs font-bold text-white shadow-xs hover:bg-[#0c2f59]"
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

      {showIosHelp && (
        <div role="status" className="arch-card panel-enter absolute right-0 top-12 z-50 w-[min(18rem,calc(100vw-2rem))] rounded-2xl p-4 text-left text-xs text-[#2d3e50] shadow-xl">
          <p className="font-bold text-[#0f3b6e]">Install on iPhone / iPad</p>
          <p className="mt-1.5 leading-relaxed text-[#5c6a78]">
            Tap the <strong>Share</strong> button in Safari, then choose <strong>Add to Home Screen</strong>.
          </p>
          <button type="button" onClick={() => setShowIosHelp(false)} className="tap mt-3 text-xs font-bold text-[#e04826]">
            Got it
          </button>
        </div>
      )}
    </div>
  );
}

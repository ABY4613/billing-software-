'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, MonitorDown, Share, X } from 'lucide-react';

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register Service Worker so Chrome/Edge treat app as installable Desktop/Mobile PWA
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean(window.navigator.standalone);
    if (standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setIsInstalled(true);
      setShowHelpModal(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setDeferredPrompt(null);
        }
      } catch {
        setShowHelpModal(true);
      }
      return;
    }
    setShowHelpModal(true);
  };

  if (isInstalled) {
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 bg-slate-950 px-3 py-2.5 rounded-xl border border-emerald-500/30"
        title="Running as installed Desktop App"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Desktop App Active</span>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-emerald-300 bg-slate-950 hover:bg-emerald-600 hover:text-white px-3.5 py-2.5 rounded-xl border border-emerald-500/40 transition cursor-pointer"
        title="Install HONDA TECH as a Desktop / Home Screen App"
      >
        <MonitorDown className="w-4 h-4 shrink-0" />
        <span>Install App</span>
      </button>

      {showHelpModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-amber-400 font-extrabold text-base">
                <MonitorDown className="w-5 h-5" />
                <span>Install HONDA TECH Desktop App</span>
              </div>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-300">
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div className="font-bold text-white mb-1">Google Chrome / Brave (Windows &amp; Mac)</div>
                <p>
                  Click the <strong>Install icon</strong> in the right side of the address bar, or open{' '}
                  <strong>⋮ Menu → Cast, save, and share → Install HONDA TECH</strong>.
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div className="font-bold text-white mb-1">Microsoft Edge (Windows)</div>
                <p>
                  Click the <strong>App Available</strong> icon in the address bar, or open{' '}
                  <strong>⋯ Menu → Apps → Install this site as an app</strong>.
                </p>
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                <div className="font-bold text-white mb-1 flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5 text-amber-400" />
                  <span>Android &amp; iPhone / iPad</span>
                </div>
                <p>
                  Tap browser <strong>Menu / Share</strong> → <strong>Add to Home Screen</strong> or{' '}
                  <strong>Install App</strong>.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

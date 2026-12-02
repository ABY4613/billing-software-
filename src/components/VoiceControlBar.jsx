import React from 'react';
import { History, Languages, Mic, Settings, Square } from 'lucide-react';
import { VOICE_LANGUAGES } from '../constants/defaults.js';

export function VoiceControlBar({
  language,
  onLanguageChange,
  continuous,
  onContinuousChange,
  savedBillsCount,
  onOpenHistory,
  onOpenSettings,
  onSmartVoiceAdd,
  activeTarget,
  status,
  isVoiceSupported,
}) {
  const isSmartListening = activeTarget === 'smart';

  const statusDotClass =
    status.tone === 'listening'
      ? 'bg-red-500 animate-ping'
      : status.tone === 'error'
        ? 'bg-red-400'
        : status.tone === 'warning'
          ? 'bg-amber-400'
          : 'bg-emerald-400';

  return (
    <div className="no-print bg-slate-900/95 backdrop-blur-md text-white rounded-2xl p-4 sm:p-5 mb-5 shadow-2xl border border-slate-800 relative overflow-hidden">
      {/* Top Accent Gradient Strip */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-red-600 to-amber-500" />

      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5">
        {/* Language Selector, Continuous Mode, History & Workshop Settings */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {/* Language Switch */}
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 flex-1 sm:flex-initial min-w-[210px]">
            <Languages className="w-4 h-4 text-amber-400 shrink-0" />
            <label
              htmlFor="langSelect"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-400 whitespace-nowrap"
            >
              Mic Language:
            </label>
            <select
              id="langSelect"
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              className="bg-slate-900 text-amber-400 font-bold text-xs sm:text-sm rounded-lg px-2 py-1 border border-slate-700 focus:outline-none focus:border-amber-500 cursor-pointer w-full sm:w-auto"
            >
              {VOICE_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          {/* Continuous Voice Mode */}
          <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-300 cursor-pointer bg-slate-950 px-3.5 py-2.5 rounded-xl border border-slate-800 hover:border-amber-500/50 transition select-none">
            <input
              type="checkbox"
              checked={continuous}
              onChange={(e) => onContinuousChange(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
            <span>Continuous Voice Add</span>
          </label>

          {/* Saved Bills History Button */}
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-400 bg-slate-950 hover:bg-slate-800 px-3.5 py-2.5 rounded-xl border border-amber-500/30 transition cursor-pointer"
          >
            <History className="w-4 h-4 shrink-0" />
            <span>Saved Bills ({savedBillsCount})</span>
          </button>

          {/* Workshop Settings Button */}
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-200 bg-slate-950 hover:bg-slate-800 px-3.5 py-2.5 rounded-xl border border-slate-700 hover:border-amber-500/40 transition cursor-pointer"
            title="Workshop & Service Settings"
          >
            <Settings className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Settings</span>
          </button>
        </div>

        {/* Big Smart Voice Add Button */}
        <button
          type="button"
          onClick={onSmartVoiceAdd}
          disabled={!isVoiceSupported}
          className={`w-full lg:w-auto flex items-center justify-center gap-2.5 font-extrabold px-5 py-3.5 rounded-xl shadow-lg border transition-all transform active:scale-95 text-sm sm:text-base cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isSmartListening
              ? 'mic-listening'
              : 'bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-600 hover:to-amber-500 text-white shadow-red-950/50 border-amber-400/30'
          }`}
        >
          {isSmartListening ? (
            <>
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>Listening... Tap to Stop</span>
            </>
          ) : (
            <>
              <Mic className="w-5 h-5 text-amber-200 shrink-0" />
              <span>Speak Item &amp; Price (e.g. &quot;Engine Oil 450&quot;)</span>
            </>
          )}
        </button>
      </div>

      {/* Live Voice Status Banner */}
      <div className="mt-3.5 bg-slate-950/90 border border-slate-800/90 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`w-2.5 h-2.5 rounded-full inline-block shrink-0 ${statusDotClass}`} />
          <span
            className={`font-medium break-words ${
              status.tone === 'error'
                ? 'text-red-300'
                : status.tone === 'warning'
                  ? 'text-amber-300'
                  : 'text-slate-200'
            }`}
          >
            {status.message}
          </span>
        </div>
        {status.preview && (
          <span className="text-amber-400 font-bold italic shrink-0">
            Heard: &quot;{status.preview}&quot;
          </span>
        )}
      </div>
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import {
  Languages,
  Mic,
  ShieldCheck,
  Square,
  Timer,
  Undo2,
  WifiOff,
} from 'lucide-react';
import { VOICE_LANGUAGES } from '../constants/defaults.js';
import { InstallAppButton } from './InstallAppButton.jsx';

export function VoiceControlBar({
  language,
  onLanguageChange,
  continuous,
  onContinuousChange,
  onSmartVoiceCommand,
  activeTarget,
  remainingSeconds,
  transcriptBox,
  status,
  isVoiceSupported,
  isOnline,
  canUndoVoice,
  onUndoLastVoice,
}) {
  const isSmartListening = activeTarget === 'smart';
  const isAnyListening = Boolean(activeTarget);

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

      {/* Offline Warning Banner */}
      {!isOnline && (
        <div className="mb-3.5 rounded-xl bg-red-950/70 border border-red-700/70 px-3.5 py-2 text-xs sm:text-sm text-red-200 flex items-center gap-2 font-semibold">
          <WifiOff className="w-4 h-4 text-red-400 shrink-0" />
          <span>
            Internet/speech server not reachable. Check connection or use Chrome. You can also type manually.
          </span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5">
        {/* Language Selector, Continuous Mode, Admin Backend, Install */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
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

          {isVoiceSupported && (
            <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-300 cursor-pointer bg-slate-950 px-3.5 py-2.5 rounded-xl border border-slate-800 hover:border-amber-500/50 transition select-none">
              <input
                type="checkbox"
                checked={continuous}
                onChange={(e) => onContinuousChange(e.target.checked)}
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
              <span>Continuous Voice Add</span>
            </label>
          )}

          <Link
            href="/admin"
            className="flex items-center gap-2 text-xs sm:text-sm font-bold text-amber-400 bg-slate-950 hover:bg-slate-800 px-3.5 py-2.5 rounded-xl border border-amber-500/30 transition"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Admin Dashboard</span>
          </Link>

          <InstallAppButton />
        </div>

        {/* Big Smart Voice Command Button (hidden if browser lacks SpeechRecognition API) */}
        {isVoiceSupported ? (
          <button
            type="button"
            onClick={onSmartVoiceCommand}
            className={`w-full lg:w-auto flex items-center justify-center gap-2.5 font-extrabold px-5 py-3.5 rounded-xl shadow-lg border transition-all transform active:scale-95 text-sm sm:text-base cursor-pointer ${
              isSmartListening
                ? 'mic-listening'
                : 'bg-gradient-to-r from-red-700 via-red-600 to-amber-600 hover:from-red-600 hover:to-amber-500 text-white shadow-red-950/50 border-amber-400/30'
            }`}
          >
            {isSmartListening ? (
              <>
                <Square className="w-4 h-4 fill-current shrink-0" />
                <span>Listening... Tap to Stop</span>
                <span className="inline-flex items-center gap-1 bg-black/35 px-2 py-0.5 rounded-lg text-xs font-black tabular-nums">
                  <Timer className="w-3.5 h-3.5" />
                  <span>{remainingSeconds}s</span>
                </span>
              </>
            ) : (
              <>
                <Mic className="w-5 h-5 text-amber-200 shrink-0" />
                <span>Voice Command (e.g. &quot;Add engine oil 450&quot;)</span>
              </>
            )}
          </button>
        ) : (
          <div className="px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs sm:text-sm font-bold text-center">
            Use Chrome or Edge for voice.
          </div>
        )}
      </div>

      {/* Live Transcript Box (interim text in grey, final text in white) + Countdown */}
      {(isAnyListening || transcriptBox.finalText || transcriptBox.interimText) && (
        <div className="mt-3 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-2">
              Live Transcript:
            </span>
            {transcriptBox.finalText && (
              <span className="text-white font-semibold">{transcriptBox.finalText} </span>
            )}
            {transcriptBox.interimText && (
              <span className="text-slate-400 italic">{transcriptBox.interimText}</span>
            )}
            {!transcriptBox.finalText && !transcriptBox.interimText && isAnyListening && (
              <span className="text-slate-400 italic">Speak now...</span>
            )}
          </div>
          {isAnyListening && (
            <span className="inline-flex items-center gap-1 text-xs font-black text-red-400 bg-red-950/60 border border-red-800/60 px-2.5 py-1 rounded-lg shrink-0 tabular-nums">
              <Timer className="w-3.5 h-3.5" />
              <span>{remainingSeconds}s</span>
            </span>
          )}
        </div>
      )}

      {/* Live Voice Status, Heard Preview & Undo Button */}
      <div className="mt-2.5 bg-slate-950/90 border border-slate-800/90 rounded-xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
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

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {status.preview && (
            <span className="text-amber-400 font-bold italic">
              Heard: &quot;{status.preview}&quot;
            </span>
          )}
          {canUndoVoice && (
            <button
              type="button"
              onClick={onUndoLastVoice}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-300 border border-amber-500/30 text-xs font-extrabold transition cursor-pointer"
              title="Undo last voice action"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

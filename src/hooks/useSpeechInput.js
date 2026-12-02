'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDictatedFieldValue, parseVoiceCommand } from '../utils/voiceParser.js';

const MAX_MAIN_SECONDS = 60;
const FIELD_SILENCE_MS = 8000;
const MAX_NETWORK_RETRIES = 3;
const NETWORK_RETRY_DELAY_MS = 1500;

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function playBeepAndVibrate(kind) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'start' ? 40 : [25, 30, 25]);
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = kind === 'start' ? 880 : 520;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.095);
    setTimeout(() => {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    }, 180);
  } catch {
    // Audio feedback is optional; ignore browser restrictions
  }
}

function pickBestAlternative(resultListItem, services) {
  if (!resultListItem || resultListItem.length === 0) return '';
  let fallback = String(resultListItem[0]?.transcript || '').trim();
  if (resultListItem.length === 1 || !services) return fallback;

  for (let i = 0; i < resultListItem.length; i += 1) {
    const candidate = String(resultListItem[i]?.transcript || '').trim();
    if (!candidate) continue;
    const parsed = parseVoiceCommand(candidate, services);
    if (
      parsed.type !== 'ADD_ITEM' ||
      parsed.serviceId ||
      parsed.price !== ''
    ) {
      return candidate;
    }
  }
  return fallback;
}

export function useSpeechInput({ language, continuous, services }) {
  const [isSupported, setIsSupported] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [activeTarget, setActiveTarget] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [transcriptBox, setTranscriptBox] = useState({ finalText: '', interimText: '' });
  const [status, setStatus] = useState({
    tone: 'ready',
    message: 'Ready! Click Voice Command or any mic button and speak.',
    preview: '',
  });

  const recognitionRef = useRef(null);
  const sessionIdRef = useRef(0);
  const activeTargetRef = useRef(null);
  const shouldKeepRunningRef = useRef(false);
  const modeRef = useRef(null); // 'smart' | 'field'
  const deadlineRef = useRef(0);
  const networkRetryCountRef = useRef(0);

  const countdownTimerRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const retryTimerRef = useRef(null);

  const languageRef = useRef(language);
  const continuousRef = useRef(continuous);
  const servicesRef = useRef(services);
  const sessionCallbacksRef = useRef({});

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  useEffect(() => {
    servicesRef.current = services;
  }, [services]);

  useEffect(() => {
    const supported = Boolean(getSpeechRecognitionCtor());
    setIsSupported(supported);
    if (!supported) {
      setStatus({
        tone: 'warning',
        message: 'Use Chrome or Edge for voice.',
        preview: '',
      });
    }

    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setStatus((prev) => ({
        tone: 'error',
        message:
          'Internet/speech server not reachable. Check connection or use Chrome. You can also type manually.',
        preview: prev.preview,
      }));
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const clearAllTimers = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(
    (quiet = false, statusOverride = null) => {
      const wasActive = Boolean(activeTargetRef.current || recognitionRef.current);
      sessionIdRef.current += 1;
      shouldKeepRunningRef.current = false;
      modeRef.current = null;
      activeTargetRef.current = null;
      clearAllTimers();

      if (recognitionRef.current) {
        try {
          recognitionRef.current.onresult = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }

      setActiveTarget(null);
      setRemainingSeconds(0);
      setTranscriptBox((prev) => ({ finalText: prev.finalText, interimText: '' }));

      if (wasActive) {
        playBeepAndVibrate('stop');
      }

      if (statusOverride) {
        setStatus(statusOverride);
      } else if (!quiet && wasActive) {
        setStatus((prev) => ({
          tone: 'ready',
          message: 'Voice listening stopped.',
          preview: prev.preview,
        }));
      }
    },
    [clearAllTimers]
  );

  useEffect(() => {
    return () => {
      stopListening(true);
    };
  }, [stopListening]);

  const notifyStatus = useCallback((message, tone = 'success', preview = '') => {
    setStatus({ tone, message, preview });
  }, []);

  const resetFieldSilenceTimer = useCallback(
    (mySessionId) => {
      if (modeRef.current !== 'field') return;
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = setTimeout(() => {
        if (sessionIdRef.current === mySessionId) {
          stopListening(false, {
            tone: 'ready',
            message: 'Field mic stopped after 8 seconds of silence.',
            preview: '',
          });
        }
      }, FIELD_SILENCE_MS);
    },
    [stopListening]
  );

  const spawnRecognitionInstance = useCallback(
    (mySessionId) => {
      if (sessionIdRef.current !== mySessionId || !shouldKeepRunningRef.current) return;
      if (Date.now() >= deadlineRef.current) {
        stopListening(false, {
          tone: 'ready',
          message: 'Listening time (60s) finished.',
          preview: '',
        });
        return;
      }

      const SpeechRecognition = getSpeechRecognitionCtor();
      if (!SpeechRecognition) return;

      const recognition = new SpeechRecognition();
      recognition.lang = languageRef.current || 'en-IN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      let lastProcessedIdx = -1;
      let hadErrorThisCycle = false;

      recognition.onresult = (event) => {
        if (sessionIdRef.current !== mySessionId) return;
        networkRetryCountRef.current = 0;

        if (modeRef.current === 'field') {
          resetFieldSilenceTimer(mySessionId);
        }

        let interim = '';
        let latestFinal = '';

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) {
            if (i <= lastProcessedIdx) continue;
            lastProcessedIdx = i;
            const bestText =
              modeRef.current === 'smart'
                ? pickBestAlternative(result, servicesRef.current)
                : String(result[0]?.transcript || '').trim();
            if (bestText) {
              latestFinal = latestFinal ? `${latestFinal} ${bestText}` : bestText;
            }
          } else {
            const partial = String(result[0]?.transcript || '').trim();
            if (partial) interim = interim ? `${interim} ${partial}` : partial;
          }
        }

        if (interim) {
          setTranscriptBox((prev) => ({ ...prev, interimText: interim }));
        }

        if (!latestFinal) return;

        setTranscriptBox((prev) => ({
          finalText: prev.finalText ? `${prev.finalText} • ${latestFinal}` : latestFinal,
          interimText: '',
        }));

        if (modeRef.current === 'field') {
          const { fieldType, onValue } = sessionCallbacksRef.current;
          const formatted = formatDictatedFieldValue(latestFinal, fieldType);
          if (formatted !== '' || fieldType !== 'number') {
            onValue?.(formatted, latestFinal);
            stopListening(true, {
              tone: 'success',
              message: 'Voice input confirmed!',
              preview: latestFinal,
            });
          } else {
            stopListening(true, {
              tone: 'warning',
              message: 'Could not recognize a number. Please speak digits clearly or type manually.',
              preview: latestFinal,
            });
          }
          return;
        }

        // Smart Voice Command mode
        const command = parseVoiceCommand(latestFinal, servicesRef.current);
        const feedback = sessionCallbacksRef.current.onCommand?.(command, latestFinal);

        const keepContinuous =
          continuousRef.current && feedback?.allowContinuous !== false;

        if (!keepContinuous) {
          stopListening(true, {
            tone: feedback?.tone || 'success',
            message: feedback?.message || 'Voice command executed.',
            preview: latestFinal,
          });
        } else {
          setStatus({
            tone: feedback?.tone || 'success',
            message: `${feedback?.message || 'Added'} (Listening for next command...)`,
            preview: latestFinal,
          });
        }
      };

      recognition.onerror = (event) => {
        if (sessionIdRef.current !== mySessionId) return;
        const code = event.error;

        if (code === 'no-speech') {
          // Silently let onend restart without showing an error
          return;
        }

        if (code === 'not-allowed' || code === 'service-not-allowed') {
          hadErrorThisCycle = true;
          stopListening(true, {
            tone: 'error',
            message: 'Allow microphone permission.',
            preview: '',
          });
          return;
        }

        if (code === 'audio-capture') {
          hadErrorThisCycle = true;
          stopListening(true, {
            tone: 'error',
            message: 'No microphone found.',
            preview: '',
          });
          return;
        }

        if (code === 'network') {
          hadErrorThisCycle = true;
          if (networkRetryCountRef.current < MAX_NETWORK_RETRIES) {
            networkRetryCountRef.current += 1;
            const attempt = networkRetryCountRef.current;
            setStatus({
              tone: 'error',
              message: `Internet/speech server not reachable. Check connection or use Chrome. You can also type manually. (Retrying ${attempt}/${MAX_NETWORK_RETRIES}...)`,
              preview: '',
            });
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
            retryTimerRef.current = setTimeout(() => {
              if (sessionIdRef.current === mySessionId && shouldKeepRunningRef.current) {
                spawnRecognitionInstance(mySessionId);
              }
            }, NETWORK_RETRY_DELAY_MS);
          } else {
            stopListening(true, {
              tone: 'error',
              message:
                'Internet/speech server not reachable. Check connection or use Chrome. You can also type manually.',
              preview: '',
            });
          }
          return;
        }

        if (code === 'aborted') return;

        setStatus({
          tone: 'error',
          message: `Voice notice (${code || 'unknown'}). You can keep speaking or type manually.`,
          preview: '',
        });
      };

      recognition.onend = () => {
        if (sessionIdRef.current !== mySessionId) return;
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
        if (hadErrorThisCycle) return;

        if (shouldKeepRunningRef.current && Date.now() < deadlineRef.current) {
          // Browser stopped early; auto-restart seamlessly
          if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
          retryTimerRef.current = setTimeout(() => {
            if (sessionIdRef.current === mySessionId && shouldKeepRunningRef.current) {
              spawnRecognitionInstance(mySessionId);
            }
          }, 150);
        } else {
          stopListening(false);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        stopListening(true, {
          tone: 'error',
          message: 'Unable to start microphone. Check browser permissions or try again.',
          preview: '',
        });
      }
    },
    [resetFieldSilenceTimer, stopListening]
  );

  const checkPreconditions = useCallback(() => {
    if (!getSpeechRecognitionCtor()) {
      setStatus({
        tone: 'warning',
        message: 'Use Chrome or Edge for voice.',
        preview: '',
      });
      return false;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setStatus({
        tone: 'error',
        message:
          'Internet/speech server not reachable. Check connection or use Chrome. You can also type manually.',
        preview: '',
      });
      return false;
    }
    return true;
  }, []);

  const startFieldDictation = useCallback(
    ({ targetKey, fieldType = 'text', promptLabel, onValue }) => {
      if (!checkPreconditions()) return;

      if (activeTargetRef.current === targetKey) {
        stopListening();
        return;
      }

      stopListening(true);

      const mySessionId = sessionIdRef.current + 1;
      sessionIdRef.current = mySessionId;
      activeTargetRef.current = targetKey;
      modeRef.current = 'field';
      shouldKeepRunningRef.current = true;
      networkRetryCountRef.current = 0;
      deadlineRef.current = Date.now() + FIELD_SILENCE_MS;
      sessionCallbacksRef.current = { fieldType, onValue };

      setActiveTarget(targetKey);
      setRemainingSeconds(Math.ceil(FIELD_SILENCE_MS / 1000));
      setTranscriptBox({ finalText: '', interimText: '' });
      setStatus({
        tone: 'listening',
        message: promptLabel || 'Listening... Speak clearly (auto-stops after result or 8s silence).',
        preview: '',
      });

      playBeepAndVibrate('start');
      resetFieldSilenceTimer(mySessionId);

      countdownTimerRef.current = setInterval(() => {
        const secs = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
        setRemainingSeconds(secs);
      }, 250);

      spawnRecognitionInstance(mySessionId);
    },
    [checkPreconditions, resetFieldSilenceTimer, spawnRecognitionInstance, stopListening]
  );

  const startSmartVoiceCommand = useCallback(
    ({ onCommand }) => {
      if (!checkPreconditions()) return;

      if (activeTargetRef.current === 'smart') {
        stopListening();
        return;
      }

      stopListening(true);

      const mySessionId = sessionIdRef.current + 1;
      sessionIdRef.current = mySessionId;
      activeTargetRef.current = 'smart';
      modeRef.current = 'smart';
      shouldKeepRunningRef.current = true;
      networkRetryCountRef.current = 0;
      deadlineRef.current = Date.now() + MAX_MAIN_SECONDS * 1000;
      sessionCallbacksRef.current = { onCommand };

      setActiveTarget('smart');
      setRemainingSeconds(MAX_MAIN_SECONDS);
      setTranscriptBox({ finalText: '', interimText: '' });
      setStatus({
        tone: 'listening',
        message:
          'Listening (60s)... Say "Add engine oil 450", "Customer name Rahul", "Vehicle number KL 03 AB 1234", or "Discount 50"',
        preview: '',
      });

      playBeepAndVibrate('start');

      countdownTimerRef.current = setInterval(() => {
        const secs = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
        setRemainingSeconds(secs);
        if (secs <= 0 && sessionIdRef.current === mySessionId) {
          stopListening(false, {
            tone: 'ready',
            message: '60-second voice session completed.',
            preview: '',
          });
        }
      }, 250);

      spawnRecognitionInstance(mySessionId);
    },
    [checkPreconditions, spawnRecognitionInstance, stopListening]
  );

  return {
    isSupported,
    isOnline,
    activeTarget,
    remainingSeconds,
    transcriptBox,
    status,
    notifyStatus,
    startFieldDictation,
    startSmartVoiceCommand,
    stopListening,
  };
}

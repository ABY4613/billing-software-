import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDictatedFieldValue, parseSpokenItemAndPrice } from '../utils/voiceParser.js';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function describeSpeechError(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission denied. Please allow mic access in your browser or type manually.';
    case 'audio-capture':
      return 'No microphone detected on this device. You can continue typing manually.';
    case 'no-speech':
      return 'No speech detected. Tap the microphone button and speak clearly.';
    case 'network':
      return 'Speech recognition needs an internet connection. Check your connection or type manually.';
    case 'aborted':
      return 'Voice listening stopped.';
    default:
      return `Microphone notice (${errorCode || 'unknown'}). Tap to try again or type manually.`;
  }
}

export function useSpeechInput({ language, continuous }) {
  const isSupported = Boolean(getSpeechRecognitionCtor());
  const [activeTarget, setActiveTarget] = useState(null);
  const [status, setStatus] = useState(() => ({
    tone: isSupported ? 'ready' : 'warning',
    message: isSupported
      ? 'Ready! Click any microphone button or the big orange-red button and speak.'
      : 'Voice input is unavailable in this browser (use Chrome/Edge). Manual typing works normally.',
    preview: '',
  }));

  const recognitionRef = useRef(null);
  const activeTargetRef = useRef(null);
  const manualStopRef = useRef(false);
  const restartTimerRef = useRef(null);
  const languageRef = useRef(language);
  const continuousRef = useRef(continuous);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopListening = useCallback(
    (quiet = false) => {
      manualStopRef.current = true;
      clearRestartTimer();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors if already ended
        }
        recognitionRef.current = null;
      }
      activeTargetRef.current = null;
      setActiveTarget(null);
      if (!quiet) {
        setStatus((prev) => ({
          tone: 'ready',
          message: 'Voice listening stopped.',
          preview: prev.preview,
        }));
      }
    },
    [clearRestartTimer]
  );

  useEffect(() => {
    return () => {
      stopListening(true);
    };
  }, [stopListening]);

  const notifyStatus = useCallback((message, tone = 'success', preview = '') => {
    setStatus({ tone, message, preview });
  }, []);

  const startFieldDictation = useCallback(
    ({ targetKey, fieldType = 'text', promptLabel, onValue }) => {
      const SpeechRecognition = getSpeechRecognitionCtor();
      if (!SpeechRecognition) {
        setStatus({
          tone: 'warning',
          message: 'Voice recognition requires Google Chrome or Microsoft Edge. Manual entry works normally.',
          preview: '',
        });
        return;
      }

      if (activeTargetRef.current === targetKey) {
        stopListening();
        return;
      }

      stopListening(true);
      manualStopRef.current = false;

      const recognition = new SpeechRecognition();
      recognition.lang = languageRef.current || 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognitionRef.current = recognition;
      activeTargetRef.current = targetKey;
      setActiveTarget(targetKey);
      setStatus({
        tone: 'listening',
        message: promptLabel || 'Listening... Speak clearly into your microphone.',
        preview: '',
      });

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        const formatted = formatDictatedFieldValue(transcript, fieldType);
        if (formatted !== '' || fieldType !== 'number') {
          onValue(formatted, transcript);
          setStatus({
            tone: 'success',
            message: 'Voice typed successfully!',
            preview: transcript,
          });
        } else {
          setStatus({
            tone: 'warning',
            message: 'Could not recognize a number. Please speak digits clearly or type manually.',
            preview: transcript,
          });
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'aborted' && manualStopRef.current) return;
        setStatus({
          tone: 'error',
          message: describeSpeechError(event.error),
          preview: '',
        });
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
          activeTargetRef.current = null;
          setActiveTarget(null);
        }
      };

      try {
        recognition.start();
      } catch {
        recognitionRef.current = null;
        activeTargetRef.current = null;
        setActiveTarget(null);
        setStatus({
          tone: 'error',
          message: 'Unable to start microphone. Check browser permissions or try again.',
          preview: '',
        });
      }
    },
    [stopListening]
  );

  const startSmartVoiceAdd = useCallback(
    ({ onParsedItem }) => {
      const SpeechRecognition = getSpeechRecognitionCtor();
      if (!SpeechRecognition) {
        setStatus({
          tone: 'warning',
          message: 'Voice recognition requires Google Chrome or Microsoft Edge. Manual entry works normally.',
          preview: '',
        });
        return;
      }

      if (activeTargetRef.current === 'smart') {
        stopListening();
        return;
      }

      const launchSession = () => {
        stopListening(true);
        manualStopRef.current = false;

        const recognition = new SpeechRecognition();
        recognition.lang = languageRef.current || 'en-IN';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognitionRef.current = recognition;
        activeTargetRef.current = 'smart';
        setActiveTarget('smart');
        setStatus({
          tone: 'listening',
          message: 'Listening... Speak Item & Price together (e.g., "Engine Oil 450" or "Brake Shoe 220")',
          preview: '',
        });

        let shouldRestartContinuous = false;

        recognition.onresult = (event) => {
          const rawTranscript = event.results?.[0]?.[0]?.transcript?.trim() || '';
          const parsed = parseSpokenItemAndPrice(rawTranscript);
          onParsedItem(parsed);
          setStatus({
            tone: 'success',
            message: `Voice Added: "${parsed.item}" — ₹${parsed.price || 0}${
              continuousRef.current ? ' (Listening for next item...)' : ''
            }`,
            preview: rawTranscript,
          });
          if (continuousRef.current && !manualStopRef.current) {
            shouldRestartContinuous = true;
          }
        };

        recognition.onerror = (event) => {
          if (event.error === 'aborted' && manualStopRef.current) return;
          shouldRestartContinuous = false;
          setStatus({
            tone: 'error',
            message: describeSpeechError(event.error),
            preview: '',
          });
        };

        recognition.onend = () => {
          if (recognitionRef.current === recognition) {
            recognitionRef.current = null;
            activeTargetRef.current = null;
            setActiveTarget(null);
          }
          if (shouldRestartContinuous && continuousRef.current && !manualStopRef.current) {
            clearRestartTimer();
            restartTimerRef.current = setTimeout(() => {
              launchSession();
            }, 550);
          }
        };

        try {
          recognition.start();
        } catch {
          recognitionRef.current = null;
          activeTargetRef.current = null;
          setActiveTarget(null);
          setStatus({
            tone: 'error',
            message: 'Unable to start microphone. Check browser permissions or try again.',
            preview: '',
          });
        }
      };

      launchSession();
    },
    [clearRestartTimer, stopListening]
  );

  return {
    isSupported,
    activeTarget,
    status,
    notifyStatus,
    startFieldDictation,
    startSmartVoiceAdd,
    stopListening,
  };
}

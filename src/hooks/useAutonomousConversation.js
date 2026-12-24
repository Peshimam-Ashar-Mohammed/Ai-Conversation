import { useCallback, useEffect, useRef, useState } from 'react';
import { generateGeminiTurn, generateGroqTurn } from '../lib/apiClients';
import { estimateTokens } from '../lib/conversationEngine';

function createMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Orchestrates autonomous alternating turns between Google Gemini and Groq.
 * Uses an in-flight mutex, run generation ID, and AbortController to guarantee
 * zero duplicate simultaneous API calls and clean Pause/Reset behavior.
 */
export function useAutonomousConversation(config) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused' | 'error'
  const [messages, setMessages] = useState([]);
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [nextSpeaker, setNextSpeaker] = useState('gemini');
  const [cooldownSec, setCooldownSec] = useState(null);
  const [error, setError] = useState(null);
  const [contextStats, setContextStats] = useState({
    droppedCount: 0,
    estimatedTokens: 0,
  });

  const statusRef = useRef('idle');
  const inFlightRef = useRef(false);
  const runIdRef = useRef(0);
  const abortControllerRef = useRef(null);
  const timerRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const messagesRef = useRef([]);
  const nextSpeakerRef = useRef('gemini');
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCooldownSec(null);
  }, []);

  const abortInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const setStatusSynced = useCallback((next) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const runNextTurnRef = useRef(null);

  const scheduleNextTurn = useCallback(
    (runId, delayMs) => {
      clearTimers();
      if (statusRef.current !== 'running' || runId !== runIdRef.current) return;

      const targetTime = Date.now() + delayMs;
      setCooldownSec(Math.ceil(delayMs / 1000));

      countdownIntervalRef.current = window.setInterval(() => {
        if (statusRef.current !== 'running' || runId !== runIdRef.current) {
          clearTimers();
          return;
        }
        const remaining = Math.max(0, targetTime - Date.now());
        setCooldownSec(remaining > 0 ? Math.ceil(remaining / 1000) : null);
      }, 200);

      timerRef.current = window.setTimeout(() => {
        clearTimers();
        if (statusRef.current === 'running' && runId === runIdRef.current) {
          runNextTurnRef.current?.(runId);
        }
      }, delayMs);
    },
    [clearTimers]
  );

  const runNextTurn = useCallback(
    async (runId) => {
      // Strictly prevent duplicate simultaneous requests or stale loops.
      if (
        statusRef.current !== 'running' ||
        runId !== runIdRef.current ||
        inFlightRef.current
      ) {
        return;
      }

      const speaker = nextSpeakerRef.current;
      const currentConfig = configRef.current;
      const historySnapshot = messagesRef.current;
      const modelUsed =
        speaker === 'gemini' ? currentConfig.geminiModel : currentConfig.groqModel;

      inFlightRef.current = true;
      setActiveSpeaker(speaker);
      setError(null);
      setCooldownSec(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result =
          speaker === 'gemini'
            ? await generateGeminiTurn({
                apiKey: currentConfig.geminiKey,
                model: currentConfig.geminiModel,
                history: historySnapshot,
                lengthPresetId: currentConfig.lengthPreset,
                signal: controller.signal,
              })
            : await generateGroqTurn({
                apiKey: currentConfig.groqKey,
                model: currentConfig.groqModel,
                history: historySnapshot,
                lengthPresetId: currentConfig.lengthPreset,
                signal: controller.signal,
              });

        // Ignore response if user paused, reset, or triggered another cycle mid-flight.
        if (statusRef.current !== 'running' || runId !== runIdRef.current) {
          return;
        }

        const updatedCount = historySnapshot.length + 1;
        const turnRound = Math.ceil(updatedCount / 2);

        const newMessage = {
          id: createMessageId(),
          speaker,
          text: result.text,
          timestamp: Date.now(),
          round: turnRound,
          model: modelUsed,
          tokensEstimate: estimateTokens(result.text),
          usageTokens: result.usageTokens,
        };

        const updatedHistory = [...historySnapshot, newMessage];
        messagesRef.current = updatedHistory;
        setMessages(updatedHistory);

        setContextStats({
          droppedCount: result.droppedCount || 0,
          estimatedTokens: result.estimatedContextTokens || 0,
        });

        const followingSpeaker = speaker === 'gemini' ? 'groq' : 'gemini';
        nextSpeakerRef.current = followingSpeaker;
        setNextSpeaker(followingSpeaker);

        inFlightRef.current = false;
        abortControllerRef.current = null;
        setActiveSpeaker(null);

        const delayMs = Math.max(100, currentConfig.turnDelayMs ?? 2000);
        scheduleNextTurn(runId, delayMs);
      } catch (err) {
        if (err?.name === 'AbortError' || runId !== runIdRef.current) {
          return;
        }

        inFlightRef.current = false;
        abortControllerRef.current = null;
        setActiveSpeaker(null);
        clearTimers();

        setError({
          provider: err?.provider || speaker,
          message: err?.message || 'An unexpected error stopped the conversation.',
          kind: err?.kind || 'api',
          status: err?.status ?? null,
          retryAfterSec: err?.retryAfterSec ?? null,
          timestamp: Date.now(),
        });
        setStatusSynced('error');
      } finally {
        if (runId === runIdRef.current && inFlightRef.current && statusRef.current !== 'running') {
          inFlightRef.current = false;
          setActiveSpeaker(null);
        }
      }
    },
    [clearTimers, scheduleNextTurn, setStatusSynced]
  );

  useEffect(() => {
    runNextTurnRef.current = runNextTurn;
  }, [runNextTurn]);

  const play = useCallback(() => {
    const currentConfig = configRef.current;
    const missing = [];
    if (!currentConfig.geminiKey.trim()) missing.push('Google Gemini');
    if (!currentConfig.groqKey.trim()) missing.push('Groq');

    if (missing.length > 0) {
      setError({
        provider: missing.length === 1 && missing[0] === 'Groq' ? 'groq' : 'gemini',
        message: `Enter your ${missing.join(' and ')} API key${missing.length > 1 ? 's' : ''} in Settings before starting.`,
        kind: 'auth',
        status: null,
        retryAfterSec: null,
        timestamp: Date.now(),
      });
      setStatusSynced('error');
      return false;
    }

    if (statusRef.current === 'running' || inFlightRef.current) {
      return true;
    }

    clearTimers();
    abortInFlight();
    inFlightRef.current = false;
    setError(null);

    const nextRunId = runIdRef.current + 1;
    runIdRef.current = nextRunId;
    setStatusSynced('running');

    // Start immediately on Play / Resume.
    runNextTurnRef.current?.(nextRunId);
    return true;
  }, [abortInFlight, clearTimers, setStatusSynced]);

  const pause = useCallback(() => {
    if (statusRef.current !== 'running' && !inFlightRef.current) {
      return;
    }

    runIdRef.current += 1;
    clearTimers();
    abortInFlight();
    inFlightRef.current = false;
    setActiveSpeaker(null);
    setStatusSynced('paused');
  }, [abortInFlight, clearTimers, setStatusSynced]);

  const skipWait = useCallback(() => {
    if (statusRef.current !== 'running' || inFlightRef.current) {
      return;
    }
    clearTimers();
    runNextTurnRef.current?.(runIdRef.current);
  }, [clearTimers]);

  const reset = useCallback(() => {
    runIdRef.current += 1;
    clearTimers();
    abortInFlight();
    inFlightRef.current = false;

    messagesRef.current = [];
    nextSpeakerRef.current = 'gemini';

    setMessages([]);
    setActiveSpeaker(null);
    setNextSpeaker('gemini');
    setError(null);
    setContextStats({ droppedCount: 0, estimatedTokens: 0 });
    setStatusSynced('idle');
  }, [abortInFlight, clearTimers, setStatusSynced]);

  useEffect(() => {
    return () => {
      runIdRef.current += 1;
      clearTimers();
      abortInFlight();
      inFlightRef.current = false;
    };
  }, [abortInFlight, clearTimers]);

  const round = messages.length === 0 ? 0 : Math.ceil(messages.length / 2);

  return {
    status,
    messages,
    round,
    activeSpeaker,
    nextSpeaker,
    cooldownSec,
    contextStats,
    error,
    play,
    pause,
    reset,
    skipWait,
    clearError: () => setError(null),
  };
}

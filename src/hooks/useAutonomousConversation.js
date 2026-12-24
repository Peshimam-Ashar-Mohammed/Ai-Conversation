import { useCallback, useEffect, useRef, useState } from 'react';
import { generateTurn } from '../lib/apiClients';
import { estimateTokens } from '../lib/conversationEngine';

function createMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Orchestrates autonomous alternating turns between Model 1 and Model 2.
 * Uses an in-flight mutex, run generation ID, and AbortController to prevent
 * duplicate simultaneous requests and handle Pause/Reset/Skip cleanly.
 */
export function useAutonomousConversation(config) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'paused' | 'error'
  const [messages, setMessages] = useState([]);
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [nextSpeaker, setNextSpeaker] = useState('model1');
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
  const nextSpeakerRef = useRef('model1');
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
      }, 150);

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
      const apiKey =
        speaker === 'model1' ? currentConfig.model1Key : currentConfig.model2Key;

      inFlightRef.current = true;
      setActiveSpeaker(speaker);
      setError(null);
      setCooldownSec(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const result = await generateTurn({
          slot: speaker,
          apiKey,
          history: historySnapshot,
          lengthPresetId: currentConfig.lengthPreset,
          signal: controller.signal,
        });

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
          tokensEstimate: estimateTokens(result.text),
          usageTokens: result.usageTokens,
          providerLabel: result.providerLabel,
        };

        const updatedHistory = [...historySnapshot, newMessage];
        messagesRef.current = updatedHistory;
        setMessages(updatedHistory);

        setContextStats({
          droppedCount: result.droppedCount || 0,
          estimatedTokens: result.estimatedContextTokens || 0,
        });

        const followingSpeaker = speaker === 'model1' ? 'model2' : 'model1';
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
          slot: err?.slot || speaker,
          provider: err?.provider || null,
          message: err?.message || 'An unexpected error stopped the conversation.',
          kind: err?.kind || 'api',
          status: err?.status ?? null,
          retryAfterSec: err?.retryAfterSec ?? null,
          timestamp: Date.now(),
        });
        setStatusSynced('error');
      } finally {
        if (
          runId === runIdRef.current &&
          inFlightRef.current &&
          statusRef.current !== 'running'
        ) {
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
    if (!currentConfig.model1Key.trim()) missing.push('Model 1');
    if (!currentConfig.model2Key.trim()) missing.push('Model 2');

    if (missing.length > 0) {
      setError({
        slot: missing.length === 1 && missing[0] === 'Model 2' ? 'model2' : 'model1',
        provider: null,
        message: `Enter an API key for ${missing.join(' and ')} before starting.`,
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
    nextSpeakerRef.current = 'model1';

    setMessages([]);
    setActiveSpeaker(null);
    setNextSpeaker('model1');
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

/**
 * Direct browser API clients for Google Gemini and Groq.
 * No backend, no proxy, no database, and no key persistence.
 */

import {
  RESPONSE_LENGTH_PRESETS,
  buildGeminiContents,
  buildGroqMessages,
  buildSystemPrompt,
} from './conversationEngine';

export class ProviderApiError extends Error {
  constructor(message, { provider, status = null, kind = 'api', retryAfterSec = null } = {}) {
    super(message);
    this.name = 'ProviderApiError';
    this.provider = provider;
    this.status = status;
    this.kind = kind; // 'cors' | 'rate_limit' | 'auth' | 'model' | 'network' | 'empty' | 'safety' | 'api'
    this.retryAfterSec = retryAfterSec;
  }
}

function parseRetryAfter(headerValue) {
  if (!headerValue) return null;
  const numeric = Number(headerValue);
  if (Number.isFinite(numeric) && numeric >= 0) {
    return Math.ceil(numeric);
  }
  const parsedDate = Date.parse(headerValue);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(1, Math.ceil((parsedDate - Date.now()) / 1000));
  }
  return null;
}

function isLikelyCorsOrNetworkError(err) {
  return (
    err instanceof TypeError &&
    /failed to fetch|networkerror|load failed|fetch/i.test(err.message || '')
  );
}

function buildCorsMessage(providerLabel) {
  return (
    `${providerLabel} request could not be completed directly from the browser. ` +
    `This is commonly caused by CORS restrictions, a blocked network request, or offline status. ` +
    `Because TWO MINDS is strictly frontend-only (no backend proxy), the browser cannot bypass provider CORS policies.`
  );
}

function extractApiErrorMessage(data, fallback) {
  if (!data || typeof data !== 'object') return fallback;
  if (typeof data.error === 'string') return data.error;
  if (data.error && typeof data.error.message === 'string') return data.error.message;
  if (typeof data.message === 'string') return data.message;
  return fallback;
}

function classifyHttpError({ provider, providerLabel, status, message, retryAfterSec }) {
  if (status === 429) {
    const waitHint = retryAfterSec ? ` Try again in ~${retryAfterSec}s.` : ' Wait briefly or raise the turn interval.';
    return new ProviderApiError(
      `${providerLabel} rate limit reached (HTTP 429): ${message}.${waitHint}`,
      { provider, status, kind: 'rate_limit', retryAfterSec }
    );
  }

  if (status === 401 || status === 403) {
    return new ProviderApiError(
      `${providerLabel} rejected the API key or denied access (HTTP ${status}): ${message}.`,
      { provider, status, kind: 'auth' }
    );
  }

  if (status === 404) {
    return new ProviderApiError(
      `${providerLabel} model or endpoint not found (HTTP 404): ${message}. Select a different model in Settings.`,
      { provider, status, kind: 'model' }
    );
  }

  return new ProviderApiError(
    `${providerLabel} API error (HTTP ${status}): ${message}.`,
    { provider, status, kind: 'api' }
  );
}

export async function generateGeminiTurn({
  apiKey,
  model,
  history,
  lengthPresetId,
  signal,
}) {
  const trimmedKey = (apiKey || '').trim();
  const trimmedModel = (model || '').trim();

  if (!trimmedKey) {
    throw new ProviderApiError('Missing Google Gemini API key. Open Settings to add it.', {
      provider: 'gemini',
      kind: 'auth',
    });
  }

  if (!trimmedModel) {
    throw new ProviderApiError('Missing Google Gemini model ID. Open Settings to choose one.', {
      provider: 'gemini',
      kind: 'model',
    });
  }

  const preset = RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.medium;
  const { contents, droppedCount, estimatedTokens } = buildGeminiContents(history);
  const systemPrompt = buildSystemPrompt('gemini', lengthPresetId);

  const generationConfig = {
    temperature: 0.9,
    maxOutputTokens: preset.maxTokens,
  };

  // Disable thinking tokens on Gemini 2.5 Flash variants so short replies aren't consumed by hidden reasoning.
  if (/^gemini-2\.5-flash/i.test(trimmedModel)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    trimmedModel
  )}:generateContent?key=${encodeURIComponent(trimmedKey)}`;

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents,
        generationConfig,
      }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isLikelyCorsOrNetworkError(err)) {
      throw new ProviderApiError(buildCorsMessage('Google Gemini'), {
        provider: 'gemini',
        kind: 'cors',
      });
    }
    throw new ProviderApiError(`Google Gemini request failed: ${err?.message || 'Unknown error'}.`, {
      provider: 'gemini',
      kind: 'network',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw classifyHttpError({
      provider: 'gemini',
      providerLabel: 'Google Gemini',
      status: response.status,
      message: extractApiErrorMessage(data, response.statusText || 'Request failed'),
      retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
    });
  }

  if (data?.promptFeedback?.blockReason) {
    throw new ProviderApiError(
      `Google Gemini blocked the request (${data.promptFeedback.blockReason}).`,
      { provider: 'gemini', kind: 'safety' }
    );
  }

  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts
    .filter((part) => part && typeof part.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();

  if (!text) {
    const finishReason = candidate?.finishReason;
    if (finishReason === 'SAFETY' || finishReason === 'RECITATION') {
      throw new ProviderApiError(
        `Google Gemini stopped without returning text (reason: ${finishReason}).`,
        { provider: 'gemini', kind: 'safety' }
      );
    }
    if (finishReason === 'MAX_TOKENS') {
      throw new ProviderApiError(
        'Google Gemini hit its output token limit before producing visible text. Try selecting a longer response length or a non-thinking model in Settings.',
        { provider: 'gemini', kind: 'empty' }
      );
    }
    throw new ProviderApiError(
      `Google Gemini returned an empty response${finishReason ? ` (finishReason: ${finishReason})` : ''}.`,
      { provider: 'gemini', kind: 'empty' }
    );
  }

  return {
    text,
    droppedCount,
    estimatedContextTokens: estimatedTokens,
    usageTokens: data?.usageMetadata?.candidatesTokenCount ?? null,
    finishReason: candidate?.finishReason ?? null,
  };
}

export async function generateGroqTurn({
  apiKey,
  model,
  history,
  lengthPresetId,
  signal,
}) {
  const trimmedKey = (apiKey || '').trim();
  const trimmedModel = (model || '').trim();

  if (!trimmedKey) {
    throw new ProviderApiError('Missing Groq API key. Open Settings to add it.', {
      provider: 'groq',
      kind: 'auth',
    });
  }

  if (!trimmedModel) {
    throw new ProviderApiError('Missing Groq model ID. Open Settings to choose one.', {
      provider: 'groq',
      kind: 'model',
    });
  }

  const preset = RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.medium;
  const { messages, droppedCount, estimatedTokens } = buildGroqMessages(
    history,
    lengthPresetId
  );

  let response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedKey}`,
      },
      body: JSON.stringify({
        model: trimmedModel,
        messages,
        max_tokens: preset.maxTokens,
        temperature: 0.9,
      }),
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isLikelyCorsOrNetworkError(err)) {
      throw new ProviderApiError(buildCorsMessage('Groq'), {
        provider: 'groq',
        kind: 'cors',
      });
    }
    throw new ProviderApiError(`Groq request failed: ${err?.message || 'Unknown error'}.`, {
      provider: 'groq',
      kind: 'network',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw classifyHttpError({
      provider: 'groq',
      providerLabel: 'Groq',
      status: response.status,
      message: extractApiErrorMessage(data, response.statusText || 'Request failed'),
      retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
    });
  }

  const choice = data?.choices?.[0];
  const text = (choice?.message?.content || '').trim();

  if (!text) {
    const finishReason = choice?.finish_reason;
    throw new ProviderApiError(
      `Groq returned an empty response${finishReason ? ` (finish_reason: ${finishReason})` : ''}.`,
      { provider: 'groq', kind: 'empty' }
    );
  }

  return {
    text,
    droppedCount,
    estimatedContextTokens: estimatedTokens,
    usageTokens: data?.usage?.completion_tokens ?? null,
    finishReason: choice?.finish_reason ?? null,
  };
}

export async function fetchGroqModels(apiKey, signal) {
  const trimmedKey = (apiKey || '').trim();
  if (!trimmedKey) {
    throw new ProviderApiError('Enter your Groq API key first to load available models.', {
      provider: 'groq',
      kind: 'auth',
    });
  }

  let response;
  try {
    response = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${trimmedKey}`,
      },
      signal,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isLikelyCorsOrNetworkError(err)) {
      throw new ProviderApiError(buildCorsMessage('Groq'), {
        provider: 'groq',
        kind: 'cors',
      });
    }
    throw new ProviderApiError(`Could not load Groq models: ${err?.message || 'Unknown error'}.`, {
      provider: 'groq',
      kind: 'network',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw classifyHttpError({
      provider: 'groq',
      providerLabel: 'Groq',
      status: response.status,
      message: extractApiErrorMessage(data, response.statusText || 'Failed to fetch models'),
      retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
    });
  }

  const excludedPattern = /(whisper|guard|safeguard|tts|orpheus|playai|distil-whisper|embedding)/i;

  return (data?.data || [])
    .filter((m) => m && typeof m.id === 'string' && m.active !== false && !excludedPattern.test(m.id))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((m) => ({
      id: m.id,
      label: m.id,
    }));
}

export async function fetchGeminiModels(apiKey, signal) {
  const trimmedKey = (apiKey || '').trim();
  if (!trimmedKey) {
    throw new ProviderApiError('Enter your Gemini API key first to load available models.', {
      provider: 'gemini',
      kind: 'auth',
    });
  }

  let response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}`,
      {
        method: 'GET',
        signal,
      }
    );
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    if (isLikelyCorsOrNetworkError(err)) {
      throw new ProviderApiError(buildCorsMessage('Google Gemini'), {
        provider: 'gemini',
        kind: 'cors',
      });
    }
    throw new ProviderApiError(`Could not load Gemini models: ${err?.message || 'Unknown error'}.`, {
      provider: 'gemini',
      kind: 'network',
    });
  }

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw classifyHttpError({
      provider: 'gemini',
      providerLabel: 'Google Gemini',
      status: response.status,
      message: extractApiErrorMessage(data, response.statusText || 'Failed to fetch models'),
      retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
    });
  }

  const excludedPattern = /(embedding|imagen|veo|aqa|tts|audio|robotics|computer-use)/i;

  return (data?.models || [])
    .filter(
      (m) =>
        m &&
        typeof m.name === 'string' &&
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes('generateContent') &&
        !excludedPattern.test(m.name)
    )
    .map((m) => {
      const id = m.name.replace(/^models\//, '');
      return {
        id,
        label: m.displayName ? `${m.displayName} (${id})` : id,
      };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

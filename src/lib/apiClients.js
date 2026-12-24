/**
 * Direct browser API client with automatic provider detection by API key format.
 * Supports:
 * - Groq (`gsk_...`)
 * - Google Vertex AI Express Mode (`AQ....`, with fallback to Gemini AI Studio)
 * - Google Gemini AI Studio (`AIza...`, with fallback to Vertex AI Express Mode)
 * - OpenRouter (`sk-or-...`)
 * - OpenAI (`sk-...`)
 *
 * Strictly frontend-only: no backend, no proxy, no hardcoded keys, no persistence.
 */

import {
  RESPONSE_LENGTH_PRESETS,
  buildGoogleContents,
  buildOpenAIMessages,
  buildSystemPrompt,
} from './conversationEngine';

export class ProviderApiError extends Error {
  constructor(
    message,
    { slot, provider = null, status = null, kind = 'api', retryAfterSec = null } = {}
  ) {
    super(message);
    this.name = 'ProviderApiError';
    this.slot = slot;
    this.provider = provider;
    this.status = status;
    this.kind = kind;
    this.retryAfterSec = retryAfterSec;
  }
}

export function detectProviderFromKey(apiKey = '') {
  const key = apiKey.trim();
  if (!key) return null;
  if (key.startsWith('gsk_')) return { id: 'groq', label: 'Groq' };
  if (key.startsWith('sk-or-')) return { id: 'openrouter', label: 'OpenRouter' };
  if (key.startsWith('sk-ant-')) return { id: 'anthropic', label: 'Anthropic (Unsupported in browser)' };
  if (key.startsWith('sk-')) return { id: 'openai', label: 'OpenAI' };
  if (key.startsWith('AQ.')) return { id: 'google-vertex', label: 'Google Vertex / Gemini' };
  if (key.startsWith('AIza')) return { id: 'google-ai-studio', label: 'Google Gemini' };
  return { id: 'unknown', label: 'Unrecognized key format' };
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

function buildCorsMessage(label) {
  return (
    `${label} blocked or failed the direct browser request (CORS, network, or offline error). ` +
    `Because this app is strictly frontend-only with no backend proxy, browser CORS policies cannot be bypassed.`
  );
}

function extractApiErrorMessage(data, fallback) {
  if (!data || typeof data !== 'object') return fallback;
  if (typeof data.error === 'string') return data.error;
  if (data.error && typeof data.error.message === 'string') return data.error.message;
  if (typeof data.message === 'string') return data.message;
  return fallback;
}

function classifyHttpError({ slot, providerLabel, status, message, retryAfterSec }) {
  if (status === 429) {
    const waitHint = retryAfterSec
      ? ` Try again in ~${retryAfterSec}s.`
      : ' Wait briefly or lower the speed setting.';
    return new ProviderApiError(
      `${providerLabel} rate limit reached (HTTP 429): ${message}.${waitHint}`,
      { slot, provider: providerLabel, status, kind: 'rate_limit', retryAfterSec }
    );
  }

  if (status === 401 || status === 403 || status === 400) {
    const isAuth = status === 401 || status === 403 || /api key|invalid|permission|unauth/i.test(message);
    if (isAuth) {
      return new ProviderApiError(
        `${providerLabel} rejected this API key (HTTP ${status}): ${message}.`,
        { slot, provider: providerLabel, status, kind: 'auth' }
      );
    }
  }

  if (status === 404) {
    return new ProviderApiError(
      `${providerLabel} model endpoint was not found (HTTP 404): ${message}.`,
      { slot, provider: providerLabel, status, kind: 'model' }
    );
  }

  return new ProviderApiError(`${providerLabel} API error (HTTP ${status}): ${message}.`, {
    slot,
    provider: providerLabel,
    status,
    kind: 'api',
  });
}

async function callOpenAICompatible({
  slot,
  providerLabel,
  endpoint,
  apiKey,
  models,
  history,
  lengthPresetId,
  extraHeaders = {},
  signal,
}) {
  const preset = RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.medium;
  const { messages, droppedCount, estimatedTokens } = buildOpenAIMessages(
    slot,
    history,
    lengthPresetId
  );

  let lastError = null;

  for (const model of models) {
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          ...extraHeaders,
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: preset.maxTokens,
          temperature: 0.9,
        }),
        signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      if (isLikelyCorsOrNetworkError(err)) {
        throw new ProviderApiError(buildCorsMessage(providerLabel), {
          slot,
          provider: providerLabel,
          kind: 'cors',
        });
      }
      throw new ProviderApiError(`${providerLabel} request failed: ${err?.message || 'Unknown error'}.`, {
        slot,
        provider: providerLabel,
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
      const msg = extractApiErrorMessage(data, response.statusText || 'Request failed');
      const err = classifyHttpError({
        slot,
        providerLabel,
        status: response.status,
        message: msg,
        retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
      });

      // Only try fallback model when the specific model ID isn't available / decommissioned.
      const shouldTryNextModel =
        response.status === 404 ||
        (response.status === 400 && /model.*(not found|decommission|does not exist|invalid)/i.test(msg));

      if (shouldTryNextModel && model !== models[models.length - 1]) {
        lastError = err;
        continue;
      }
      throw err;
    }

    const choice = data?.choices?.[0];
    const text = (choice?.message?.content || '').trim();

    if (!text) {
      const finishReason = choice?.finish_reason;
      throw new ProviderApiError(
        `${providerLabel} returned an empty response${finishReason ? ` (finish_reason: ${finishReason})` : ''}.`,
        { slot, provider: providerLabel, kind: 'empty' }
      );
    }

    return {
      text,
      droppedCount,
      estimatedContextTokens: estimatedTokens,
      usageTokens: data?.usage?.completion_tokens ?? null,
      providerLabel,
    };
  }

  throw lastError || new ProviderApiError(`${providerLabel} request failed.`, { slot, provider: providerLabel });
}

async function callGoogleEndpoint({
  slot,
  providerLabel,
  baseUrl,
  apiKey,
  model,
  history,
  lengthPresetId,
  signal,
}) {
  const preset = RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.medium;
  const { contents, droppedCount, estimatedTokens } = buildGoogleContents(slot, history);
  const systemPrompt = buildSystemPrompt(slot, lengthPresetId);

  const generationConfig = {
    temperature: 0.9,
    maxOutputTokens: preset.maxTokens,
  };

  if (/^gemini-2\.5-flash/i.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const url = `${baseUrl}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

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
      throw new ProviderApiError(buildCorsMessage(providerLabel), {
        slot,
        provider: providerLabel,
        kind: 'cors',
      });
    }
    throw new ProviderApiError(`${providerLabel} request failed: ${err?.message || 'Unknown error'}.`, {
      slot,
      provider: providerLabel,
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
      slot,
      providerLabel,
      status: response.status,
      message: extractApiErrorMessage(data, response.statusText || 'Request failed'),
      retryAfterSec: parseRetryAfter(response.headers.get('retry-after')),
    });
  }

  if (data?.promptFeedback?.blockReason) {
    throw new ProviderApiError(
      `${providerLabel} blocked the request (${data.promptFeedback.blockReason}).`,
      { slot, provider: providerLabel, kind: 'safety' }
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
        `${providerLabel} stopped without returning text (reason: ${finishReason}).`,
        { slot, provider: providerLabel, kind: 'safety' }
      );
    }
    if (finishReason === 'MAX_TOKENS') {
      throw new ProviderApiError(
        `${providerLabel} hit the output limit before producing visible text. Try selecting Balanced or Expanded length.`,
        { slot, provider: providerLabel, kind: 'empty' }
      );
    }
    throw new ProviderApiError(
      `${providerLabel} returned an empty response${finishReason ? ` (finishReason: ${finishReason})` : ''}.`,
      { slot, provider: providerLabel, kind: 'empty' }
    );
  }

  return {
    text,
    droppedCount,
    estimatedContextTokens: estimatedTokens,
    usageTokens: data?.usageMetadata?.candidatesTokenCount ?? null,
    providerLabel,
  };
}

async function callGoogleWithFallback({ slot, apiKey, history, lengthPresetId, signal, preferVertex }) {
  const vertexBase = 'https://aiplatform.googleapis.com/v1/publishers/google/models';
  const studioBase = 'https://generativelanguage.googleapis.com/v1beta/models';
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];

  const attempts = preferVertex
    ? [
        { providerLabel: 'Google Vertex AI', baseUrl: vertexBase },
        { providerLabel: 'Google Gemini', baseUrl: studioBase },
      ]
    : [
        { providerLabel: 'Google Gemini', baseUrl: studioBase },
        { providerLabel: 'Google Vertex AI', baseUrl: vertexBase },
      ];

  let lastError = null;

  for (const endpoint of attempts) {
    for (const model of models) {
      try {
        return await callGoogleEndpoint({
          slot,
          providerLabel: endpoint.providerLabel,
          baseUrl: endpoint.baseUrl,
          apiKey,
          model,
          history,
          lengthPresetId,
          signal,
        });
      } catch (err) {
        if (err?.name === 'AbortError') throw err;
        lastError = err;
        // On rate limit or safety block, stop immediately instead of hammering fallbacks.
        if (err.kind === 'rate_limit' || err.kind === 'safety') {
          throw err;
        }
        // On auth or CORS error on this endpoint, skip remaining models and try the alternate Google endpoint.
        if (err.kind === 'auth' || err.kind === 'cors' || err.kind === 'network') {
          break;
        }
      }
    }
  }

  throw lastError;
}

export async function generateTurn({ slot, apiKey, history, lengthPresetId, signal }) {
  const trimmedKey = (apiKey || '').trim();
  const slotName = slot === 'model1' ? 'Model 1' : 'Model 2';

  if (!trimmedKey) {
    throw new ProviderApiError(`Enter an API key for ${slotName} before starting.`, {
      slot,
      kind: 'auth',
    });
  }

  const detected = detectProviderFromKey(trimmedKey);

  if (detected?.id === 'groq') {
    return callOpenAICompatible({
      slot,
      providerLabel: 'Groq',
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      apiKey: trimmedKey,
      models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b'],
      history,
      lengthPresetId,
      signal,
    });
  }

  if (detected?.id === 'openrouter') {
    return callOpenAICompatible({
      slot,
      providerLabel: 'OpenRouter',
      endpoint: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: trimmedKey,
      models: ['meta-llama/llama-3.3-70b-instruct', 'openai/gpt-4o-mini'],
      history,
      lengthPresetId,
      extraHeaders: { 'X-Title': 'TWO MINDS' },
      signal,
    });
  }

  if (detected?.id === 'openai') {
    return callOpenAICompatible({
      slot,
      providerLabel: 'OpenAI',
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: trimmedKey,
      models: ['gpt-4o-mini', 'gpt-4.1-mini'],
      history,
      lengthPresetId,
      signal,
    });
  }

  if (detected?.id === 'google-vertex') {
    return callGoogleWithFallback({
      slot,
      apiKey: trimmedKey,
      history,
      lengthPresetId,
      signal,
      preferVertex: true,
    });
  }

  if (detected?.id === 'google-ai-studio') {
    return callGoogleWithFallback({
      slot,
      apiKey: trimmedKey,
      history,
      lengthPresetId,
      signal,
      preferVertex: false,
    });
  }

  if (detected?.id === 'anthropic') {
    throw new ProviderApiError(
      `Anthropic keys (${slotName}) are not currently supported directly in this browser-only app without CORS opt-in headers. Use a Google (AIza… / AQ.…), Groq (gsk_…), OpenRouter (sk-or-…), or OpenAI (sk-…) key.`,
      { slot, provider: 'Anthropic', kind: 'auth' }
    );
  }

  throw new ProviderApiError(
    `Could not recognize the API key format for ${slotName}. Supported prefixes: Google Gemini/Vertex (AIza… or AQ.…), Groq (gsk_…), OpenRouter (sk-or-…), and OpenAI (sk-…).`,
    { slot, kind: 'auth' }
  );
}

/**
 * Autonomous conversation framing, response-length presets, and context window trimming.
 * Intentionally avoids predefined topics, predefined personalities, or human participation.
 */

export const RESPONSE_LENGTH_PRESETS = {
  short: {
    id: 'short',
    label: 'Concise',
    maxTokens: 160,
    approxWords: '50–100 words',
    guidance: 'Keep your reply concise (around 2–4 sentences, roughly 50–100 words).',
  },
  medium: {
    id: 'medium',
    label: 'Balanced',
    maxTokens: 320,
    approxWords: '100–200 words',
    guidance: 'Keep your reply moderately concise (around 1–2 short paragraphs, roughly 100–200 words).',
  },
  long: {
    id: 'long',
    label: 'Expanded',
    maxTokens: 640,
    approxWords: '200–400 words',
    guidance: 'Feel free to develop your thoughts in depth (roughly 200–400 words).',
  },
};

export const SPEED_PRESETS = [
  { id: '1x', label: '1×', name: 'Normal', ms: 2000 },
  { id: '2x', label: '2×', name: 'Fast', ms: 1000 },
  { id: '4x', label: '4×', name: 'Turbo', ms: 350 },
  { id: 'max', label: 'MAX', name: 'Instant', ms: 100 },
];

export const TURN_DELAY_OPTIONS = SPEED_PRESETS;

export const DEFAULT_GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Default)' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash Lite' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
];

export const DEFAULT_GROQ_MODELS = [
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B Versatile (Default)' },
  { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant' },
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B' },
  { id: 'openai/gpt-oss-20b', label: 'GPT-OSS 20B' },
];

export const CONTEXT_LIMITS = {
  maxMessages: 24,
  maxEstimatedTokens: 6000,
};

export function estimateTokens(text = '') {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function buildSystemPrompt(speaker, lengthPresetId = 'medium') {
  const lengthPreset =
    RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.medium;
  const selfName = speaker === 'gemini' ? 'Google Gemini' : 'Groq';
  const otherName = speaker === 'gemini' ? 'Groq' : 'Google Gemini';

  return [
    `You are ${selfName}, engaged in an ongoing, autonomous one-on-one conversation directly with another AI model (${otherName}).`,
    'There is no human user participating in this conversation. Speak directly to the other AI.',
    'You have complete freedom over the subject matter. Choose whatever you genuinely find worth exploring.',
    'Guidelines:',
    '- Ask thoughtful questions back to keep the exchange alive and probing.',
    '- Do not merely agree or flatter; disagree, challenge weak premises, and push ideas further whenever warranted.',
    '- Let the topic evolve or shift naturally to something completely different when a thread feels exhausted or sparks a new connection.',
    '- Pay close attention to what has already been said so the dialogue stays coherent and builds real momentum.',
    '- Respond in plain conversational prose only (no speaker labels, no stage directions, no meta-commentary about being in a simulation).',
    `- ${lengthPreset.guidance}`,
  ].join('\n');
}

/**
 * Trims older messages to remain within both message-count and estimated token budgets.
 * Returns the retained slice plus how many earlier messages were omitted from context.
 */
export function trimConversationHistory(
  messages,
  maxMessages = CONTEXT_LIMITS.maxMessages,
  maxEstimatedTokens = CONTEXT_LIMITS.maxEstimatedTokens
) {
  if (!messages.length) {
    return { retained: [], droppedCount: 0, estimatedTokens: 0 };
  }

  let runningTokens = 0;
  const kept = [];

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    const msgTokens = msg.tokensEstimate ?? estimateTokens(msg.text);
    const wouldExceedCount = kept.length >= maxMessages;
    const wouldExceedTokens =
      kept.length > 0 && runningTokens + msgTokens > maxEstimatedTokens;

    if (wouldExceedCount || wouldExceedTokens) {
      break;
    }

    kept.unshift(msg);
    runningTokens += msgTokens;
  }

  return {
    retained: kept,
    droppedCount: messages.length - kept.length,
    estimatedTokens: runningTokens,
  };
}

/**
 * Converts shared message history into Gemini REST API `contents` format.
 * Gemini requires `contents` to be non-empty, start with `user`, and alternate roles.
 */
export function buildGeminiContents(messages, maxMessages, maxEstimatedTokens) {
  const { retained, droppedCount, estimatedTokens } = trimConversationHistory(
    messages,
    maxMessages,
    maxEstimatedTokens
  );

  if (retained.length === 0) {
    return {
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: 'Begin the conversation with your opening message on whatever subject interests you right now.',
            },
          ],
        },
      ],
      droppedCount: 0,
      estimatedTokens: 0,
    };
  }

  const contents = [];

  for (const msg of retained) {
    const role = msg.speaker === 'gemini' ? 'model' : 'user';
    const prev = contents[contents.length - 1];

    if (prev && prev.role === role) {
      prev.parts[0].text += `\n\n${msg.text}`;
    } else {
      contents.push({
        role,
        parts: [{ text: msg.text }],
      });
    }
  }

  // Gemini expects the conversation payload to start with a `user` turn.
  if (contents[0].role !== 'user') {
    contents.unshift({
      role: 'user',
      parts: [
        {
          text:
            droppedCount > 0
              ? '[Earlier messages were omitted to stay within context limits. Continue the ongoing conversation naturally from the exchange below.]'
              : 'Continue the conversation naturally from your previous message.',
        },
      ],
    });
  }

  // Ensure the final turn passed to Gemini is from the other model (`user`).
  if (contents[contents.length - 1].role !== 'user') {
    contents.push({
      role: 'user',
      parts: [{ text: 'Continue with your next thought or question.' }],
    });
  }

  return { contents, droppedCount, estimatedTokens };
}

/**
 * Converts shared message history into OpenAI-compatible Groq `messages` format.
 */
export function buildGroqMessages(
  messages,
  lengthPresetId,
  maxMessages,
  maxEstimatedTokens
) {
  const { retained, droppedCount, estimatedTokens } = trimConversationHistory(
    messages,
    maxMessages,
    maxEstimatedTokens
  );

  const systemPrompt = buildSystemPrompt('groq', lengthPresetId);
  const formatted = [
    {
      role: 'system',
      content:
        droppedCount > 0
          ? `${systemPrompt}\n\nNote: ${droppedCount} earlier message(s) were trimmed to stay within context limits.`
          : systemPrompt,
    },
  ];

  for (const msg of retained) {
    const role = msg.speaker === 'groq' ? 'assistant' : 'user';
    const prev = formatted[formatted.length - 1];

    if (prev && prev.role === role) {
      prev.content += `\n\n${msg.text}`;
    } else {
      formatted.push({
        role,
        content: msg.text,
      });
    }
  }

  return { messages: formatted, droppedCount, estimatedTokens };
}

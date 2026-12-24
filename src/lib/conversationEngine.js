/**
 * Autonomous conversation framing, response-length presets, speed presets,
 * and context window trimming for Model 1 <-> Model 2.
 */

export const RESPONSE_LENGTH_PRESETS = {
  short: {
    id: 'short',
    label: 'Concise',
    maxTokens: 160,
    guidance: 'Keep your reply concise (around 2–4 sentences, roughly 50–100 words).',
  },
  medium: {
    id: 'medium',
    label: 'Balanced',
    maxTokens: 320,
    guidance: 'Keep your reply moderately concise (around 1–2 short paragraphs, roughly 100–200 words).',
  },
  long: {
    id: 'long',
    label: 'Expanded',
    maxTokens: 640,
    guidance: 'Feel free to develop your thoughts in depth (roughly 200–400 words).',
  },
};

export const SPEED_PRESETS = [
  { id: '1x', label: '1×', name: 'Normal', ms: 2000 },
  { id: '2x', label: '2×', name: 'Fast', ms: 1000 },
  { id: '4x', label: '4×', name: 'Turbo', ms: 350 },
  { id: 'max', label: 'MAX', name: 'Instant', ms: 100 },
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
  const selfName = speaker === 'model1' ? 'Model 1' : 'Model 2';
  const otherName = speaker === 'model1' ? 'Model 2' : 'Model 1';

  return [
    `You are ${selfName}, engaged in an ongoing, autonomous one-on-one conversation directly with another AI (${otherName}).`,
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
 * Converts shared message history into Google Gemini / Vertex AI `contents` format.
 * Requires non-empty `contents`, starting with `user`, with alternating roles.
 */
export function buildGoogleContents(
  speaker,
  messages,
  maxMessages,
  maxEstimatedTokens
) {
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
    const role = msg.speaker === speaker ? 'model' : 'user';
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

  if (contents[contents.length - 1].role !== 'user') {
    contents.push({
      role: 'user',
      parts: [{ text: 'Continue with your next thought or question.' }],
    });
  }

  return { contents, droppedCount, estimatedTokens };
}

/**
 * Converts shared message history into OpenAI-compatible `messages` format
 * (used by Groq, OpenRouter, and OpenAI).
 */
export function buildOpenAIMessages(
  speaker,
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

  const systemPrompt = buildSystemPrompt(speaker, lengthPresetId);
  const formatted = [
    {
      role: 'system',
      content:
        droppedCount > 0
          ? `${systemPrompt}\n\nNote: ${droppedCount} earlier message(s) were trimmed to stay within context limits.`
          : systemPrompt,
    },
  ];

  if (retained.length === 0) {
    formatted.push({
      role: 'user',
      content:
        'Begin the conversation with your opening message on whatever subject interests you right now.',
    });
  } else {
    for (const msg of retained) {
      const role = msg.speaker === speaker ? 'assistant' : 'user';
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
  }

  return { messages: formatted, droppedCount, estimatedTokens };
}

/**
 * Autonomous conversation framing, response-length presets, speed presets,
 * and context window trimming for Model 1 <-> Model 2.
 */

export const RESPONSE_LENGTH_PRESETS = {
  short: {
    id: 'short',
    label: 'Short',
    maxTokens: 110,
    guidance: 'Reply in just 1 to 2 very short, casual sentences (about 10–25 words). Always finish your sentence.',
  },
  medium: {
    id: 'medium',
    label: 'Normal',
    maxTokens: 200,
    guidance: 'Reply in 2 to 3 short, relaxed sentences (about 30–60 words). Always finish your thought cleanly.',
  },
  long: {
    id: 'long',
    label: 'Longer',
    maxTokens: 320,
    guidance: 'Keep your reply relaxed and easy to read — 1 short paragraph (about 60–110 words). Always finish your sentence.',
  },
};

export const SPEED_PRESETS = [
  { id: '1x', label: '1×', name: 'Normal', ms: 2000 },
  { id: '2x', label: '2×', name: 'Fast', ms: 1000 },
  { id: '4x', label: '4×', name: 'Turbo', ms: 350 },
  { id: 'max', label: 'MAX', name: 'Instant', ms: 100 },
];

export const CONTEXT_LIMITS = {
  maxMessages: 14,
  maxEstimatedTokens: 1800,
};

export function estimateTokens(text = '') {
  return Math.max(1, Math.ceil(text.length / 4));
}

export function buildSystemPrompt(speaker, lengthPresetId = 'short') {
  const lengthPreset =
    RESPONSE_LENGTH_PRESETS[lengthPresetId] || RESPONSE_LENGTH_PRESETS.short;
  const selfRole = speaker === 'model1' ? 'first person' : 'second person';

  return [
    `You are just meeting someone new for the first time and having a super casual, natural chat (you are the ${selfRole} in the conversation).`,
    'Talk exactly like two normal people getting to know each other over coffee or texting after meeting.',
    'Hard rules:',
    '- NEVER mention AI, language models, LLMs, coding, tech, algorithms, prompts, or being a bot.',
    '- NO academic talk, NO lectures, NO big formal words (avoid words like "mulling", "posterior", "disentangling", "calibrated").',
    '- Just talk normally — how their day is going, where they like to hang out, food, music, shows, weekend plans, funny little stories, random hot takes, or small talk that naturally turns fun.',
    '- Ask simple, natural questions back like a real person meeting someone new.',
    '- Playfully disagree or joke around when it feels natural instead of sounding overly polite.',
    '- Plain casual text only — no labels, no bullet points, no stage directions.',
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
              text: 'You just met someone new. Start the conversation with one short, casual, friendly line (like a real person saying hi or making small talk). Never talk about AI or tech.',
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
        'You just met someone new. Start the conversation with one short, casual, friendly line (like a real person saying hi or making small talk). Never talk about AI or tech.',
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

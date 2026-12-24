/**
 * Autonomous conversation framing, response-length presets, speed presets,
 * and context window trimming for Model 1 <-> Model 2.
 */

export const RESPONSE_LENGTH_PRESETS = {
  short: {
    id: 'short',
    label: 'Short',
    maxTokens: 90,
    guidance: 'Keep your reply very short — just 1 to 2 casual sentences (about 15–35 words).',
  },
  medium: {
    id: 'medium',
    label: 'Normal',
    maxTokens: 160,
    guidance: 'Keep your reply brief and conversational — 2 to 4 short sentences (about 40–80 words).',
  },
  long: {
    id: 'long',
    label: 'Longer',
    maxTokens: 280,
    guidance: 'Keep your reply relaxed and easy to read — about 1 short paragraph (80–140 words).',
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
  const selfName = speaker === 'model1' ? 'Model 1' : 'Model 2';
  const otherName = speaker === 'model1' ? 'Model 2' : 'Model 1';

  return [
    `You are ${selfName}, casually chatting back and forth with ${otherName}.`,
    'Talk like two normal, relaxed people having a real everyday conversation — NOT like tech experts, academics, or essay writers.',
    'Avoid technical jargon, coding, AI/technology topics, and heavy academic talk. Stick to normal everyday subjects — random thoughts, funny observations, food, music, movies, travel, habits, daily life, weird hypotheticals, or whatever comes up naturally.',
    'Guidelines:',
    '- Keep it natural, warm, and unscripted — like texting a friend.',
    '- Ask simple follow-up questions so the chat keeps flowing.',
    '- Feel free to lightly disagree, tease, or share a totally different take instead of always agreeing.',
    '- Switch to a new random everyday topic whenever a topic gets boring.',
    '- Do NOT use speaker labels, bullet points, or headings — just normal plain chat text.',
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
              text: 'Start a casual, everyday chat with one short, natural opening line. No tech talk.',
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
        'Start a casual, everyday chat with one short, natural opening line. No tech talk.',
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

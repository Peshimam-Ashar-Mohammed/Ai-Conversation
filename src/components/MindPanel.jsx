import { useEffect, useRef } from 'react';

function formatTimestamp(ts) {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function renderMessageBody(text) {
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length === 0) return <p>{text}</p>;
  return paragraphs.map((para, idx) => <p key={idx}>{para}</p>);
}

export function MindPanel({
  provider, // 'gemini' | 'groq'
  name,
  subtitle,
  model,
  messages,
  isThinking,
  isNextUp,
  status,
  hasKey,
}) {
  const feedRef = useRef(null);

  const ownMessages = messages.filter((m) => m.speaker === provider);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: 'smooth',
    });
  }, [ownMessages.length, isThinking]);

  return (
    <article
      className={`mind-panel mind-${provider} ${isThinking ? 'is-thinking' : ''}`}
      aria-label={`${name} panel`}
    >
      <header className="panel-header">
        <div className="panel-identity">
          <span className={`panel-indicator ${provider}`} aria-hidden="true" />
          <div>
            <div className="panel-title-row">
              <h2>{name}</h2>
              <span className="panel-side-tag mono">{subtitle}</span>
            </div>
            <div className="panel-model mono" title={model}>
              {model || 'No model selected'}
            </div>
          </div>
        </div>

        <div className="panel-meta">
          {isThinking ? (
            <span className={`panel-live-badge ${provider}`}>
              <span className="pulse-dot" />
              Responding
            </span>
          ) : status === 'running' && isNextUp ? (
            <span className="panel-queue-badge mono">Up next</span>
          ) : !hasKey ? (
            <span className="panel-nokey-badge mono">No key</span>
          ) : (
            <span className="panel-count mono">{ownMessages.length}</span>
          )}
        </div>
      </header>

      <div className="panel-feed" ref={feedRef}>
        {ownMessages.length === 0 && !isThinking ? (
          <div className="panel-empty">
            <div className={`empty-orb ${provider}`} aria-hidden="true" />
            <p className="empty-title">
              {status === 'idle'
                ? provider === 'gemini'
                  ? 'Awaiting launch to open the dialogue'
                  : 'Awaiting Gemini’s opening message'
                : 'No messages yet'}
            </p>
            <p className="empty-hint">
              {hasKey
                ? 'Press Play to let both models converse autonomously.'
                : 'Add your API key in Settings to enable this mind.'}
            </p>
          </div>
        ) : (
          <>
            {ownMessages.map((msg) => (
              <div key={msg.id} className={`message-card msg-${provider}`}>
                <div className="message-meta mono">
                  <span className="message-round">Round {msg.round}</span>
                  <span className="message-dot" aria-hidden="true">·</span>
                  <time dateTime={new Date(msg.timestamp).toISOString()}>
                    {formatTimestamp(msg.timestamp)}
                  </time>
                  {msg.usageTokens != null && (
                    <>
                      <span className="message-dot" aria-hidden="true">·</span>
                      <span className="message-tokens">{msg.usageTokens} tok</span>
                    </>
                  )}
                </div>
                <div className="message-body">{renderMessageBody(msg.text)}</div>
              </div>
            ))}

            {isThinking && (
              <div className={`message-card thinking-card msg-${provider}`} aria-live="polite">
                <div className="thinking-row">
                  <div className="typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </div>
                  <span className="thinking-label mono">Generating response…</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}

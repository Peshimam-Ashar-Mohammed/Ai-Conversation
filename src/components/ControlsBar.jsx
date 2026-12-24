import { AlertTriangle, Pause, Play, RotateCcw, X } from 'lucide-react';

export function ControlsBar({
  status,
  hasMessages,
  contextStats,
  error,
  onPlay,
  onPause,
  onReset,
  onOpenSettings,
  onDismissError,
}) {
  const isRunning = status === 'running';
  const playLabel = status === 'paused' || (status === 'error' && hasMessages) ? 'Resume' : 'Play';

  return (
    <section className="controls-shell" aria-label="Conversation controls">
      <div className="controls-row">
        <div className="controls-buttons">
          <button
            type="button"
            className="ctrl-btn ctrl-play"
            onClick={onPlay}
            disabled={isRunning}
          >
            <Play size={15} fill="currentColor" />
            <span>{playLabel}</span>
          </button>

          <button
            type="button"
            className="ctrl-btn ctrl-pause"
            onClick={onPause}
            disabled={!isRunning}
          >
            <Pause size={15} />
            <span>Pause</span>
          </button>

          <button
            type="button"
            className="ctrl-btn ctrl-reset"
            onClick={onReset}
            disabled={!hasMessages && status === 'idle' && !error}
          >
            <RotateCcw size={15} />
            <span>Reset</span>
          </button>
        </div>

        <div className="controls-meta mono">
          {contextStats.droppedCount > 0 ? (
            <span className="context-note" title="Older turns are retained visually but trimmed from API payloads to stay within context limits.">
              Context trimmed: {contextStats.droppedCount} older msg{contextStats.droppedCount === 1 ? '' : 's'} omitted
            </span>
          ) : (
            <span className="context-note muted">
              Gemini initiates · Groq responds · Browser-only
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <AlertTriangle size={16} className="error-icon" />
          <div className="error-body">
            <div className="error-header">
              <span className="error-title">
                {error.kind === 'cors'
                  ? 'Browser CORS / Network Restriction'
                  : error.kind === 'rate_limit'
                  ? 'Rate Limit Reached'
                  : error.kind === 'auth'
                  ? 'API Key Required or Rejected'
                  : error.kind === 'model'
                  ? 'Model Unavailable'
                  : 'Conversation Halted'}
              </span>
              {error.provider && (
                <span className={`provider-chip ${error.provider}`}>
                  {error.provider === 'gemini' ? 'Gemini' : 'Groq'}
                </span>
              )}
            </div>
            <p className="error-message">{error.message}</p>
            {(error.kind === 'auth' || error.kind === 'model') && (
              <button type="button" className="error-action-link" onClick={onOpenSettings}>
                Open Settings
              </button>
            )}
          </div>
          <button
            type="button"
            className="error-dismiss"
            onClick={onDismissError}
            aria-label="Dismiss error message"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </section>
  );
}

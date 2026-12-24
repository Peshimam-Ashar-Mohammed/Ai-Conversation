import {
  AlertTriangle,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  X,
  Zap,
} from 'lucide-react';
import { SPEED_PRESETS } from '../lib/conversationEngine';

export function ControlsBar({
  status,
  hasMessages,
  cooldownSec,
  activeSpeaker,
  speedPreset,
  contextStats,
  error,
  onPlay,
  onPause,
  onReset,
  onCycleSpeed,
  onSelectSpeed,
  onSkipWait,
  onDismissError,
}) {
  const isRunning = status === 'running';
  const canSkipWait = isRunning && !activeSpeaker && cooldownSec !== null;
  const playLabel =
    status === 'paused' || (status === 'error' && hasMessages) ? 'Resume' : 'Play';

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

          <span className="controls-divider" aria-hidden="true" />

          <button
            type="button"
            className={`ctrl-btn ctrl-speed ${speedPreset.id !== '1x' ? 'is-boosted' : ''}`}
            onClick={onCycleSpeed}
            title={`Speed: ${speedPreset.name} (${speedPreset.ms}ms pause). Click to speed up.`}
          >
            <Zap size={15} />
            <span>Speed {speedPreset.label}</span>
          </button>

          <div className="speed-chips" role="radiogroup" aria-label="Conversation speed">
            {SPEED_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={speedPreset.id === preset.id}
                className={speedPreset.id === preset.id ? 'active' : ''}
                onClick={() => onSelectSpeed(preset.id)}
                title={`${preset.name} (${preset.ms}ms between turns)`}
              >
                <span className="mono">{preset.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="ctrl-btn ctrl-skip"
            onClick={onSkipWait}
            disabled={!canSkipWait}
            title="Skip the wait timer and fire the next turn immediately"
          >
            <FastForward size={15} />
            <span>Next Now</span>
          </button>
        </div>

        <div className="controls-meta mono">
          {contextStats.droppedCount > 0 ? (
            <span
              className="context-note"
              title="Older turns are retained visually but trimmed from API payloads to stay within context limits."
            >
              Context trimmed: {contextStats.droppedCount} older msg
              {contextStats.droppedCount === 1 ? '' : 's'}
            </span>
          ) : (
            <span className="context-note muted">
              Single-page · Keys in memory only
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

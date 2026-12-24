import { Settings } from 'lucide-react';

function getStatusDisplay(status, activeSpeaker, nextSpeaker, cooldownSec) {
  if (status === 'running') {
    if (activeSpeaker === 'gemini') {
      return { label: 'Gemini is thinking…', tone: 'gemini' };
    }
    if (activeSpeaker === 'groq') {
      return { label: 'Groq is thinking…', tone: 'groq' };
    }
    if (cooldownSec !== null && cooldownSec > 0) {
      const name = nextSpeaker === 'gemini' ? 'Gemini' : 'Groq';
      return { label: `Next: ${name} in ${cooldownSec}s`, tone: 'running' };
    }
    return { label: 'Active', tone: 'running' };
  }

  if (status === 'paused') {
    return { label: 'Paused', tone: 'paused' };
  }

  if (status === 'error') {
    return { label: 'Stopped (Error)', tone: 'error' };
  }

  return { label: 'Idle', tone: 'idle' };
}

export function Header({
  status,
  activeSpeaker,
  nextSpeaker,
  cooldownSec,
  round,
  messageCount,
  keysConfigured,
  settingsOpen,
  onToggleSettings,
}) {
  const statusInfo = getStatusDisplay(status, activeSpeaker, nextSpeaker, cooldownSec);

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <span className="node node-gemini" />
          <span className="node node-groq" />
        </div>
        <div className="brand-text">
          <h1>TWO MINDS</h1>
          <span className="brand-sub">Autonomous AI Dialogue</span>
        </div>
      </div>

      <div className="header-telemetry">
        <div className="metric-pill" title="Completed and active exchange rounds">
          <span className="metric-label">ROUND</span>
          <span className="metric-value mono">{String(round).padStart(2, '0')}</span>
        </div>

        <div className="metric-pill metric-hide-sm" title="Total messages in this session">
          <span className="metric-label">MSGS</span>
          <span className="metric-value mono">{String(messageCount).padStart(2, '0')}</span>
        </div>

        <div className={`status-pill tone-${statusInfo.tone}`} role="status" aria-live="polite">
          <span className="status-dot" aria-hidden="true" />
          <span className="status-text">{statusInfo.label}</span>
        </div>

        <button
          type="button"
          className={`icon-btn ${settingsOpen ? 'active' : ''}`}
          onClick={onToggleSettings}
          aria-expanded={settingsOpen}
          aria-label="Toggle API and model settings"
          title="Settings"
        >
          <Settings size={16} />
          <span className="btn-label-sm">Settings</span>
          {!keysConfigured && <span className="attention-dot" aria-hidden="true" />}
        </button>
      </div>
    </header>
  );
}

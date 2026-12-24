export function Header({
  status,
  activeSpeaker,
  nextSpeaker,
  cooldownSec,
  round,
  messageCount,
}) {
  let statusInfo = { label: 'Idle', tone: 'idle' };

  if (status === 'running') {
    if (activeSpeaker === 'model1') {
      statusInfo = { label: 'Model 1 thinking…', tone: 'model1' };
    } else if (activeSpeaker === 'model2') {
      statusInfo = { label: 'Model 2 thinking…', tone: 'model2' };
    } else if (cooldownSec !== null && cooldownSec > 0) {
      const name = nextSpeaker === 'model1' ? 'Model 1' : 'Model 2';
      statusInfo = { label: `Next: ${name} in ${cooldownSec}s`, tone: 'running' };
    } else {
      statusInfo = { label: 'Active', tone: 'running' };
    }
  } else if (status === 'paused') {
    statusInfo = { label: 'Paused', tone: 'paused' };
  } else if (status === 'error') {
    statusInfo = { label: 'Stopped (Error)', tone: 'error' };
  }

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <span className="node node-model1" />
          <span className="node node-model2" />
        </div>
        <div className="brand-text">
          <h1>TWO MINDS</h1>
          <span className="brand-sub">Autonomous AI Dialogue</span>
        </div>
      </div>

      <div className="header-telemetry">
        <div className="metric-pill" title="Exchange round counter">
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
      </div>
    </header>
  );
}

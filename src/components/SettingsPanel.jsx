import { useState } from 'react';
import { Eye, EyeOff, ShieldAlert } from 'lucide-react';
import { RESPONSE_LENGTH_PRESETS } from '../lib/conversationEngine';
import { detectProviderFromKey } from '../lib/apiClients';

export function SettingsPanel({
  model1Key,
  onModel1KeyChange,
  model2Key,
  onModel2KeyChange,
  lengthPreset,
  onLengthPresetChange,
}) {
  const [showKey1, setShowKey1] = useState(false);
  const [showKey2, setShowKey2] = useState(false);

  const detected1 = detectProviderFromKey(model1Key);
  const detected2 = detectProviderFromKey(model2Key);

  return (
    <section className="config-strip" aria-label="API key configuration">
      <div className="config-grid">
        {/* Model 1 */}
        <div className="config-item">
          <div className="config-item-head">
            <label className="config-label" htmlFor="model1-key-input">
              <span className="panel-indicator model1" />
              Model 1 API Key
            </label>
            {detected1 && (
              <span
                className={`detected-tag mono ${
                  detected1.id === 'unknown' || detected1.id === 'anthropic' ? 'warn' : ''
                }`}
              >
                {detected1.label}
              </span>
            )}
          </div>
          <div className="secret-input-wrap">
            <input
              id="model1-key-input"
              type={showKey1 ? 'text' : 'password'}
              value={model1Key}
              onChange={(e) => onModel1KeyChange(e.target.value)}
              placeholder="Paste API key (AIza…, AQ.…, gsk_…, sk-…)"
              autoComplete="off"
              spellCheck="false"
            />
            <button
              type="button"
              className="secret-toggle"
              onClick={() => setShowKey1((prev) => !prev)}
              aria-label={showKey1 ? 'Hide Model 1 key' : 'Show Model 1 key'}
            >
              {showKey1 ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {/* Model 2 */}
        <div className="config-item">
          <div className="config-item-head">
            <label className="config-label" htmlFor="model2-key-input">
              <span className="panel-indicator model2" />
              Model 2 API Key
            </label>
            {detected2 && (
              <span
                className={`detected-tag mono ${
                  detected2.id === 'unknown' || detected2.id === 'anthropic' ? 'warn' : ''
                }`}
              >
                {detected2.label}
              </span>
            )}
          </div>
          <div className="secret-input-wrap">
            <input
              id="model2-key-input"
              type={showKey2 ? 'text' : 'password'}
              value={model2Key}
              onChange={(e) => onModel2KeyChange(e.target.value)}
              placeholder="Paste API key (gsk_…, AIza…, AQ.…, sk-…)"
              autoComplete="off"
              spellCheck="false"
            />
            <button
              type="button"
              className="secret-toggle"
              onClick={() => setShowKey2((prev) => !prev)}
              aria-label={showKey2 ? 'Hide Model 2 key' : 'Show Model 2 key'}
            >
              {showKey2 ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </div>

        {/* Reply length */}
        <div className="config-item config-length">
          <div className="config-item-head">
            <span className="config-label">Reply Length</span>
          </div>
          <div className="segmented-control compact" role="radiogroup" aria-label="Response length">
            {Object.values(RESPONSE_LENGTH_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={lengthPreset === preset.id}
                className={lengthPreset === preset.id ? 'active' : ''}
                onClick={() => onLengthPresetChange(preset.id)}
              >
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <p className="inline-security-note">
        <ShieldAlert size={13} className="security-icon-sm" />
        <span>
          <strong>Personal experimentation only:</strong> Keys stay in memory only (never committed or saved to <code>localStorage</code>) and are visible in browser network requests. Works with Google (<code>AIza…</code> / <code>AQ.…</code>), Groq (<code>gsk_…</code>), OpenRouter (<code>sk-or-…</code>), and OpenAI (<code>sk-…</code>).
        </span>
      </p>
    </section>
  );
}

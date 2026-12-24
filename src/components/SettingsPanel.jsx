import { useState } from 'react';
import { Eye, EyeOff, RefreshCw, ShieldAlert, X } from 'lucide-react';
import {
  DEFAULT_GEMINI_MODELS,
  DEFAULT_GROQ_MODELS,
  RESPONSE_LENGTH_PRESETS,
  TURN_DELAY_OPTIONS,
} from '../lib/conversationEngine';
import { fetchGeminiModels, fetchGroqModels } from '../lib/apiClients';

export function SettingsPanel({
  open,
  onClose,
  geminiKey,
  onGeminiKeyChange,
  geminiModel,
  onGeminiModelChange,
  groqKey,
  onGroqKeyChange,
  groqModel,
  onGroqModelChange,
  lengthPreset,
  onLengthPresetChange,
  turnDelayMs,
  onTurnDelayChange,
  isRunning,
}) {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);

  const [geminiModels, setGeminiModels] = useState(DEFAULT_GEMINI_MODELS);
  const [groqModels, setGroqModels] = useState(DEFAULT_GROQ_MODELS);

  const [loadingGeminiModels, setLoadingGeminiModels] = useState(false);
  const [loadingGroqModels, setLoadingGroqModels] = useState(false);

  const [geminiModelsStatus, setGeminiModelsStatus] = useState('');
  const [groqModelsStatus, setGroqModelsStatus] = useState('');

  if (!open) return null;

  const handleLoadGeminiModels = async () => {
    setLoadingGeminiModels(true);
    setGeminiModelsStatus('');
    try {
      const live = await fetchGeminiModels(geminiKey);
      if (live.length > 0) {
        setGeminiModels(live);
        if (!live.some((m) => m.id === geminiModel)) {
          onGeminiModelChange(live[0].id);
        }
        setGeminiModelsStatus(`Loaded ${live.length} available models.`);
      } else {
        setGeminiModelsStatus('No compatible generateContent models returned.');
      }
    } catch (err) {
      setGeminiModelsStatus(err?.message || 'Failed to load Gemini models.');
    } finally {
      setLoadingGeminiModels(false);
    }
  };

  const handleLoadGroqModels = async () => {
    setLoadingGroqModels(true);
    setGroqModelsStatus('');
    try {
      const live = await fetchGroqModels(groqKey);
      if (live.length > 0) {
        setGroqModels(live);
        if (!live.some((m) => m.id === groqModel)) {
          onGroqModelChange(live[0].id);
        }
        setGroqModelsStatus(`Loaded ${live.length} conversational models.`);
      } else {
        setGroqModelsStatus('No conversational models returned.');
      }
    } catch (err) {
      setGroqModelsStatus(err?.message || 'Failed to load Groq models.');
    } finally {
      setLoadingGroqModels(false);
    }
  };

  const geminiModelInList = geminiModels.some((m) => m.id === geminiModel);
  const groqModelInList = groqModels.some((m) => m.id === groqModel);

  return (
    <section className="settings-panel" aria-label="Settings">
      <div className="settings-header">
        <div>
          <h3>Settings</h3>
          <p className="settings-subtitle">
            Keys live in memory only and vanish when you close or refresh this tab.
          </p>
        </div>
        <button
          type="button"
          className="icon-btn compact"
          onClick={onClose}
          aria-label="Close settings"
        >
          <X size={16} />
        </button>
      </div>

      <div className="security-notice">
        <ShieldAlert size={16} className="security-icon" />
        <p>
          <strong>Personal experimentation only:</strong> Both APIs are called directly from your
          browser with no backend. Anyone inspecting browser network requests can see your API keys.
          Keys are never hardcoded, committed, or saved to <code>localStorage</code>.
        </p>
      </div>

      <div className="settings-grid">
        {/* Gemini Configuration */}
        <div className="settings-card">
          <div className="settings-card-title">
            <span className="panel-indicator gemini" />
            <span>Google Gemini (Left Panel)</span>
          </div>

          <label className="field-label" htmlFor="gemini-key-input">
            API Key
          </label>
          <div className="secret-input-wrap">
            <input
              id="gemini-key-input"
              type={showGeminiKey ? 'text' : 'password'}
              value={geminiKey}
              onChange={(e) => onGeminiKeyChange(e.target.value)}
              placeholder="Paste Google Gemini API key"
              autoComplete="off"
              spellCheck="false"
            />
            <button
              type="button"
              className="secret-toggle"
              onClick={() => setShowGeminiKey((prev) => !prev)}
              aria-label={showGeminiKey ? 'Hide Gemini key' : 'Show Gemini key'}
            >
              {showGeminiKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

          <div className="field-header-row">
            <label className="field-label" htmlFor="gemini-model-select">
              Model
            </label>
            <button
              type="button"
              className="text-action-btn"
              onClick={handleLoadGeminiModels}
              disabled={loadingGeminiModels || !geminiKey.trim()}
              title="Query live models from Google Gemini API"
            >
              <RefreshCw size={12} className={loadingGeminiModels ? 'spin' : ''} />
              <span>{loadingGeminiModels ? 'Loading…' : 'Refresh list'}</span>
            </button>
          </div>
          <select
            id="gemini-model-select"
            value={geminiModelInList ? geminiModel : '__custom__'}
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                onGeminiModelChange(e.target.value);
              }
            }}
          >
            {geminiModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
            {!geminiModelInList && <option value="__custom__">Custom: {geminiModel}</option>}
          </select>
          <input
            type="text"
            className="model-custom-input mono"
            value={geminiModel}
            onChange={(e) => onGeminiModelChange(e.target.value)}
            placeholder="Or type any Gemini model ID"
            aria-label="Custom Gemini model ID"
            spellCheck="false"
          />
          {geminiModelsStatus && <p className="field-feedback">{geminiModelsStatus}</p>}
        </div>

        {/* Groq Configuration */}
        <div className="settings-card">
          <div className="settings-card-title">
            <span className="panel-indicator groq" />
            <span>Groq (Right Panel)</span>
          </div>

          <label className="field-label" htmlFor="groq-key-input">
            API Key
          </label>
          <div className="secret-input-wrap">
            <input
              id="groq-key-input"
              type={showGroqKey ? 'text' : 'password'}
              value={groqKey}
              onChange={(e) => onGroqKeyChange(e.target.value)}
              placeholder="Paste Groq API key (gsk_...)"
              autoComplete="off"
              spellCheck="false"
            />
            <button
              type="button"
              className="secret-toggle"
              onClick={() => setShowGroqKey((prev) => !prev)}
              aria-label={showGroqKey ? 'Hide Groq key' : 'Show Groq key'}
            >
              {showGroqKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

          <div className="field-header-row">
            <label className="field-label" htmlFor="groq-model-select">
              Model
            </label>
            <button
              type="button"
              className="text-action-btn"
              onClick={handleLoadGroqModels}
              disabled={loadingGroqModels || !groqKey.trim()}
              title="Query live models from Groq API"
            >
              <RefreshCw size={12} className={loadingGroqModels ? 'spin' : ''} />
              <span>{loadingGroqModels ? 'Loading…' : 'Refresh list'}</span>
            </button>
          </div>
          <select
            id="groq-model-select"
            value={groqModelInList ? groqModel : '__custom__'}
            onChange={(e) => {
              if (e.target.value !== '__custom__') {
                onGroqModelChange(e.target.value);
              }
            }}
          >
            {groqModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
            {!groqModelInList && <option value="__custom__">Custom: {groqModel}</option>}
          </select>
          <input
            type="text"
            className="model-custom-input mono"
            value={groqModel}
            onChange={(e) => onGroqModelChange(e.target.value)}
            placeholder="Or type any Groq model ID"
            aria-label="Custom Groq model ID"
            spellCheck="false"
          />
          {groqModelsStatus && <p className="field-feedback">{groqModelsStatus}</p>}
        </div>
      </div>

      {/* Response length & turn pace */}
      <div className="settings-options-row">
        <div className="option-group">
          <span className="field-label">Response Length</span>
          <div className="segmented-control" role="radiogroup" aria-label="Response length">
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
                <small className="mono">{preset.maxTokens}t</small>
              </button>
            ))}
          </div>
        </div>

        <div className="option-group">
          <span className="field-label">Pause Between Turns</span>
          <div className="segmented-control" role="radiogroup" aria-label="Pause between turns">
            {TURN_DELAY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={turnDelayMs === opt.ms}
                className={turnDelayMs === opt.ms ? 'active' : ''}
                onClick={() => onTurnDelayChange(opt.ms)}
              >
                <span className="mono">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {isRunning && (
        <p className="settings-live-note">
          Changes to models, response length, or pace apply on the very next turn.
        </p>
      )}
    </section>
  );
}

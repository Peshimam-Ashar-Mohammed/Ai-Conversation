import { useState } from 'react';
import { Eye, EyeOff, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  DEFAULT_GEMINI_MODELS,
  DEFAULT_GROQ_MODELS,
  RESPONSE_LENGTH_PRESETS,
} from '../lib/conversationEngine';
import { fetchGeminiModels, fetchGroqModels } from '../lib/apiClients';

export function SettingsPanel({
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
}) {
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showGroqKey, setShowGroqKey] = useState(false);

  const [geminiModels, setGeminiModels] = useState(DEFAULT_GEMINI_MODELS);
  const [groqModels, setGroqModels] = useState(DEFAULT_GROQ_MODELS);

  const [loadingGeminiModels, setLoadingGeminiModels] = useState(false);
  const [loadingGroqModels, setLoadingGroqModels] = useState(false);

  const [geminiModelsStatus, setGeminiModelsStatus] = useState('');
  const [groqModelsStatus, setGroqModelsStatus] = useState('');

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
        setGeminiModelsStatus(`Loaded ${live.length} models.`);
      } else {
        setGeminiModelsStatus('No compatible models found.');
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
        setGroqModelsStatus(`Loaded ${live.length} models.`);
      } else {
        setGroqModelsStatus('No conversational models found.');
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
    <section className="config-strip" aria-label="Model and API key configuration">
      <div className="config-grid">
        {/* Gemini inline card */}
        <div className="config-item">
          <div className="config-item-head">
            <span className="config-label">
              <span className="panel-indicator gemini" />
              Gemini Key
            </span>
            <button
              type="button"
              className="text-action-btn"
              onClick={handleLoadGeminiModels}
              disabled={loadingGeminiModels || !geminiKey.trim()}
              title="Refresh available Gemini models"
            >
              <RefreshCw size={11} className={loadingGeminiModels ? 'spin' : ''} />
              <span>{loadingGeminiModels ? 'Loading' : 'Models'}</span>
            </button>
          </div>
          <div className="config-inputs-row">
            <div className="secret-input-wrap">
              <input
                id="gemini-key-input"
                type={showGeminiKey ? 'text' : 'password'}
                value={geminiKey}
                onChange={(e) => onGeminiKeyChange(e.target.value)}
                placeholder="Paste Gemini API key"
                autoComplete="off"
                spellCheck="false"
                aria-label="Google Gemini API key"
              />
              <button
                type="button"
                className="secret-toggle"
                onClick={() => setShowGeminiKey((prev) => !prev)}
                aria-label={showGeminiKey ? 'Hide Gemini key' : 'Show Gemini key'}
              >
                {showGeminiKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <select
              id="gemini-model-select"
              className="compact-select"
              value={geminiModelInList ? geminiModel : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  onGeminiModelChange(e.target.value);
                }
              }}
              aria-label="Gemini model"
            >
              {geminiModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
              {!geminiModelInList && <option value="__custom__">{geminiModel}</option>}
            </select>
          </div>
          {geminiModelsStatus && <p className="field-feedback">{geminiModelsStatus}</p>}
        </div>

        {/* Groq inline card */}
        <div className="config-item">
          <div className="config-item-head">
            <span className="config-label">
              <span className="panel-indicator groq" />
              Groq Key
            </span>
            <button
              type="button"
              className="text-action-btn"
              onClick={handleLoadGroqModels}
              disabled={loadingGroqModels || !groqKey.trim()}
              title="Refresh available Groq models"
            >
              <RefreshCw size={11} className={loadingGroqModels ? 'spin' : ''} />
              <span>{loadingGroqModels ? 'Loading' : 'Models'}</span>
            </button>
          </div>
          <div className="config-inputs-row">
            <div className="secret-input-wrap">
              <input
                id="groq-key-input"
                type={showGroqKey ? 'text' : 'password'}
                value={groqKey}
                onChange={(e) => onGroqKeyChange(e.target.value)}
                placeholder="Paste Groq API key (gsk_...)"
                autoComplete="off"
                spellCheck="false"
                aria-label="Groq API key"
              />
              <button
                type="button"
                className="secret-toggle"
                onClick={() => setShowGroqKey((prev) => !prev)}
                aria-label={showGroqKey ? 'Hide Groq key' : 'Show Groq key'}
              >
                {showGroqKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <select
              id="groq-model-select"
              className="compact-select"
              value={groqModelInList ? groqModel : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  onGroqModelChange(e.target.value);
                }
              }}
              aria-label="Groq model"
            >
              {groqModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id}
                </option>
              ))}
              {!groqModelInList && <option value="__custom__">{groqModel}</option>}
            </select>
          </div>
          {groqModelsStatus && <p className="field-feedback">{groqModelsStatus}</p>}
        </div>

        {/* Length picker */}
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
          <strong>Personal experimentation only:</strong> Keys stay in memory only (never committed or saved to <code>localStorage</code>) and are visible in browser network requests.
        </span>
      </p>
    </section>
  );
}

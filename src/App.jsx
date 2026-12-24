import { useState } from 'react';
import { Header } from './components/Header';
import { ControlsBar } from './components/ControlsBar';
import { SettingsPanel } from './components/SettingsPanel';
import { MindPanel } from './components/MindPanel';
import { useAutonomousConversation } from './hooks/useAutonomousConversation';
import {
  DEFAULT_GEMINI_MODELS,
  DEFAULT_GROQ_MODELS,
  SPEED_PRESETS,
} from './lib/conversationEngine';

export default function App() {
  // Strictly in-memory only — never hardcoded, committed, or persisted to localStorage/sessionStorage.
  const [geminiKey, setGeminiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(DEFAULT_GEMINI_MODELS[0].id);
  const [groqModel, setGroqModel] = useState(DEFAULT_GROQ_MODELS[0].id);
  const [lengthPreset, setLengthPreset] = useState('medium');
  const [speedId, setSpeedId] = useState('1x');

  const speedPreset =
    SPEED_PRESETS.find((preset) => preset.id === speedId) || SPEED_PRESETS[0];

  const {
    status,
    messages,
    round,
    activeSpeaker,
    nextSpeaker,
    cooldownSec,
    contextStats,
    error,
    play,
    pause,
    reset,
    skipWait,
    clearError,
  } = useAutonomousConversation({
    geminiKey,
    groqKey,
    geminiModel,
    groqModel,
    lengthPreset,
    turnDelayMs: speedPreset.ms,
  });

  const handleCycleSpeed = () => {
    const idx = SPEED_PRESETS.findIndex((preset) => preset.id === speedId);
    const next = SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
    setSpeedId(next.id);
    // Also cut short any active wait timer so speeding up feels instant.
    if (status === 'running' && !activeSpeaker && cooldownSec !== null) {
      skipWait();
    }
  };

  return (
    <div className="app-shell">
      <Header
        status={status}
        activeSpeaker={activeSpeaker}
        nextSpeaker={nextSpeaker}
        cooldownSec={cooldownSec}
        round={round}
        messageCount={messages.length}
      />

      <ControlsBar
        status={status}
        hasMessages={messages.length > 0}
        cooldownSec={cooldownSec}
        activeSpeaker={activeSpeaker}
        speedPreset={speedPreset}
        contextStats={contextStats}
        error={error}
        onPlay={play}
        onPause={pause}
        onReset={reset}
        onCycleSpeed={handleCycleSpeed}
        onSelectSpeed={setSpeedId}
        onSkipWait={skipWait}
        onDismissError={clearError}
      />

      <SettingsPanel
        geminiKey={geminiKey}
        onGeminiKeyChange={setGeminiKey}
        geminiModel={geminiModel}
        onGeminiModelChange={setGeminiModel}
        groqKey={groqKey}
        onGroqKeyChange={setGroqKey}
        groqModel={groqModel}
        onGroqModelChange={setGroqModel}
        lengthPreset={lengthPreset}
        onLengthPresetChange={setLengthPreset}
      />

      <main className="arena-grid" aria-label="Autonomous conversation panels">
        <MindPanel
          provider="gemini"
          name="Gemini"
          subtitle="LEFT"
          model={geminiModel}
          messages={messages}
          isThinking={activeSpeaker === 'gemini'}
          isNextUp={nextSpeaker === 'gemini'}
          status={status}
          hasKey={Boolean(geminiKey.trim())}
        />

        <MindPanel
          provider="groq"
          name="Groq"
          subtitle="RIGHT"
          model={groqModel}
          messages={messages}
          isThinking={activeSpeaker === 'groq'}
          isNextUp={nextSpeaker === 'groq'}
          status={status}
          hasKey={Boolean(groqKey.trim())}
        />
      </main>
    </div>
  );
}

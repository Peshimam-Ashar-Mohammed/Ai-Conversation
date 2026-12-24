import { useState } from 'react';
import { Header } from './components/Header';
import { ControlsBar } from './components/ControlsBar';
import { SettingsPanel } from './components/SettingsPanel';
import { MindPanel } from './components/MindPanel';
import { useAutonomousConversation } from './hooks/useAutonomousConversation';
import {
  DEFAULT_GEMINI_MODELS,
  DEFAULT_GROQ_MODELS,
  TURN_DELAY_OPTIONS,
} from './lib/conversationEngine';

export default function App() {
  // Strictly in-memory only — never hardcoded, committed, or persisted to localStorage/sessionStorage.
  const [geminiKey, setGeminiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [geminiModel, setGeminiModel] = useState(DEFAULT_GEMINI_MODELS[0].id);
  const [groqModel, setGroqModel] = useState(DEFAULT_GROQ_MODELS[0].id);
  const [lengthPreset, setLengthPreset] = useState('medium');
  const [turnDelayMs, setTurnDelayMs] = useState(TURN_DELAY_OPTIONS[1].ms);
  const [settingsOpen, setSettingsOpen] = useState(true);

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
    clearError,
  } = useAutonomousConversation({
    geminiKey,
    groqKey,
    geminiModel,
    groqModel,
    lengthPreset,
    turnDelayMs,
  });

  const keysConfigured = Boolean(geminiKey.trim() && groqKey.trim());

  const handlePlay = () => {
    const started = play();
    if (!started) {
      setSettingsOpen(true);
    } else if (settingsOpen) {
      setSettingsOpen(false);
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
        keysConfigured={keysConfigured}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((prev) => !prev)}
      />

      <ControlsBar
        status={status}
        hasMessages={messages.length > 0}
        contextStats={contextStats}
        error={error}
        onPlay={handlePlay}
        onPause={pause}
        onReset={reset}
        onOpenSettings={() => setSettingsOpen(true)}
        onDismissError={clearError}
      />

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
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
        turnDelayMs={turnDelayMs}
        onTurnDelayChange={setTurnDelayMs}
        isRunning={status === 'running'}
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

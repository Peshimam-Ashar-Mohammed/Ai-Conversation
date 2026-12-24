import { useState } from 'react';
import { Header } from './components/Header';
import { ControlsBar } from './components/ControlsBar';
import { SettingsPanel } from './components/SettingsPanel';
import { MindPanel } from './components/MindPanel';
import { useAutonomousConversation } from './hooks/useAutonomousConversation';
import { SPEED_PRESETS } from './lib/conversationEngine';

export default function App() {
  // Strictly in-memory only — never hardcoded, committed, or persisted to localStorage/sessionStorage.
  const [model1Key, setModel1Key] = useState('');
  const [model2Key, setModel2Key] = useState('');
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
    model1Key,
    model2Key,
    lengthPreset,
    turnDelayMs: speedPreset.ms,
  });

  const handleCycleSpeed = () => {
    const idx = SPEED_PRESETS.findIndex((preset) => preset.id === speedId);
    const next = SPEED_PRESETS[(idx + 1) % SPEED_PRESETS.length];
    setSpeedId(next.id);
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
        model1Key={model1Key}
        onModel1KeyChange={setModel1Key}
        model2Key={model2Key}
        onModel2KeyChange={setModel2Key}
        lengthPreset={lengthPreset}
        onLengthPresetChange={setLengthPreset}
      />

      <main className="arena-grid" aria-label="Autonomous conversation panels">
        <MindPanel
          slot="model1"
          name="Model 1"
          side="LEFT"
          messages={messages}
          isThinking={activeSpeaker === 'model1'}
          isNextUp={nextSpeaker === 'model1'}
          status={status}
          hasKey={Boolean(model1Key.trim())}
        />

        <MindPanel
          slot="model2"
          name="Model 2"
          side="RIGHT"
          messages={messages}
          isThinking={activeSpeaker === 'model2'}
          isNextUp={nextSpeaker === 'model2'}
          status={status}
          hasKey={Boolean(model2Key.trim())}
        />
      </main>
    </div>
  );
}

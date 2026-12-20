import { useRef, useState } from 'react';
import BackendGame from './components/BackendGame.jsx';
import TitleScreen, { readSettings } from './components/greenhouse/TitleScreen.jsx';
import StoryGame from './components/greenhouse/StoryGame.jsx';
import V2StoryGame, { readLastGameId } from './components/greenhouse/V2StoryGame.jsx';
import V21StoryGame, { readV21GameId } from './components/greenhouse/V21StoryGame.jsx';
import { story, START_NODE } from './stories/index.js';

const STORAGE_KEY = 'greenhouse-ui-progress-v1';
function freshProgress() { return { node: START_NODE, history: [] }; }
function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (saved && story[saved.node] && Array.isArray(saved.history)) return saved;
  } catch { /* ignore invalid browser data */ }
  return freshProgress();
}

export default function App({
  legacy = new URLSearchParams(window.location.search).get('version') === '2.0',
  dev = new URLSearchParams(window.location.search).get('dev') === '1',
}) {
  const [settings, setSettings] = useState(readSettings);
  const [screen, setScreen] = useState('home');
  const [v2ResumeId, setV2ResumeId] = useState('');
  const [progress, setProgress] = useState(freshProgress);
  const [message, setMessage] = useState('');
  const [backendSession, setBackendSession] = useState(null);
  const backendRequestGeneration = useRef(0);

  function choose(option) {
    if (!story[option.next]) {
      setMessage('找不到目標劇情節點，請檢查 next。');
      return;
    }
    setProgress(p => ({
      node: option.next,
      history: [...p.history, { from: p.node, next: option.next, label: option.label }],
    }));
    setMessage('');
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
      setMessage('進度已儲存在此瀏覽器');
    } catch {
      setMessage('無法儲存，請檢查瀏覽器設定');
    }
  }

  function start() {
    setProgress(freshProgress());
    setMessage('');
    setScreen('game');
  }

  function resume() {
    setProgress(loadProgress());
    setMessage('');
    setScreen('game');
  }

  function enterV2(continueSaved = false) {
    setV2ResumeId(continueSaved ? (legacy ? readLastGameId() : readV21GameId()) : '');
    setScreen('v2');
  }

  function reset() {
    if (window.confirm('重新開始目前劇情？已儲存的資料不會被清除。')) {
      setProgress(freshProgress());
      setMessage('已重新開始');
    }
  }

  function updateSettings(next) {
    setSettings(next);
    try {
      localStorage.setItem('greenhouse-ui-settings-v1', JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  let hasSave = false;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    hasSave = Boolean(saved && story[saved.node] && Array.isArray(saved.history));
  } catch { /* no usable local save */ }

  if (screen === 'backend') {
    return (
      <BackendGame
        session={backendSession}
        onSession={setBackendSession}
        requestGeneration={backendRequestGeneration}
        onExit={() => setScreen('home')}
      />
    );
  }

  if (screen === 'v2') {
    return (
      <div className={`greenhouse-app text-${settings.textSize}${settings.reducedMotion ? ' reduce-motion' : ''}`}>
        {legacy ? <V2StoryGame
          settings={settings}
          resumeId={v2ResumeId}
          onExit={() => setScreen('home')}
        /> : <V21StoryGame settings={settings} onSettings={updateSettings} resumeId={v2ResumeId} onExit={() => setScreen('home')} />}
      </div>
    );
  }

  if (screen === 'game') {
    return (
      <StoryGame
        progress={progress}
        onChoice={choose}
        onSave={save}
        onLoad={resume}
        hasSave={hasSave}
        onExit={() => setScreen('home')}
        onReset={reset}
        message={message}
        settings={settings}
      />
    );
  }

  return (
    <div className={`greenhouse-app text-${settings.textSize}${settings.reducedMotion ? ' reduce-motion' : ''}`}>
      <TitleScreen
        onBackend={() => setScreen('backend')}
        onStart={start}
        onStartV2={() => enterV2()}
        onContinue={resume}
        onContinueV2={() => enterV2(true)}
        hasSave={hasSave}
        hasV2Save={Boolean(legacy ? readLastGameId() : readV21GameId())}
        gameVersion={legacy ? '2.0' : '2.1'}
        devTools={legacy || dev}
        settings={settings}
        onSettings={updateSettings}
      />
    </div>
  );
}

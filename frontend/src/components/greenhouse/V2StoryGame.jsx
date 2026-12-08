import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowLeft, ChevronRight, Eye, EyeOff, History, Menu, Play, RefreshCw, X,
} from 'lucide-react';
import {
  createV2PresentationTracker, createV2Session, describeV2ApiError, V2ApiError,
} from '../../api/v2GameApi.js';
import GreenhouseScene from './GreenhouseScene.jsx';
import './styles/v2-story-game.css';

const LAST_GAME_ID_KEY = 'greenhouse-v2-last-game-id';
const PATIENTS = ['A', 'B', 'C'];
const PATIENT_NAMES = { A: '沈霧', B: '夏藤', C: '赤野' };

const ACTION_LABELS = {
  rationalAnalysis: '理性分析',
  gentleCompanion: '溫柔陪伴',
  forcedPruning: '強制修剪',
  coPlan: '共同制定療程',
  listenMemory: '聆聽回憶',
  professionalTreatment: '專業治療',
  overpromise: '過度承諾',
  transferTherapy: '轉移療法',
  independentPractice: '獨立練習',
};

// 劇情檔的 summary 是企劃摘要，可能含隱藏數值、觸發條件與未來天數劇情，正式畫面一律不顯示。
// 場景尚無逐句台詞時改顯示中性占位文案（措辭待團隊確認）。
export const PENDING_DIALOGUE_TEXT = '（本段正式台詞製作中）';

// 企劃 p.6 核心標記名稱；玩家畫面不顯示 K1～K3 代號。
const CORE_LABELS = {
  K1: '沈霧（重建界線）',
  K2: '夏藤（自我成長）',
  K3: '赤野（放下自責）',
};

// 企劃證據名稱（E1 p.4、E2 p.12、E3 p.14、E4 p.15、E5 p.17）；玩家畫面不顯示 E1～E5 代號。
const EVIDENCE_LABELS = {
  E1: '事故錄影',
  E2: '病歷編號',
  E3: '設備圖',
  E4: '母株紀錄',
  E5: '顧岑錄音',
};

// 企劃 p.20 危機救援與母株方案名稱，避免顯示英文指令 id。
const RESCUE_LABELS = {
  openWithConsent: '由他決定開門',
  forceOpen: '強制開門',
  wait: '等待',
  releaseIndependently: '引導自行鬆開',
  cutVine: '切斷',
  acceptClinging: '接受依附',
  returnPhoto: '交還照片並承認悲傷',
  sedate: '鎮靜處置',
  accompany: '陪伴',
};

const MOTHER_PLAN_LABELS = {
  support: '支持實驗',
  shutdown: '關閉裝置',
  vessel: '成為容器',
  evacuate: '公開並疏散',
};

const CRISIS_STAGE_LABELS = {
  inactive: '危機前夕',
  rescue: '個別救援階段',
  motherPlant: '母株最終選擇',
  complete: '危機已結算',
};

const EPILOGUE_LABELS = {
  autonomous_recovery: '自主康復',
  estranged_recovery: '疏離康復',
  dependent_care: '依附照護',
  long_term_care: '長期照護',
  ongoing_treatment: '持續療程',
};

function commandKey(command) {
  return JSON.stringify(Object.keys(command).sort().map(key => [key, command[key]]));
}

export function readLastGameId() {
  try {
    return globalThis.localStorage?.getItem(LAST_GAME_ID_KEY) || '';
  } catch {
    return '';
  }
}

function writeLastGameId(id) {
  try {
    if (id) globalThis.localStorage?.setItem(LAST_GAME_ID_KEY, id);
  } catch {
    // 忽略本機儲存空間限制
  }
}

function clearLastGameId(id) {
  try {
    if (id && readLastGameId() === id) globalThis.localStorage?.removeItem(LAST_GAME_ID_KEY);
  } catch {
    // 不影響其他存檔
  }
}

function formatCommandLabel(command) {
  const patient = command.patientId
    ? `：${PATIENT_NAMES[command.patientId] ?? command.patientId}`
    : command.target
      ? `：${PATIENT_NAMES[command.target] ?? command.target}`
      : '';
  switch (command.type) {
    case 'action':
      return `${ACTION_LABELS[command.id] ?? command.id}${patient}`;
    case 'freeDialogue':
      return `免費對話${patient}`;
    case 'settleNight':
      return '結算今晚';
    case 'advanceDay':
      return '進入下一天';
    case 'beginCrisis':
      return '進入滿月危機';
    case 'rescue':
      return `危機救援（${PATIENT_NAMES[command.patientId] ?? command.patientId}）：${RESCUE_LABELS[command.choice] ?? command.choice}`;
    case 'personalitySkill':
      return command.target ? `發動人格技能${patient}` : '發動全體人格技能';
    case 'finishRescues':
      return '前往母株最終選擇';
    case 'resolveMotherPlant':
      return `母株方案：${MOTHER_PLAN_LABELS[command.plan] ?? command.plan}`;
    case 'submitReport':
      return '提交 21 天最終報告';
    case 'midEvent':
      if (command.id === 'makeupCore') return `補做核心：${CORE_LABELS[command.core] ?? command.core}`;
      if (command.id === 'prepareIsolation') return '準備隔離設備';
      if (command.id === 'bookBackup') return '預約外援';
      if (command.id === 'trustFollowup') return '進行補信任對話';
      return `${command.id}/${command.choice ?? ''}${patient}`;
    case 'postCrisisEvent':
      if (command.id === 'makeupL') return '補取葉眠作證';
      return `${command.id}/${command.choice ?? ''}${patient}`;
    case 'finalDayAction':
      return command.id === 'organizeEvidence' ? '整理證據' : `最終告別${patient}`;
    case 'earlyEvent':
      if (command.id === 'archiveEscort') return '請葉眠陪同進檔案室';
      return `${command.id}/${command.choice ?? ''}`;
    default:
      return Object.values(command).join(' / ');
  }
}

function groupExtraCommands(commands) {
  const groups = [
    { key: 'care', title: '病患互動', items: [] },
    { key: 'dialogue', title: '免費對話', items: [] },
    { key: 'crisis', title: '危機與事件', items: [] },
    { key: 'schedule', title: '日程結算', items: [] },
  ];
  for (const command of commands) {
    if (command.type === 'action') groups[0].items.push(command);
    else if (command.type === 'freeDialogue') groups[1].items.push(command);
    else if (['settleNight', 'advanceDay', 'submitReport'].includes(command.type)) groups[3].items.push(command);
    else groups[2].items.push(command);
  }
  return groups.filter(group => group.items.length > 0);
}

function flattenPresentationSteps(presentation) {
  if (!presentation?.beats?.length) return [];
  const steps = [];
  for (const beat of presentation.beats) {
    for (const scene of beat.scenes ?? []) {
      if (scene.lines?.length) {
        scene.lines.forEach((line, lineIndex) => {
          steps.push({ beat, scene, line, lineIndex, lineTotal: scene.lines.length });
        });
      } else {
        steps.push({ beat, scene, line: null, lineIndex: 0, lineTotal: 0 });
      }
    }
  }
  return steps;
}

// Render optional story assets. A missing/failed image falls back to the existing UI.
function StoryAssetImage({ asset, className, characterId, alt = '', fallback = null }) {
  const [failed, setFailed] = useState(false);
  if (!asset?.path || failed) return fallback;
  return (
    <img
      className={className}
      data-character={characterId}
      src={asset.path}
      alt={alt}
      onError={() => setFailed(true)}
    />
  );
}

function portraitCharacterId(asset) {
  return asset?.id?.match(/^([ABC])(?:-|$)/)?.[1];
}

function ModalDialog({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const panel = ref.current;
    panel?.focus();
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    panel?.addEventListener('keydown', onKeyDown);
    return () => {
      panel?.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="vn-overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="vn-modal" ref={ref} role="dialog" aria-modal="true" aria-labelledby="v2-modal-title" tabIndex={-1}>
        <header>
          <h2 id="v2-modal-title">{title}</h2>
          <button type="button" onClick={onClose} aria-label="關閉視窗"><X size={21} /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

/**
 * 正式版溫室 V2 畫面：
 * - 零規則判斷：所有狀態、合法指令與故事節點皆以後端 `/api/v2/games` 回應為準。
 * - 單一演出播放源：統一透過 `createV2PresentationTracker` 依序消費 `presentations` 並同步跨分頁進度。
 * - 唯讀查閱：`story.crisis` 與 `story.ending`／`state.finalReport` 僅作狀態與結果查閱，不作為自動播放來源。
 */
export default function V2StoryGame({ session: injectedSession, tracker: injectedTracker, settings, onExit, resumeId = '' }) {
  const session = useMemo(() => injectedSession ?? createV2Session(), [injectedSession]);
  const tracker = useMemo(
    () => injectedTracker ?? createV2PresentationTracker({ storage: globalThis.localStorage }),
    [injectedTracker],
  );

  const [snapshot, setSnapshot] = useState(() => ({ game: session.game, busy: session.busy }));
  const [trackerTick, setTrackerTick] = useState(0);
  const [loadId, setLoadId] = useState(() => readLastGameId());
  const attemptedResume = useRef(null);
  const [errorInfo, setErrorInfo] = useState(null);
  const [notice, setNotice] = useState('');
  const [panel, setPanel] = useState(null);
  const [hiddenUI, setHiddenUI] = useState(false);
  const [activeEventIndex, setActiveEventIndex] = useState(0);
  const [stepCursor, setStepCursor] = useState({ id: null, index: 0 });
  const [showActions, setShowActions] = useState(false);

  useEffect(() => session.subscribe(setSnapshot), [session]);
  useEffect(() => tracker.subscribe(() => setTrackerTick(tick => tick + 1)), [tracker]);

  useEffect(() => {
    if (!hiddenUI) return;
    function onKeyDown(event) {
      if (event.key === 'Escape') setHiddenUI(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [hiddenUI]);

  const { game, busy } = snapshot;
  const commandsLocked = busy || session.syncRequired;
  const state = game?.state;
  const story = game?.story;
  const pendingPresentations = tracker.getPendingPresentations(game);
  const currentPresentation = pendingPresentations[0] ?? null;
  const currentSteps = useMemo(() => flattenPresentationSteps(currentPresentation), [currentPresentation]);

  const activeStepIndex = currentPresentation && stepCursor.id === currentPresentation.id
    ? Math.min(stepCursor.index, Math.max(0, currentSteps.length - 1))
    : 0;
  const currentStep = currentSteps[activeStepIndex] ?? null;

  const events = story?.events ?? [];
  const safeEventIndex = Math.min(activeEventIndex, Math.max(0, events.length - 1));
  const activeEvent = events[safeEventIndex] ?? null;

  // 已出現在 story.events 選項內的指令不再於自由行動抽屜重複顯示
  const boundCommandKeys = useMemo(() => {
    const keys = new Set();
    for (const event of events) {
      for (const option of event.options ?? []) {
        keys.add(commandKey(option.command));
      }
    }
    return keys;
  }, [events]);

  const extraCommands = useMemo(
    () => (game?.availableCommands ?? []).filter(command => !boundCommandKeys.has(commandKey(command))),
    [game?.availableCommands, boundCommandKeys],
  );
  const extraGroups = useMemo(() => groupExtraCommands(extraCommands), [extraCommands]);

  const playedPresentations = useMemo(() => {
    if (!game?.id || !Array.isArray(story?.presentations)) return [];
    const { lastRevision } = tracker.getProgress(game.id);
    return story.presentations.filter(item => item.revision <= lastRevision);
  }, [game?.id, story?.presentations, tracker, trackerTick]);

  async function runTask(task, onSuccessNotice = '', requestedId = '') {
    setErrorInfo(null);
    setNotice('');
    try {
      const view = await task();
      if (view?.id) {
        writeLastGameId(view.id);
        setLoadId(view.id);
      }
      if (onSuccessNotice) setNotice(onSuccessNotice);
      return view;
    } catch (error) {
      const code = error instanceof V2ApiError ? error.code : 'unknown';
      if (code === 'game_not_found' && error.status === 404 && requestedId) {
        clearLastGameId(requestedId);
        setLoadId(current => current === requestedId ? '' : current);
      }
      setErrorInfo({ code, message: describeV2ApiError(error) });
      return null;
    }
  }

  const handleStart = () => runTask(() => session.start(), '已建立新的 21 天療養院考核');
  const handleLoad = id => runTask(() => session.load(id.trim()), '已重新載入後端進度', id.trim());
  const handleRefresh = () => runTask(() => session.refresh(), '已同步後端最新狀態');
  const handleSend = command => runTask(() => session.send(command));

  useEffect(() => {
    if (!resumeId || attemptedResume.current === resumeId) return;
    attemptedResume.current = resumeId;
    void handleLoad(resumeId);
  }, [resumeId]);

  function advancePresentation() {
    if (!game || !currentPresentation) return;
    if (activeStepIndex + 1 < currentSteps.length) {
      setStepCursor({ id: currentPresentation.id, index: activeStepIndex + 1 });
    } else {
      tracker.markPlayed(game, currentPresentation);
      setStepCursor({ id: null, index: 0 });
    }
  }

  function finishPresentation() {
    if (!game || !currentPresentation) return;
    tracker.markPlayed(game, currentPresentation);
    setStepCursor({ id: null, index: 0 });
  }

  const rootClass = `vn-game v2-game${state?.day === 15 ? ' is-crisis' : ''}${settings?.textSize === 'large' ? ' text-large' : ''}${settings?.reducedMotion ? ' reduce-motion' : ''}`;

  // 尚未載入局次時顯示大廳入口（支援建立新局與以 ID 接續）
  if (!state) {
    return (
      <main className={rootClass}>
        <div className="vn-stage" aria-hidden="true">
          <GreenhouseScene />
          <div className="vn-scene-light" />
          <div className="vn-vignette" />
        </div>
        <header className="vn-topbar">
          <div className="vn-toolbar">
            <button type="button" onClick={onExit}><ArrowLeft size={15} /> 返回主選單</button>
          </div>
        </header>
        <section className="v2-lobby">
          <div className="v2-card">
            <h1>《植心溫室》2.0</h1>
            <p className="v2-muted">
              連線至後端 V2 引擎進行 21 天考核。進度保存於伺服器記憶體（重新啟動後清空），單次演出會自動同步於此瀏覽器。
            </p>
            {errorInfo && (
              <p className="vn-toast" role="alert">
                <X size={13} /> {errorInfo.message}
              </p>
            )}
            <div className="v2-lobby-actions">
              <button type="button" className="v2-btn-primary" disabled={busy} onClick={handleStart}>
                <Play size={16} /> {busy ? '連線中…' : '開始新的 21 天考核'}
              </button>
              <div className="v2-load-row">
                <input
                  aria-label="遊戲 ID"
                  placeholder="貼上進行中的遊戲 ID 以續玩"
                  value={loadId}
                  onChange={event => setLoadId(event.target.value)}
                />
                <button
                  type="button"
                  className="v2-btn-secondary"
                  disabled={busy || !loadId.trim()}
                  onClick={() => handleLoad(loadId)}
                >
                  讀取進度
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  const alarmPatients = PATIENTS.filter(pid => state.patients[pid].R >= 80);
  const canShowReport = Boolean(state.finalReport) && !currentPresentation;
  const activeScene = activeEvent?.scenes?.[0] ?? null;
  const activeSpeakerName = activeScene?.lines?.[0]?.speaker?.name ?? null;
  // Keep the queued presentation as the visual source while it is playing.
  // Ordinary event dialogue still renders all lines; use the first line's portrait.
  const visibleScene = currentStep ? currentStep.scene : activeScene;
  const visibleLine = currentStep ? currentStep.line : activeScene?.lines?.[0];
  const backgroundAsset = canShowReport ? null : visibleScene?.background;
  const portraitAsset = canShowReport ? null : visibleLine?.portrait;
  const characterId = portraitCharacterId(portraitAsset);

  return (
    <main className={rootClass + (hiddenUI ? ' ui-hidden' : '')}>
      <div className="vn-stage" aria-hidden="true">
        <StoryAssetImage
          key={backgroundAsset?.path ?? 'default-background'}
          asset={backgroundAsset}
          className="vn-background"
          fallback={<GreenhouseScene />}
        />
        <div className="vn-scene-light" />
        <StoryAssetImage
          key={portraitAsset?.path ?? 'no-portrait'}
          asset={portraitAsset}
          className="vn-portrait"
          characterId={characterId}
        />
        <div className="vn-vignette" />
      </div>

      <div className="vn-interface" inert={hiddenUI || panel !== null}>
        <header className="vn-topbar">
          <div className="v2-hud" aria-label="遊戲進度">
            <span data-testid="v2-day">第 <strong>{state.day}</strong> 天</span>
            <span data-testid="v2-ap">AP <strong>{state.ap}</strong></span>
            <span className="v2-hud-pill">{game.careMode === 'nurseProxy' ? '葉眠代理照護' : '林序親訪'}</span>
            {state.day === 15 && (
              <span className="v2-hud-pill is-alert">
                {CRISIS_STAGE_LABELS[state.crisisStage] ?? state.crisisStage}
              </span>
            )}
            {alarmPatients.length > 0 && (
              <span className="v2-hud-pill is-alert">
                警報：{alarmPatients.map(pid => PATIENT_NAMES[pid]).join('、')}
              </span>
            )}
          </div>
          <div className="vn-toolbar">
            <button type="button" onClick={() => setPanel('status')}><Activity size={15} /> 狀態</button>
            <button type="button" onClick={() => setPanel('history')}><History size={15} /> 紀錄</button>
            <button type="button" disabled={busy} onClick={handleRefresh}><RefreshCw size={15} /> 同步</button>
            <button type="button" onClick={() => setHiddenUI(true)} aria-label="隱藏介面"><EyeOff size={16} /></button>
            <button type="button" onClick={() => setPanel('menu')}><Menu size={17} /> 選單</button>
          </div>
        </header>

        {errorInfo && (
          <div className="vn-toast v2-toast-bar" role="alert">
            <span><X size={13} /> {errorInfo.message}</span>
            {(session.syncRequired || errorInfo.code === 'stale_revision' || errorInfo.code === 'command_sync_required') && (
              <button type="button" className="v2-toast-refresh" disabled={busy} onClick={handleRefresh}>
                重新讀取最新狀態
              </button>
            )}
          </div>
        )}
        {!errorInfo && notice && (
          <p className="vn-toast" role="status">{notice}</p>
        )}

        {/* 模式一：最終報告唯讀檢視（已播畢所有待機演出後顯示） */}
        {canShowReport ? (
          <section className="v2-report-wrap" data-testid="v2-final-report" aria-label="最終考核報告">
            <h1>
              最終結局：{story?.ending?.presentation?.title ?? state.finalReport.ending}
            </h1>
            {story?.ending?.presentation?.scenes?.[0]?.lines?.map((line, idx) => (
              <p key={idx}><strong>{line.speaker.name}：</strong>{line.text}</p>
            ))}

            <dl className="v2-kv" style={{ marginTop: 16 }}>
              <div>
                <dt>達成成就</dt>
                <dd>{state.finalReport.achievementId
                  ? story?.ending?.presentation?.title ?? '已解鎖本結局成就'
                  : '無正式成就（普通後備）'}</dd>
              </div>
              <div>
                <dt>鎖定人格／危機技能</dt>
                <dd>
                  {state.finalReport.personality?.type ?? '未完整判定'}
                  {state.finalReport.skill ? `（${state.finalReport.skill.name}${state.finalReport.skill.used ? '・已使用' : '・未使用'}）` : ''}
                </dd>
              </div>
              <div>
                <dt>母株處置方案</dt>
                <dd>{MOTHER_PLAN_LABELS[state.finalReport.decisions.motherPlan]}{state.finalReport.confinedToGreenhouse ? '（主角留守溫室）' : ''}</dd>
              </div>
            </dl>

            <h2 style={{ marginTop: 22 }}>病患個人後日談</h2>
            <table className="v2-status-table">
              <thead>
                <tr><th>病患</th><th>後日談</th><th>H / T / R / D</th><th>不可逆</th></tr>
              </thead>
              <tbody>
                {PATIENTS.map(pid => {
                  const stat = state.finalReport.finalStats.patients[pid];
                  const eps = story?.ending?.epilogues?.[pid]?.map(entry => entry.presentation?.title ?? (EPILOGUE_LABELS[entry.id] ?? entry.id))
                    ?? state.finalReport.epilogues[pid].map(id => EPILOGUE_LABELS[id] ?? id);
                  return (
                    <tr key={pid}>
                      <td>{PATIENT_NAMES[pid]}</td>
                      <td>{eps.join('、')}</td>
                      <td>{`${stat.H} / ${stat.T} / ${stat.R} / ${stat.D}`}</td>
                      <td>{state.finalReport.finalStats.irreversibleInjuries[pid] ? '是' : '否'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="v2-dialogue-actions" style={{ marginTop: 24 }}>
              <button type="button" className="v2-btn-primary" disabled={busy} onClick={handleStart}>開始新局</button>
              <button type="button" className="v2-btn-secondary" onClick={onExit}>返回主選單</button>
            </div>
          </section>
        ) : (
          <>
            <div className="v2-stage-meta">
              {!currentPresentation && events.length > 1 && (
                <div className="v2-event-tabs" role="tablist" aria-label="當日事件切換">
                  {events.map((event, index) => (
                    <button
                      key={event.id}
                      type="button"
                      role="tab"
                      aria-selected={index === safeEventIndex}
                      className={index === safeEventIndex ? 'is-active' : ''}
                      onClick={() => setActiveEventIndex(index)}
                    >
                      {event.title}
                    </button>
                  ))}
                </div>
              )}

              {/* 第 15 天唯讀危機進度檢視（不作為第二個自動播放來源） */}
              {story?.crisis && (
                <div className="v2-crisis-banner" data-testid="v2-crisis-readonly">
                  危機進度：{story.crisis.stagePresentation?.title ?? CRISIS_STAGE_LABELS[story.crisis.stage]} ·{' '}
                  {PATIENTS.map(pid => `${PATIENT_NAMES[pid]}(${story.crisis.patients[pid].rescued ? '已救' : '待救'})`).join(' / ')}
                  {story.crisis.motherPlant ? ` · 母株：${story.crisis.motherPlant.presentation?.title ?? story.crisis.motherPlant.plan}` : ''}
                </div>
              )}
            </div>

            {/* 模式二：待播演出佇列（唯一自動播放來源） */}
            {currentPresentation && currentStep ? (
              <>
                <section className="vn-choices is-ready" aria-label="演出控制">
                  <button
                    type="button"
                    data-testid="v2-presentation-next"
                    onClick={advancePresentation}
                  >
                    <span className="vn-choice-mark" aria-hidden="true" />
                    <span>
                      {activeStepIndex + 1 < currentSteps.length
                        ? `下一段演出（${activeStepIndex + 1}/${currentSteps.length}）`
                        : '結束本段演出並繼續'}
                    </span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                  {activeStepIndex + 1 < currentSteps.length && (
                    <button
                      type="button"
                      data-testid="v2-presentation-finish"
                      onClick={finishPresentation}
                    >
                      <span className="vn-choice-mark" aria-hidden="true" />
                      <span>標記本段演出已播放</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  )}
                </section>

                <section className="vn-dialogue" data-testid="v2-presentation-stage" aria-label="劇情演出播放">
                  <div className="vn-avatar" data-character={characterId} aria-label="角色頭像位置">
                    <div className="vn-avatar-image">
                      <StoryAssetImage
                        key={portraitAsset?.path ?? 'no-avatar'}
                        asset={portraitAsset}
                        alt={visibleLine?.speaker?.name ? `${visibleLine.speaker.name}的頭像` : ''}
                        fallback={(
                          <svg className="vn-avatar-placeholder" viewBox="0 0 120 150" fill="none" aria-hidden="true">
                            <path d="M60 24C43 24 36 39 39 55C40 64 45 70 49 73V83C35 88 25 99 22 121M60 24C77 24 84 39 81 55C80 64 75 70 71 73V83C85 88 95 99 98 121" />
                            <path d="M49 83Q60 92 71 83M45 37Q55 41 62 33Q68 45 81 45" />
                          </svg>
                        )}
                      />
                    </div>
                  </div>
                  <div className="vn-dialogue-content">
                    <div className="vn-speaker">
                      <span aria-hidden="true" />
                      {currentStep.line?.speaker?.name ?? currentStep.scene.name}
                      <small className="v2-beat-tag">
                        {currentStep.beat.title}
                        {pendingPresentations.length > 1 ? ` · 待播 ${pendingPresentations.length} 段` : ''}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="vn-dialogue-text"
                      onClick={advancePresentation}
                    >
                      <span>{currentStep.line ? currentStep.line.text : PENDING_DIALOGUE_TEXT}</span>
                    </button>
                    <div className="vn-dialogue-foot">
                      <span>{currentStep.scene.name} · 點擊文字繼續</span>
                      <span className="vn-dialogue-diamond" aria-hidden="true" />
                    </div>
                  </div>
                </section>
              </>
            ) : (
              /* 模式三：無待機演出時呈現當日事件與行動操作 */
              <>
                <section className="vn-choices is-ready" aria-label="劇情選項">
                  {activeEvent?.options?.map(option => (
                    <button
                      key={option.id}
                      type="button"
                      disabled={commandsLocked}
                      onClick={() => handleSend(option.command)}
                    >
                      <span className="vn-choice-mark" aria-hidden="true" />
                      <span>{option.label}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                  {extraGroups.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowActions(open => !open)}
                    >
                      <span className="vn-choice-mark" aria-hidden="true" />
                      <span>{showActions ? '收合日常行動與換日指令' : `展開日常行動與換日指令（${extraCommands.length} 項可用）`}</span>
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  )}
                </section>

                {(showActions || !activeEvent) && extraGroups.length > 0 && (
                  <section className="v2-action-drawer" data-testid="v2-extra-actions" aria-label="可用行動與日程">
                    <div className="v2-action-groups">
                      {extraGroups.map(group => (
                        <div className="v2-action-group" key={group.key}>
                          <span className="v2-action-group-title">{group.title}</span>
                          {group.items.map(command => (
                            <button
                              key={commandKey(command)}
                              type="button"
                              className="v2-action-chip"
                              disabled={commandsLocked}
                              onClick={() => handleSend(command)}
                            >
                              {formatCommandLabel(command)}
                            </button>
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="vn-dialogue" data-testid="v2-event-dialogue" aria-label="當日劇情">
                  <div className="vn-avatar" data-character={characterId} aria-label="角色頭像位置">
                    <div className="vn-avatar-image">
                      <StoryAssetImage
                        key={portraitAsset?.path ?? 'no-avatar'}
                        asset={portraitAsset}
                        alt={visibleLine?.speaker?.name ? `${visibleLine.speaker.name}的頭像` : ''}
                        fallback={(
                          <svg className="vn-avatar-placeholder" viewBox="0 0 120 150" fill="none" aria-hidden="true">
                            <path d="M60 24C43 24 36 39 39 55C40 64 45 70 49 73V83C35 88 25 99 22 121M60 24C77 24 84 39 81 55C80 64 75 70 71 73V83C85 88 95 99 98 121" />
                            <path d="M49 83Q60 92 71 83M45 37Q55 41 62 33Q68 45 81 45" />
                          </svg>
                        )}
                      />
                    </div>
                  </div>
                  <div className="vn-dialogue-content">
                    <div className="vn-speaker">
                      <span aria-hidden="true" />
                      {activeSpeakerName ?? (activeEvent ? activeEvent.title : `第 ${state.day} 天自由時段`)}
                      {/* 講者欄已退回顯示事件標題時不再重複顯示標籤 */}
                      {activeEvent && activeSpeakerName && <small className="v2-beat-tag">{activeEvent.title}</small>}
                    </div>
                    <div className="vn-dialogue-text">
                      {activeEvent ? (
                        activeScene?.lines?.length ? (
                          activeScene.lines.map((line, index) => (
                            <p key={index} style={{ margin: index === 0 ? 0 : '8px 0 0' }}>
                              {activeScene.lines.length > 1 ? `${line.speaker.name}：` : ''}{line.text}
                            </p>
                          ))
                        ) : (
                          <span>{PENDING_DIALOGUE_TEXT}</span>
                        )
                      ) : (
                        <span>
                          今日主事件已完成或目前無待解鎖劇情事件，請從上方「可用行動與日程」選擇病患照護、免費對話或結算換日。
                        </span>
                      )}
                    </div>
                    <div className="vn-dialogue-foot">
                      <span>
                        {activeEvent
                          ? `${activeScene?.name ?? activeEvent.title}${activeEvent.dialogueStatus === 'pending' ? '（部分台詞待交付）' : ''}`
                          : `目前剩餘 AP：${state.ap}`}
                      </span>
                      <span className="vn-dialogue-diamond" aria-hidden="true" />
                    </div>
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </div>

      {hiddenUI && (
        <button type="button" className="vn-show-ui" onClick={() => setHiddenUI(false)}>
          <Eye size={16} /> 顯示介面 <small>Esc</small>
        </button>
      )}

      {panel === 'status' && (
        <ModalDialog title="考核狀態與檔案" onClose={() => setPanel(null)}>
          {/* 企劃 p.7：第 15 天前只顯示病患反應及設備警報；p.10：母株代價暫不直接顯示。
              正式畫面不列 H／T／R／D／M／W 數值與 K／E 代號，完整數值請用開發主控台。 */}
          <div className="v2-status-grid" data-testid="v2-status-panel">
            <dl className="v2-kv">
              <div><dt>遊戲 ID</dt><dd>{game.id}</dd></div>
              <div><dt>日期 / AP</dt><dd>{`第 ${state.day} 天 / ${state.ap} AP`}</dd></div>
              <div><dt>已取得證據</dt><dd>{Object.entries(state.evidence).filter(([, has]) => has).map(([id]) => EVIDENCE_LABELS[id] ?? id).join('、') || '尚無'}</dd></div>
              {state.earlyEvents?.westWingInquiry && <div><dt>調查入口</dt><dd>西翼檔案室</dd></div>}
              <div><dt>已完成核心</dt><dd>{Object.entries(state.cores).filter(([, has]) => has).map(([id]) => CORE_LABELS[id] ?? id).join('、') || '尚無'}</dd></div>
              <div><dt>人格</dt><dd>{state.personality?.locked?.type ?? (state.day < 15 ? '第 15 天鎖定' : '未完整判定')}</dd></div>
            </dl>
            <table className="v2-status-table">
              <thead>
                <tr><th>病患</th><th>設備警報</th><th>不可逆傷害</th></tr>
              </thead>
              <tbody>
                {PATIENTS.map(pid => (
                  <tr key={pid}>
                    <td>{PATIENT_NAMES[pid]}</td>
                    <td>{state.patients[pid].R >= 80 ? '⚠ 警報中' : '無'}</td>
                    <td>{state.irreversibleInjuries?.[pid] ? '有' : '無'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ModalDialog>
      )}

      {panel === 'history' && (
        <ModalDialog title="已播放演出紀錄" onClose={() => setPanel(null)}>
          <div className="vn-history">
            {playedPresentations.length === 0 ? (
              <p className="v2-muted">目前尚無已標記播放的演出段落。</p>
            ) : (
              playedPresentations.map(item => (
                <article key={item.id}>
                  {/* 演出 ID（如 outcome:day5_needsTrustFollowup）與 revision 屬開發資訊，正式紀錄不顯示 */}
                  {item.beats.map(beat => (
                    <div key={beat.id}>
                      <p><strong>{beat.title}</strong></p>
                      {beat.scenes.flatMap(scene => scene.lines).map((line, i) => (
                        <small key={i}>{line.speaker.name}：{line.text}</small>
                      ))}
                    </div>
                  ))}
                </article>
              ))
            )}
          </div>
        </ModalDialog>
      )}

      {panel === 'menu' && (
        <ModalDialog title="暫停選單" onClose={() => setPanel(null)}>
          <div className="vn-pause-menu">
            <button type="button" onClick={() => setPanel(null)}>繼續遊玩</button>
            <button type="button" disabled={busy} onClick={() => { handleRefresh(); setPanel(null); }}>重新同步後端狀態</button>
            <button type="button" disabled={busy} onClick={() => { handleStart(); setPanel(null); }}>開始新的 V2 局次</button>
            <button type="button" onClick={onExit}>返回主選單</button>
          </div>
        </ModalDialog>
      )}
    </main>
  );
}

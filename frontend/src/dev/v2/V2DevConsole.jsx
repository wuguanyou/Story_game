// V2 開發測試台：直接送出 V2 指令並檢視後端狀態，供開發與驗收使用，不是正式遊戲畫面。
// 不包含美術、正式劇情或規則判斷；可用的事件與選項由後端決定，送錯時會顯示後端的拒絕原因。
import { useEffect, useMemo, useRef, useState } from 'react';
import { createV2PresentationTracker, createV2Session, describeV2ApiError } from '../../api/v2GameApi.js';

const PATIENTS = ['A', 'B', 'C'];
const PATIENT_NAMES = { A: '沈霧', B: '夏藤', C: '赤野' };
export default function V2DevConsole({ session: injected, tracker: injectedTracker }) {
  const session = useMemo(() => injected ?? createV2Session(), [injected]);
  const tracker = useMemo(
    () => injectedTracker ?? createV2PresentationTracker({ storage: globalThis.localStorage }),
    [injectedTracker],
  );
  const [snapshot, setSnapshot] = useState({ game: session.game, busy: session.busy });
  const [log, setLog] = useState([]);
  const [loadId, setLoadId] = useState('');
  const [selectedCommand, setSelectedCommand] = useState('');
  const [raw, setRaw] = useState('{ "type": "freeDialogue", "patientId": "A" }');
  const [, setTrackerTick] = useState(0);

  useEffect(() => session.subscribe(setSnapshot), [session]);
  useEffect(() => tracker.subscribe(() => setTrackerTick(tick => tick + 1)), [tracker]);

  const { game, busy } = snapshot;
  const state = game?.state;
  const story = game?.story;
  const disabled = busy || !game;
  const commands = game?.availableCommands ?? [];
  const selected = commands.find(command => JSON.stringify(command) === selectedCommand) ?? commands[0];
  const pendingPresentations = tracker.getPendingPresentations(game);
  const nextPending = pendingPresentations[0] ?? null;
  const shouldPlayPresentation = pendingPresentations.length > 0;
  const displayPresentation = nextPending;
  const progress = game ? tracker.getProgress(game.id) : null;

  const nextLogId = useRef(0);
  function addLog(ok, label, text) {
    nextLogId.current += 1;
    const entry = { id: nextLogId.current, ok, label, text };
    setLog(entries => [entry, ...entries].slice(0, 50));
  }

  async function run(label, task) {
    try {
      const view = await task();
      addLog(true, label, `成功：revision ${view.revision}${view.replayed ? '（重送）' : ''}`);
    } catch (error) {
      addLog(false, label, describeV2ApiError(error));
    }
  }
  const send = command => run(JSON.stringify(command), () => session.send(command));

  function sendRaw() {
    let command;
    try {
      command = JSON.parse(raw);
    } catch {
      addLog(false, '原始指令', 'JSON 格式錯誤，未送出。');
      return;
    }
    send(command);
  }

  return (
    <main className="v2dev">
      <header>
        <h1>V2 開發測試台</h1>
        <p>開發與驗收用，非正式遊戲畫面。指令直接送往 <code>/api/v2/games</code>，規則由後端判斷。</p>
      </header>

      <section aria-label="遊戲">
        <button type="button" disabled={busy} onClick={() => run('建立遊戲', () => session.start())}>建立遊戲</button>
        <input aria-label="遊戲 ID" placeholder="遊戲 ID" value={loadId} onChange={e => setLoadId(e.target.value)} />
        <button type="button" disabled={busy || !loadId.trim()} onClick={() => run('讀取遊戲', () => session.load(loadId.trim()))}>讀取遊戲</button>
        <button type="button" disabled={disabled} onClick={() => run('重新讀取', () => session.refresh())}>重新讀取</button>
        {busy && <span role="status">處理中…</span>}
      </section>

      {state && (
        <section aria-label="狀態" className="v2dev-status">
          <dl>
            <dt>遊戲 ID</dt><dd>{game.id}</dd>
            <dt>候選設定檔</dt><dd>{game.profile}</dd>
            <dt>revision</dt><dd data-testid="revision">{game.revision}</dd>
            <dt>照護</dt><dd>{game.careMode === 'nurseProxy' ? '葉眠代理' : '主角'}</dd>
            <dt>日期</dt><dd data-testid="day">第 {state.day} 天</dd>
            <dt>AP</dt><dd data-testid="ap">{state.ap}</dd>
            <dt>M／W</dt><dd>{state.M}／{state.W}</dd>
            <dt>危機階段</dt><dd>{state.crisisStage}</dd>
            <dt>夜間已結算</dt><dd>{state.nightSettled ? '是' : '否'}</dd>
            <dt>今日探訪</dt><dd>{state.visitedToday.join('、') || '無'}</dd>
            <dt>證據</dt><dd>{Object.entries(state.evidence).filter(([, has]) => has).map(([id]) => id).join(' ') || '無'}</dd>
            <dt>核心</dt><dd>{Object.entries(state.cores).filter(([, has]) => has).map(([id]) => id).join(' ') || '無'}</dd>
          </dl>
          <table>
            <caption>病患</caption>
            <thead><tr><th>病患</th><th>H</th><th>T</th><th>R</th><th>D</th></tr></thead>
            <tbody>
              {PATIENTS.map(id => (
                <tr key={id} data-testid={`patient-${id}`}>
                  <th>{id} {PATIENT_NAMES[id]}</th>
                  {['H', 'T', 'R', 'D'].map(field => <td key={field}>{state.patients[id][field]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {story && (
        <section aria-label="劇情演出">
          <h2>劇情演出</h2>
          <p data-testid="presentation-id">
            演出識別：<code>{nextPending?.id ?? story.presentation.id}</code>（{shouldPlayPresentation ? `待播放（共 ${pendingPresentations.length} 段）` : '無新段落或已播放'}，已播版本：{progress?.lastRevision ?? -1}）
          </p>
          {pendingPresentations.length > 0 && (
            <ol data-testid="presentation-queue">
              {pendingPresentations.map(item => (
                <li key={item.id}>
                  <code>{item.id}</code>：{item.beats.map(beat => beat.scenes.map(scene => scene.name).join(' → ')).join(' / ')}
                </li>
              ))}
            </ol>
          )}
          {story.presentation.outcomeEventIds.length > 0 && (
            <p data-testid="outcome-events">引擎結果事件：{story.presentation.outcomeEventIds.join('、')}</p>
          )}
          {displayPresentation && (
            <div data-testid="presentation-beats">
              {displayPresentation.beats.map(beat => (
                <article key={beat.id}>
                  <h3>[{beat.kind}] {beat.title}（{beat.dialogueStatus}）</h3>
                  <p>{beat.summary}</p>
                  {beat.scenes.map(scene => (
                    <div key={scene.id}>
                      <strong>{scene.name}</strong>（素材：{scene.assetStatus}）
                      {scene.lines.map((line, index) => (
                        <p key={index}>{line.speaker.name}：{line.text}</p>
                      ))}
                    </div>
                  ))}
                </article>
              ))}
              {shouldPlayPresentation && (
                <button type="button" onClick={() => tracker.markPlayed(game, nextPending)}>
                  標記本次演出已播放
                </button>
              )}
            </div>
          )}
          {story.events.length > 0 && (
            <div data-testid="story-events">
              {story.events.map(event => (
                <article key={event.id} data-testid={`story-event-${event.id}`}>
                  <h3>{event.title}（第 {event.day} 天，{event.dialogueStatus}）</h3>
                  <p>{event.summary}</p>
                  {event.scenes.map(scene => (
                    <div key={scene.id}>
                      <strong>{scene.name}</strong>
                      {scene.lines.map((line, index) => (
                        <p key={index}>{line.speaker.name}：{line.text}</p>
                      ))}
                    </div>
                  ))}
                  <div>
                    {event.options.map(option => (
                      <button key={option.id} type="button" disabled={disabled} onClick={() => send(option.command)}>
                        {option.label}
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}
          {story.crisis && (
            <div data-testid="story-crisis">
              <h3>危機狀態查閱（非自動播放）：{story.crisis.stagePresentation?.title ?? story.crisis.stage}</h3>
              <p>
                階段：{story.crisis.stage}
                {story.crisis.motherPlant ? `｜母株方案：${story.crisis.motherPlant.presentation?.title ?? story.crisis.motherPlant.plan}` : ''}
              </p>
              <ul>
                {PATIENTS.map(pid => (
                  <li key={pid}>
                    {pid} {PATIENT_NAMES[pid]}：{story.crisis.patients[pid].choice ?? '未救援'}
                    {story.crisis.patients[pid].irreversibleInjury ? '（不可逆傷害）' : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {story.ending && (
            <div data-testid="story-ending">
              <h3>結局結果查閱（非自動播放）：{story.ending.presentation?.title ?? story.ending.id}</h3>
              {story.ending.presentation && <p>{story.ending.presentation.summary}</p>}
              <ul>
                {PATIENTS.map(pid => (
                  <li key={pid}>
                    {pid} {PATIENT_NAMES[pid]}：{story.ending.epilogues[pid].map(entry => entry.presentation?.title ?? entry.id).join('、')}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <section aria-label="目前可用指令">
        <h2>目前可用指令</h2>
        {selected ? (
          <select aria-label="可用指令" disabled={busy} value={JSON.stringify(selected)}
            onChange={event => setSelectedCommand(event.target.value)}>
            {commands.map(command => {
              const key = JSON.stringify(command);
              return <option key={key} value={key}>{Object.values(command).join(' / ')}</option>;
            })}
          </select>
        ) : (
          <p>{!game ? '請先建立或讀取遊戲。' : game.availableCommands ? '目前沒有可用指令。' : '後端未提供可用指令清單。'}</p>
        )}
        <button type="button" disabled={disabled || !selected} onClick={() => send(selected)}>執行可用指令</button>
      </section>

      <section aria-label="原始指令">
        <h2>原始指令（JSON）</h2>
        <textarea aria-label="原始指令 JSON" rows={3} value={raw} onChange={e => setRaw(e.target.value)} />
        <button type="button" disabled={disabled} onClick={sendRaw}>送出原始指令</button>
      </section>

      {state?.finalReport && (
        <section aria-label="最終報告">
          <h2>最終報告：<span data-testid="ending">{state.finalReport.ending}</span></h2>
          <pre>{JSON.stringify(state.finalReport, null, 2)}</pre>
        </section>
      )}

      <section aria-label="紀錄">
        <h2>紀錄</h2>
        <ol className="v2dev-log">
          {log.map(entry => (
            <li key={entry.id} className={entry.ok ? 'ok' : 'error'}><code>{entry.label}</code> {entry.text}</li>
          ))}
        </ol>
      </section>

      {state && (
        <details>
          <summary>完整狀態 JSON</summary>
          <pre>{JSON.stringify(state, null, 2)}</pre>
        </details>
      )}
    </main>
  );
}

// V2 開發測試台：直接送出 V2 指令並檢視後端狀態，供開發與驗收使用，不是正式遊戲畫面。
// 不包含美術、正式劇情或規則判斷；可用的事件與選項由後端決定，送錯時會顯示後端的拒絕原因。
import { useEffect, useMemo, useRef, useState } from 'react';
import { createV2Session, describeV2ApiError } from '../../api/v2GameApi.js';

const PATIENTS = ['A', 'B', 'C'];
const PATIENT_NAMES = { A: '沈霧', B: '夏藤', C: '赤野' };
const ACTIONS = [
  'rationalAnalysis', 'gentleCompanion', 'forcedPruning', 'coPlan', 'listenMemory',
  'professionalTreatment', 'overpromise', 'transferTherapy', 'independentPractice',
];
const EVENT_TYPES = ['earlyEvent', 'midEvent', 'postCrisisEvent', 'finalDayAction'];
// 後端事件 ID 的輸入提示（見 backend/src/v2 的事件定義），實際可用與否由後端判斷。
const EVENT_IDS = [
  'prologue', 'day1', 'day2', 'day3', 'day4', 'day5', 'day6', 'day7', 'backupE1',
  'day8', 'day9', 'day10', 'day11', 'day12', 'day13', 'backupE3', 'makeupCore', 'prepareIsolation', 'bookBackup',
  'day16', 'day17', 'day18', 'day19', 'day20', 'makeupL', 'organizeEvidence', 'farewell',
];
const PLANS = ['support', 'shutdown', 'vessel', 'evacuate'];
const FLOW = [
  ['advanceDay', '換日'], ['settleNight', '夜間結算'], ['beginCrisis', '危機入場'],
  ['finishRescues', '結束救援'], ['submitReport', '提交報告'],
];

function compact(command) {
  return Object.fromEntries(Object.entries(command).filter(([, value]) => value !== '' && value !== undefined));
}

export default function V2DevConsole({ session: injected }) {
  const session = useMemo(() => injected ?? createV2Session(), [injected]);
  const [snapshot, setSnapshot] = useState({ game: session.game, busy: session.busy });
  const [log, setLog] = useState([]);
  const [loadId, setLoadId] = useState('');
  const [action, setAction] = useState({ id: 'coPlan', patientId: 'A' });
  const [event, setEvent] = useState({ type: 'earlyEvent', id: 'day1', choice: '', patientId: '', core: '' });
  const [rescue, setRescue] = useState({ patientId: 'A', choice: '' });
  const [skillTarget, setSkillTarget] = useState('');
  const [plan, setPlan] = useState('shutdown');
  const [raw, setRaw] = useState('{ "type": "freeDialogue", "patientId": "A" }');

  useEffect(() => session.subscribe(setSnapshot), [session]);

  const { game, busy } = snapshot;
  const state = game?.state;
  const disabled = busy || !game;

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

      <section aria-label="通用行動">
        <h2>通用行動與免費對話</h2>
        <select aria-label="行動" value={action.id} onChange={e => setAction({ ...action, id: e.target.value })}>
          {ACTIONS.map(id => <option key={id}>{id}</option>)}
        </select>
        <select aria-label="行動病患" value={action.patientId} onChange={e => setAction({ ...action, patientId: e.target.value })}>
          {PATIENTS.map(id => <option key={id}>{id}</option>)}
        </select>
        <button type="button" disabled={disabled} onClick={() => send({ type: 'action', ...action })}>執行行動</button>
        <button type="button" disabled={disabled} onClick={() => send({ type: 'freeDialogue', patientId: action.patientId })}>免費對話</button>
      </section>

      <section aria-label="事件">
        <h2>每日事件</h2>
        <select aria-label="事件類型" value={event.type} onChange={e => setEvent({ ...event, type: e.target.value })}>
          {EVENT_TYPES.map(type => <option key={type}>{type}</option>)}
        </select>
        <input aria-label="事件 ID" list="v2dev-event-ids" value={event.id} onChange={e => setEvent({ ...event, id: e.target.value })} />
        <datalist id="v2dev-event-ids">{EVENT_IDS.map(id => <option key={id} value={id} />)}</datalist>
        <input aria-label="選項" placeholder="choice" value={event.choice} onChange={e => setEvent({ ...event, choice: e.target.value })} />
        <select aria-label="事件病患" value={event.patientId} onChange={e => setEvent({ ...event, patientId: e.target.value })}>
          <option value="">（無）</option>
          {PATIENTS.map(id => <option key={id}>{id}</option>)}
        </select>
        <input aria-label="核心" placeholder="core（補做用）" value={event.core} onChange={e => setEvent({ ...event, core: e.target.value })} />
        <button type="button" disabled={disabled} onClick={() => send(compact(event))}>送出事件</button>
      </section>

      <section aria-label="流程">
        <h2>流程</h2>
        {FLOW.map(([type, label]) => (
          <button key={type} type="button" disabled={disabled} onClick={() => send({ type })}>{label}</button>
        ))}
      </section>

      <section aria-label="滿月危機">
        <h2>滿月危機</h2>
        <select aria-label="救援病患" value={rescue.patientId} onChange={e => setRescue({ ...rescue, patientId: e.target.value })}>
          {PATIENTS.map(id => <option key={id}>{id}</option>)}
        </select>
        <input aria-label="救援選項" placeholder="choice" value={rescue.choice} onChange={e => setRescue({ ...rescue, choice: e.target.value })} />
        <button type="button" disabled={disabled} onClick={() => send({ type: 'rescue', ...rescue })}>救援</button>
        <select aria-label="技能目標" value={skillTarget} onChange={e => setSkillTarget(e.target.value)}>
          <option value="">全體／不指定</option>
          {PATIENTS.map(id => <option key={id}>{id}</option>)}
        </select>
        <button type="button" disabled={disabled} onClick={() => send(compact({ type: 'personalitySkill', target: skillTarget }))}>人格技能</button>
        <select aria-label="母株方案" value={plan} onChange={e => setPlan(e.target.value)}>
          {PLANS.map(id => <option key={id}>{id}</option>)}
        </select>
        <button type="button" disabled={disabled} onClick={() => send({ type: 'resolveMotherPlant', plan })}>母株方案</button>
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

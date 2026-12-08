import React, { useEffect, useState } from 'react';
import { createCandidateSession, commandKey } from '../../api/v21GameApi.js';
import { describeV2ApiError } from '../../api/v2GameApi.js';

const SAVE = 'greenhouse-v21-candidate-last-id';
const progressKey = id => 'greenhouse-v21-candidate-played-' + id;
const names = { A:'沈霧', B:'夏藤', C:'赤野' };
const labels = { rationalAnalysis:'理性分析', gentleCompanion:'溫柔陪伴', forcedPruning:'強制修剪', coPlan:'共同制定療程', listenMemory:'聆聽回憶' };
const endingNames = { good:'共生之花', normal:'無菌溫室', bad:'枯萎殆盡' };
function read(key, fallback='') { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem(key, String(value)); } catch {} }
function readPlayed(id) { const n = Number(read(progressKey(id), '0')); return Number.isSafeInteger(n) && n>=0 ? n : 0; }

function SceneList({ scenes }) {
  if (!scenes.length) return <p className="pending">待文本交付（合成試玩）</p>;
  return scenes.map((scene,i) => <section key={scene.id+'-'+i} className="scene">
    <h4>{scene.name}</h4>
    {scene.background && <img className="background" src={scene.background.path} alt={scene.name}/>}
    {scene.lines.map((line,j)=><div className="line" key={j}>
      {line.portrait && <img src={line.portrait.path} alt={line.speaker.name}/>}
      <p><strong>{line.speaker.name}</strong>：{line.text}</p>
    </div>)}
  </section>);
}
function groupLabel(event) {
  const [kind,p,action] = event.id.split('-');
  if (kind==='action') return names[p]+'・'+labels[action];
  return event.title;
}
function fallbackLabel(command) {
  if (command.type==='advance') return '結算並進入下一天';
  if (command.type==='submit') return '提交最終評估';
  return [command.type, command.step, command.patient, command.action, command.core, command.choice, command.plan].filter(Boolean).join(' / ');
}

export default function CandidatePreview({ session: supplied }) {
  const [session] = useState(()=>supplied ?? createCandidateSession());
  const [snap,setSnap] = useState(()=>({game:session.game,busy:session.busy}));
  const [loadId,setLoadId] = useState(()=>read(SAVE));
  const [error,setError] = useState('');
  const [selected,setSelected] = useState(null);
  const [played,setPlayed] = useState(0);
  useEffect(()=>session.subscribe(setSnap),[session]);
  const {game,busy}=snap;
  const state=game?.state;
  useEffect(()=>{
    if(game?.id) { write(SAVE,game.id); setLoadId(game.id); setPlayed(readPlayed(game.id)); }
    setSelected(null);
  },[game?.id]);
  useEffect(()=>{
    const onStorage=e=>{ if(game?.id && e.key===progressKey(game.id)) setPlayed(readPlayed(game.id)); };
    window.addEventListener('storage',onStorage);
    return ()=>window.removeEventListener('storage',onStorage);
  },[game?.id]);

  async function run(fn) {
    setError('');
    try { await fn(); } catch(e) { setError(describeV2ApiError(e)); }
  }
  const pending=game?.story?.presentations.find(p=>p.revision>played);
  const locked=busy || session.syncRequired || !!pending;
  const events=game?.story?.events ?? [];
  const active=events.find(event=>event.id===selected) ?? (events.length===1?events[0]:null);
  const mapped=new Set(events.flatMap(event=>event.options.map(option=>commandKey(option.command))));
  const other=(game?.availableCommands??[]).filter(command=>!mapped.has(commandKey(command)));
  const execute=command=>run(async()=>{await session.send(command);setSelected(null);});
  function acknowledge() {
    if (!pending || !game) return;
    const next=Math.max(pending.revision,readPlayed(game.id));
    write(progressKey(game.id),next);setPlayed(next);
  }
  return <main className="preview">
    <header><h1>植心溫室・2.1 開發試玩</h1><p>獨立候選版｜內容僅供開發驗收，正式規格以團隊核定為準。</p></header>
    <nav>
      <button disabled={busy} onClick={()=>run(()=>session.start())}>建立新局</button>
      <input aria-label="遊戲 ID" value={loadId} onChange={e=>setLoadId(e.target.value)} placeholder="遊戲 ID"/>
      <button disabled={busy||!loadId.trim()} onClick={()=>run(()=>session.load(loadId.trim()))}>讀取進度</button>
      <button disabled={busy||!game} onClick={()=>run(()=>session.refresh())}>同步後端</button>
    </nav>
    {error && <p role="alert">{error}</p>}
    {session.syncRequired && <p role="status">操作結果待確認，請先同步後端。</p>}
    {busy && <p role="status">處理中…</p>}
    {state && <>
      <section className="status"><h2>Day {state.day} / 7　<span data-testid="candidate-ap">AP {state.ap}</span></h2>
        <p>階段：{state.phase}｜Revision：{game.revision}</p>
        <div className="stats">{Object.entries(state.patients).map(([id,stat])=><article key={id}><strong>{names[id]}</strong><p>H {stat.H}　T {stat.T}　R {stat.R}</p></article>)}</div>
        <p>核心：{Object.entries(state.cores).map(([id,done])=>id+(done?' ✓':' —')).join('　')}</p>
      </section>
      {pending ? <section aria-label="待播放演出"><h2>選後演出</h2><SceneList scenes={pending.scenes}/><button disabled={busy} onClick={acknowledge}>確認演出，繼續</button></section> :
        state.phase==='finished' ? <section aria-label="最終報告"><h2>{endingNames[state.ending]}</h2><p>人格：{state.personality.result?.type??'未完整判定'}</p><p>{game.profile==='synthetic-preview'?'合成測試結果，非正式結局門檻。':'匯入資料的候選驗收結果，尚非正式核定版本。'}</p></section> :
        <section aria-label="遊戲操作">
          <h2>可用事件</h2>
          {events.length>1 && <div className="events">{events.map(event=><button key={event.id} disabled={locked} aria-pressed={active?.id===event.id} onClick={()=>setSelected(event.id)}>{groupLabel(event)}</button>)}</div>}
          {active && <article><h3>{groupLabel(active)}</h3><SceneList scenes={active.scenes}/>
            {active.options.map(option=><button key={commandKey(option.command)} disabled={locked} onClick={()=>execute(option.command)}>{option.label}</button>)}</article>}
          <div>{other.map(command=><button key={commandKey(command)} disabled={locked} onClick={()=>execute(command)}>{fallbackLabel(command)}</button>)}</div>
          {!game.availableCommands.length && <p>目前無可用指令；請確認候選規則是否完整。</p>}
        </section>}
    </>}
  </main>;
}

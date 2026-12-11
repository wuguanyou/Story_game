import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, History, Menu, RefreshCw, X } from 'lucide-react';
import { createCandidateSession, commandKey } from '../../api/v21GameApi.js';
import { describeV2ApiError } from '../../api/v2GameApi.js';
import GreenhouseScene from './GreenhouseScene.jsx';
import './styles/v21-story-game.css';

const SAVE = 'greenhouse-v21-last-game-id';
const NAMES = { A:'沈霧', B:'夏藤', C:'赤野' };
const ACTIONS = { rationalAnalysis:'理性分析', gentleCompanion:'溫柔陪伴', forcedPruning:'強制修剪', coPlan:'共同制定療程', listenMemory:'聆聽回憶' };
const CORE_PATIENT = { K1:'A', K2:'B', K3:'C' };
const ENDINGS = { good:'共生之花', normal:'無菌溫室', bad:'枯萎殆盡' };
const PHASES = { main:'今日主線', care:'自由行動', rescue:'滿月救援', mother:'裝置抉擇', crisisComplete:'危機結束', finished:'最終報告' };
const PENDING = '（本段正式台詞待交付）';
function read(key, fallback='') { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } }
function write(key,value) { try { localStorage.setItem(key,String(value)); } catch { /* Memory state still works. */ } }
const playedKey = id => 'greenhouse-v21-played-' + id;
const stepKey = (id,rev) => `greenhouse-v21-step-${id}-${rev}`;
export const readV21GameId = () => read(SAVE);
function steps(scenes=[]) { return scenes.flatMap(scene => scene.lines.length ? scene.lines.map(line=>({scene,line})) : [{scene,line:null}]); }
export function v21CommandLabel(command, label) {
  if (label && !['next','default','success','fail','ordinary','special','support','shutdown'].includes(label)) return label;
  switch(command.type) {
    case 'main': return '繼續今日主線';
    case 'action': return ACTIONS[command.action];
    case 'core': return command.choice==='fail' ? '暫不完成核心' : '完成核心事件';
    case 'rescue': return command.choice==='special' ? '運用核心記憶救援' : '進行一般救援';
    case 'mother': return command.plan==='shutdown' ? '關閉裝置' : '支持實驗';
    case 'advance': return '結束今日，進入下一天';
    case 'submit': return '提交七天最終評估';
    default: return label ?? '繼續';
  }
}
function eventTitle(event) {
  const command=event?.options?.[0]?.command;
  if (!command) return '';
  if (command.type==='action') return ACTIONS[command.action];
  if (command.type==='core') return NAMES[CORE_PATIENT[command.core]]+'・核心事件';
  if (command.type==='rescue') return NAMES[command.patient]+'・救援';
  return event.title.startsWith('main-') ? '今日主線' : event.title;
}
function Asset({asset,className,alt='',fallback=null}) {
  const [failed,setFailed]=useState(false);
  return asset?.path && !failed ? <img className={className} src={asset.path} alt={alt} onError={()=>setFailed(true)}/> : fallback;
}

export default function V21StoryGame({settings={textSize:'standard'},resumeId='',onExit=()=>{},session:supplied}) {
  const [session]=useState(()=>supplied ?? createCandidateSession());
  const [snap,setSnap]=useState(()=>({game:session.game,busy:session.busy}));
  const [error,setError]=useState('');
  const [loadId,setLoadId]=useState(resumeId || readV21GameId);
  const [selected,setSelected]=useState('');
  const [patient,setPatient]=useState('A');
  const [panel,setPanel]=useState(null);
  const [played,setPlayed]=useState(0);
  const [cursor,setCursor]=useState(0);
  const booted=useRef(false);
  const {game,busy}=snap;
  const state=game?.state;
  useEffect(()=>session.subscribe(setSnap),[session]);
  async function run(fn) {
    setError('');
    try { await fn(); }
    catch(e) {
      if (e.code==='game_not_found' && readV21GameId()===loadId) { try {localStorage.removeItem(SAVE);} catch {} }
      setError(e.code==='v21_unconfigured'?'七天版服務尚未設定，請稍後再試。':describeV2ApiError(e));
    }
  }
  useEffect(()=>{
    if (resumeId && !booted.current) { booted.current=true; run(()=>session.load(resumeId)); }
  },[resumeId,session]);
  useEffect(()=>{
    if (game?.id) {write(SAVE,game.id);setLoadId(game.id);setPlayed(Number(read(playedKey(game.id),'0')) || 0);}
    setSelected('');
  },[game?.id]);
  const pending=game?.story?.presentations.find(p=>p.revision>played);
  useEffect(()=>{setCursor(pending ? Number(read(stepKey(game.id,pending.revision),'0')) || 0 : 0);},[game?.id,pending?.revision]);
  useEffect(()=>{
    const sync=e=>{if(game?.id && e.key===playedKey(game.id))setPlayed(Number(e.newValue)||0);};
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[game?.id]);
  useEffect(()=>{const key=e=>{if(e.key==='Escape')setPanel(p=>p?null:'menu');};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const events=game?.story?.events ?? [];
  const visibleEvents=state?.phase==='care' ? events.filter(event=>event.options.some(({command:c})=>c.patient===patient || CORE_PATIENT[c.core]===patient)) : events;
  const active=visibleEvents.find(event=>event.id===selected) ?? visibleEvents[0];
  const mapped=new Set(events.flatMap(event=>event.options.map(option=>commandKey(option.command))));
  const other=(game?.availableCommands??[]).filter(command=>!mapped.has(commandKey(command)));
  const pendingSteps=steps(pending?.scenes);
  const current=pending ? pendingSteps[Math.min(cursor,pendingSteps.length-1)] : steps(active?.scenes)[0];
  const scene=current?.scene;
  const line=current?.line;
  const selectedPatient=active?.options[0]?.command.patient ?? CORE_PATIENT[active?.options[0]?.command.core];
  const portrait=line?.portrait ?? (selectedPatient ? {path:`/assets/characters/${selectedPatient}-i.PNG`} : null);
  const locked=busy || session.syncRequired || !!pending;
  function advancePresentation() {
    if (!pending) return;
    if (cursor+1<pendingSteps.length) {const next=cursor+1;write(stepKey(game.id,pending.revision),next);setCursor(next);}
    else {const next=Math.max(pending.revision,Number(read(playedKey(game.id),'0'))||0);write(playedKey(game.id),next);setPlayed(next);}
  }
  const root=`vn-game v2-game v21-game text-${settings.textSize}${state?.day===6?' is-crisis':''}`;
  const submit=command=>run(()=>session.send(command));
  return <main className={root}>
    <div className="vn-stage" aria-hidden="true"><Asset key={scene?.background?.path??'default'} asset={scene?.background} className="vn-background" fallback={<GreenhouseScene/>}/><div className="vn-scene-light"/><Asset key={portrait?.path??'none'} asset={portrait} className="vn-portrait"/><div className="vn-vignette"/></div>
    {!state ? <section className="v2-lobby"><div className="v2-card">
      <p className="v21-edition">植心溫室 · 2.1</p><h1>七天的療程</h1><p className="v2-muted">每日主線、三位病患的照護、第六天危機與最終評估。</p>
      <p className="v21-build-note">試玩資料：正式台詞與評分仍待交付。</p>
      {error&&<p role="alert">{error}</p>}
      <div className="v2-lobby-actions"><button className="v2-btn-primary" disabled={busy} onClick={()=>run(()=>session.start())}>{busy?'正在連線…':'開始七天療程'}</button>
      {loadId&&<button className="v2-btn-secondary" disabled={busy} onClick={()=>run(()=>session.load(loadId))}>讀取七天進度</button>}
      <button className="v2-btn-secondary" onClick={onExit}><ArrowLeft size={16}/>返回主選單</button></div>
    </div></section> : <div className="vn-interface" inert={panel!==null}>
      <header className="vn-topbar"><div className="v2-hud" aria-label="遊戲進度"><span data-testid="v21-day">第 <strong>{state.day}</strong> 天 / 7</span><span data-testid="v21-ap">AP <strong>{state.ap}</strong></span><span>{PHASES[state.phase]}</span><span className="v21-edition">2.1 試玩版</span></div>
        <nav className="vn-toolbar" aria-label="遊戲工具"><button onClick={()=>setPanel('history')}><History size={15}/>紀錄</button><button disabled={busy} onClick={()=>run(()=>session.refresh())}><RefreshCw size={15}/>同步</button><button onClick={()=>setPanel('menu')}><Menu size={16}/>選單</button></nav></header>
      {error&&<p className="vn-toast" role="alert">{error}</p>}
      {session.syncRequired&&<p className="v21-sync" role="status">操作結果待確認，請先按「同步」。</p>}
      {state.phase==='finished' && !pending ? <section className="v2-report-wrap" aria-label="七天最終報告">
        <p className="v21-edition">七天療程 · 最終評估</p><h1>{game.story?.ending?.title?.startsWith('ending-')?ENDINGS[state.ending]:game.story?.ending?.title??ENDINGS[state.ending]}</h1>
        <p>人格：{state.personality.result?.type ?? '未完整判定'}</p><p className="v21-build-note">目前使用試玩資料，結局條件與人格評分仍待核定。</p>
        <div className="v21-report-stats">{Object.entries(state.patients).map(([id,s])=><div key={id}><h2>{NAMES[id]}</h2><p>治癒 {s.H} · 信任 {s.T} · 風險 {s.R}</p></div>)}</div>
        <button className="v2-btn-secondary" onClick={onExit}>返回主選單</button>
      </section> : <>
        <section className="v21-actions" aria-label="七天遊戲操作">
          {!pending && state.phase==='care' && <div className="v21-patients" role="group" aria-label="選擇病患">{Object.entries(NAMES).map(([id,name])=><button key={id} aria-pressed={patient===id} onClick={()=>{setPatient(id);setSelected('');}}>{name}</button>)}</div>}
          {!pending && visibleEvents.length>1 && <div className="v21-events" role="group" aria-label="選擇事件">{visibleEvents.map(event=><button key={event.id} aria-pressed={active?.id===event.id} onClick={()=>setSelected(event.id)}>{eventTitle(event)}</button>)}</div>}
          <div className="v21-options">{pending ? <button onClick={advancePresentation} disabled={busy}>{cursor+1<pendingSteps.length?'下一段':'確認演出，繼續'}<ChevronRight size={16}/></button> : <>
            {active?.options.map(option=><button key={commandKey(option.command)} disabled={locked} onClick={()=>submit(option.command)}>{v21CommandLabel(option.command,option.label)}<ChevronRight size={16}/></button>)}
            {other.map(command=><button key={commandKey(command)} disabled={locked} onClick={()=>{if(command.type==='advance' && state.ap>0 && !window.confirm(`今天還有 ${state.ap} AP，仍要結束今日？`))return;submit(command);}}>{v21CommandLabel(command)}<ChevronRight size={16}/></button>)}
          </>}</div>
        </section>
        <section className="vn-dialogue" aria-label={pending?'待播放演出':'當日劇情'}>
          <div className="vn-avatar"><div className="vn-avatar-image"><Asset key={portrait?.path??'avatar'} asset={portrait} alt={line?.speaker?.name??NAMES[selectedPatient]??''}/></div></div>
          <div className="vn-dialogue-content"><div className="vn-speaker"><span/>{line?.speaker?.name ?? (pending?'療養院':eventTitle(active)||PHASES[state.phase])}</div>
            <div className="v21-dialogue-lines">{pending ? <p>{line?.text??PENDING}</p> : (active?.scenes?.flatMap(s=>s.lines)??[]).length ? active.scenes.flatMap(s=>s.lines).map((l,i)=><p key={i}>{l.speaker.name}：{l.text}</p>) : <p>{state.phase==='crisisComplete'?'危機處置已完成。準備好後，進入最後一天。':PENDING}</p>}</div>
            <div className="vn-dialogue-foot"><span>{pending?`演出 ${Math.min(cursor+1,Math.max(1,pendingSteps.length))} / ${Math.max(1,pendingSteps.length)}`:`第 ${state.day} 天 · ${PHASES[state.phase]}`}</span><span className="vn-dialogue-diamond"/></div>
          </div>
        </section>
      </>}
    </div>}
    {panel&&<div className="v21-overlay"><section className="v2-card" role="dialog" aria-modal="true" aria-label={panel==='history'?'照護紀錄':'遊戲選單'}>
      <button className="v21-close" aria-label="關閉視窗" autoFocus onClick={()=>setPanel(null)}><X size={20}/></button><h2>{panel==='history'?'照護紀錄':'遊戲選單'}</h2>
      {panel==='history'?<div className="v21-history"><p>第 {state?.day} 天 · {PHASES[state?.phase]}</p>{Object.entries(state?.patients??{}).map(([id,s])=><p key={id}>{NAMES[id]}：治癒 {s.H}／信任 {s.T}／風險 {s.R}</p>)}<p>核心：{Object.entries(state?.cores??{}).map(([core,done])=>`${NAMES[CORE_PATIENT[core]]}${done?' ✓':' —'}`).join('　')}</p>{game?.story?.presentations.flatMap(p=>p.scenes.flatMap(s=>s.lines.map((l,i)=><p key={p.revision+'-'+s.id+'-'+i}>{l.speaker.name}：{l.text}</p>)))}</div>:
        <><p className="v2-muted">進度會在每次操作後同步。伺服器重啟後需要重新開始。</p><button className="v2-btn-primary" onClick={()=>setPanel(null)}>繼續療程</button><button className="v2-btn-secondary" onClick={onExit}>返回主選單</button></>}
    </section></div>}
  </main>;
}

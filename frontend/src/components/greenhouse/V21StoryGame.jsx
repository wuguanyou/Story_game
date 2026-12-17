import { useEffect, useRef, useState } from 'react';
import { Activity, ArrowLeft, ChevronRight, History, Menu, RefreshCw, X } from 'lucide-react';
import { createCandidateSession, commandKey } from '../../api/v21GameApi.js';
import { describeV2ApiError } from '../../api/v2GameApi.js';
import GreenhouseScene from './GreenhouseScene.jsx';
import { CorridorScene, RoomScene } from './WardScene.jsx';
import { WARD_ROOMS, accessibleRooms, commandRoom, normalizeWardLocation } from './wardLayout.js';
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
const locationKey = id => 'greenhouse-v21-location-' + id;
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
  if (command.type==='core') return event.title.startsWith('core-')?NAMES[CORE_PATIENT[command.core]]+'・核心事件':event.title;
  if (command.type==='rescue') return NAMES[command.patient]+'・救援';
  return event.title.startsWith('main-') ? '今日主線' : event.title;
}
function Asset({asset, className, characterId, alt='', fallback=null}) {
  const [failed, setFailed] = useState(false);

  return asset?.path && !failed ? (
    <img
      className={className}
      data-character={characterId}
      src={asset.path}
      alt={alt}
      onError={() => setFailed(true)}
    />
  ) : fallback;
}
export default function V21StoryGame({settings={textSize:'standard'},resumeId='',onExit=()=>{},session:supplied}) {
  const [session]=useState(()=>supplied ?? createCandidateSession());
  const [snap,setSnap]=useState(()=>({game:session.game,busy:session.busy}));
  const [error,setError]=useState('');
  const [loadId,setLoadId]=useState(resumeId || readV21GameId);
  const [selected,setSelected]=useState('');
  const [navigation,setNavigation]=useState({day:0,corridor:'west',room:null});
  const navigationGame=useRef('');
  const [panel,setPanel]=useState(null);
  const [played,setPlayed]=useState(0);
  const [presentationPosition,setPresentationPosition]=useState({key:'',index:0});
  const [dialoguePosition,setDialoguePosition]=useState({key:'',index:0});
  const [transcript,setTranscript]=useState([]);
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
  const pendingKey=pending?stepKey(game.id,pending.revision):'';
  const cursor=presentationPosition.key===pendingKey?presentationPosition.index:Number(read(pendingKey,'0'))||0;
  const allowedRooms=accessibleRooms(game);
  const accessKey=allowedRooms.join(',');
  useEffect(()=>{
    if(!game || pending)return;
    const changedGame=navigationGame.current!==game.id;
    navigationGame.current=game.id;
    let saved;
    if(changedGame){try{saved=JSON.parse(read(locationKey(game.id),'null'));}catch{saved=null;}}
    setNavigation(previous=>normalizeWardLocation(game,changedGame?saved:previous));
    setSelected('');
  },[game?.id,state?.day,state?.phase,accessKey,pending?.revision]);
  useEffect(()=>{
    const sync=e=>{if(game?.id && e.key===playedKey(game.id))setPlayed(Number(e.newValue)||0);};
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[game?.id]);
  useEffect(()=>{const key=e=>{if(e.key==='Escape')setPanel(p=>p?null:'menu');};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[]);
  const events=game?.story?.events ?? [];
  const exploring=!!state && !pending && ['care','rescue','mother','crisisComplete'].includes(state.phase);
  const corridor=exploring && !navigation.room;
  const room=exploring && navigation.room ? WARD_ROOMS[navigation.room] : null;
  const sceneRoom=room??(pending&&navigation.day===state?.day?WARD_ROOMS[navigation.room]:null);
  const visibleEvents=exploring ? events.filter(event=>event.options.some(({command})=>commandRoom(command)===navigation.room)) : events;
  const active=visibleEvents.find(event=>event.id===selected) ?? visibleEvents[0];
  const beforeSteps=steps(active?.scenes);
  const beforeKey=game&&active?`greenhouse-v21-before-${game.id}-${active.id}-${game.revision}`:'';
  const dialogueCursor=dialoguePosition.key===beforeKey?dialoguePosition.index:Number(read(beforeKey,'0'))||0;
  const moreDialogue=!pending&&active?.dialogueStatus==='ready'&&dialogueCursor+1<beforeSteps.length;
  const mapped=new Set(events.flatMap(event=>event.options.map(option=>commandKey(option.command))));
  const other=(game?.availableCommands??[]).filter(command=>!mapped.has(commandKey(command)));
  const schedule=other.filter(command=>['advance','submit'].includes(command.type));
  const pendingSteps=steps(pending?.scenes);
  const current=pending ? pendingSteps[Math.min(cursor,pendingSteps.length-1)] : beforeSteps[Math.min(dialogueCursor,beforeSteps.length-1)];
  const scene=current?.scene;
  const background =
  state?.phase === 'finished' && !pending
    ? {
        path: '/assets/backgrounds/corridor-main.png'
      }
    : scene?.background ?? {
        path: sceneRoom
          ? `/assets/backgrounds/room-${sceneRoom.id.toLowerCase()}.png`
          : '/assets/backgrounds/corridor-main.png'
      };
  const line=current?.line;
  useEffect(()=>{
    try{setTranscript(JSON.parse(read('greenhouse-v21-transcript-'+game?.id,'[]')));}catch{setTranscript([]);}
  },[game?.id]);
  useEffect(()=>{
    if(!game||!line)return;
    const id=`${pending?'after-'+pending.revision:active?.id+'-'+game.revision}-${scene.id}-${pending?cursor:dialogueCursor}`;
    setTranscript(previous=>{const next=previous.some(item=>item.id===id)?previous:[...previous,{id,speaker:line.speaker.name,text:line.text}];write('greenhouse-v21-transcript-'+game.id,JSON.stringify(next));return next;});
  },[game?.id,active?.id,game?.revision,scene?.id,line?.text,pending?.revision,cursor,dialogueCursor]);
  const selectedPatient=corridor?null:(NAMES[line?.speaker?.id]?line.speaker.id:null) ?? (sceneRoom?.patient?sceneRoom.id:null) ?? active?.options[0]?.command.patient ?? CORE_PATIENT[active?.options[0]?.command.core];
  const portrait=line?.portrait ?? (NAMES[selectedPatient] ? {path:`/assets/characters/${selectedPatient}-i.PNG`} : null);
  const characterId = portrait?.path
  ?.split('/')
  .pop()
  .split('-')[0];
  const locked=busy || session.syncRequired || !!pending;
  function acknowledgePresentation(){const next=Math.max(pending.revision,Number(read(playedKey(game.id),'0'))||0);write(playedKey(game.id),next);setPlayed(next);}
  function advanceDialogue(){const next=Math.min(dialogueCursor+1,beforeSteps.length-1);write(beforeKey,next);setDialoguePosition({key:beforeKey,index:next});}
  const appliedIntent=pending?.uiAction&&(state.day>pending.day||state.phase==='finished');
  function advancePresentation() {
    if (!pending) return;
    if (cursor+1<pendingSteps.length) {const next=cursor+1;write(pendingKey,next);setPresentationPosition({key:pendingKey,index:next});}
    else if(pending.uiAction==='status'){acknowledgePresentation();setPanel('status');}
    else if(pending.uiAction&&!appliedIntent){
      const type=pending.uiAction==='endDay'?'advance':'submit';
      const message=type==='advance'?`確認結束第 ${state.day} 天？剩餘 ${state.ap} AP；第五天結束後，未完成的核心事件不會補發。`:'確認結束第七天？結束後不能再行動，將計算結局與人格結果。';
      if(!window.confirm(message)){acknowledgePresentation();return;}
      const command=game.availableCommands.find(command=>command.type===type);
      if(!command){setError('目前尚不能結算，請重新同步。');return;}
      run(async()=>{await session.send(command);acknowledgePresentation();});
    }else acknowledgePresentation();
  }
  const root=`vn-game v2-game v21-game text-${settings.textSize}${state?.day===6?' is-crisis':''}${corridor?' is-corridor':room?' is-room':''}`;
  const submit=command=>run(()=>session.send(command));
  const choiceEvent=state?.phase==='care'?visibleEvents.find(event=>event.id===selected && (event.options.length>1 || event.options[0]?.command.type==='core')):null;
  function navigate(next){if(locked)return;const value={day:state.day,...next};setNavigation(value);setSelected('');write(locationKey(game.id),JSON.stringify(value));}
  function enterRoom(id){if(allowedRooms.includes(id))navigate({corridor:WARD_ROOMS[id].corridor,room:id});}
  function submitSchedule(command){if(command.type==='advance'&&state.ap>0&&!window.confirm(`今天還有 ${state.ap} AP，仍要結束今日？`))return;submit(command);}
  return <main className={root}>
    {!corridor&&<div className="vn-stage" aria-hidden="true"><Asset key={background?.path ?? 'default'} asset={background} className="vn-background" fallback={sceneRoom?<RoomScene room={sceneRoom.id}/>:<GreenhouseScene/>}/><div className="vn-scene-light"/><Asset
  key={portrait?.path ?? 'none'}
  asset={portrait}
  className="vn-portrait"
  characterId={characterId}
/><div className="vn-vignette"/></div>}
    {corridor&&<section className="v21-explore-scene" aria-label="可探索走廊" inert={panel!==null}>
      <CorridorScene corridor={navigation.corridor} availableRooms={locked?[]:allowedRooms} disabled={locked} crisis={state.day===6} onEnter={enterRoom} onTurn={next=>navigate({corridor:next,room:null})}/>
    </section>}
    {!state ? <section className="v2-lobby"><div className="v2-card">
      <p className="v21-edition">植心溫室 · 2.1</p><h1>七天的療程</h1><p className="v2-muted">每日主線、三位病患的照護、第六天危機與最終評估。</p>
      <p className="v21-build-note">七天主線劇本已更新；常規照護台詞與正式評分仍待補齊。</p>
      {error&&<p role="alert">{error}</p>}
      <div className="v2-lobby-actions"><button className="v2-btn-primary" disabled={busy} onClick={()=>run(()=>session.start())}>{busy?'正在連線…':'開始七天療程'}</button>
      {loadId&&<button className="v2-btn-secondary" disabled={busy} onClick={()=>run(()=>session.load(loadId))}>讀取七天進度</button>}
      <button className="v2-btn-secondary" onClick={onExit}><ArrowLeft size={16}/>返回主選單</button></div>
    </div></section> : <div className={`vn-interface${corridor?' is-exploring':''}`} inert={panel!==null}>
      <header className="vn-topbar"><div className="v2-hud" aria-label="遊戲進度"><span data-testid="v21-day">第 <strong>{state.day}</strong> 天 / 7</span><span data-testid="v21-ap">AP <strong>{state.ap}</strong></span><span>{PHASES[state.phase]}</span><span className="v21-edition">2.1 試玩版</span></div>
        <nav className="vn-toolbar" aria-label="遊戲工具"><button onClick={()=>setPanel('status')}><Activity size={15}/>病歷</button><button onClick={()=>setPanel('history')}><History size={15}/>對話紀錄</button><button onClick={()=>setPanel('menu')}><Menu size={16}/>選單</button></nav></header>
      {error&&<div className="vn-toast v21-error" role="alert"><span>{error}</span><button disabled={busy} onClick={()=>run(()=>session.refresh())}>重試連線</button></div>}
      {session.syncRequired&&<p className="v21-sync" role="status">操作結果待確認，請先重試連線。</p>}
      {state.phase==='finished' && !pending ? <section className="v2-report-wrap" aria-label="七天最終報告">
        <p className="v21-edition">七天療程 · 最終評估</p><h1>{game.story?.ending?.title?.startsWith('ending-')?ENDINGS[state.ending]:game.story?.ending?.title??ENDINGS[state.ending]}</h1>
        <p>人格：{state.personality.result?.type ?? '未完整判定'}</p><p className="v21-build-note">目前使用試玩資料，結局條件與人格評分仍待核定。</p>
        <div className="v21-report-stats">{Object.entries(state.patients).map(([id,s])=><div key={id}><h2>{NAMES[id]}</h2><p>治癒 {s.H} · 信任 {s.T} · 風險 {s.R}</p></div>)}</div>
        <button className="v2-btn-secondary" onClick={()=>setPanel('analysis')}>重看分析</button>
        <button className="v2-btn-secondary" onClick={onExit}>返回主選單</button>
      </section> : corridor ? <>
        <div className="v21-map-caption"><p className="v21-edition">療養院 · {navigation.corridor==='west'?'西側走廊':'東側走廊'}</p><h1>{state.phase==='rescue'?'尋找需要救援的病房':state.phase==='mother'?'前往設備室':state.phase==='crisisComplete'?'危機暫歇':'選擇要前往的房間'}</h1><p>{state.phase==='crisisComplete'?'準備好後，結束今日。':'點選房門進入，沿箭頭走向另一側。'}</p></div>
        <div className="v21-room-shortcuts" role="group" aria-label="目前走廊房間">{Object.values(WARD_ROOMS).filter(info=>info.corridor===navigation.corridor).map(info=><button key={info.id} disabled={locked||!allowedRooms.includes(info.id)} onClick={()=>enterRoom(info.id)}>{info.number} · {info.patient??info.name}</button>)}</div>
        <button className="v21-mobile-turn" disabled={locked} onClick={()=>navigate({corridor:navigation.corridor==='west'?'east':'west',room:null})}>{navigation.corridor==='west'?'轉角 → 東側走廊':'← 返回西側走廊'}</button>
        <div className="v21-schedule" aria-label="日程操作">{schedule.map(command=><button key={command.type} className="v2-btn-primary" disabled={locked} onClick={()=>submitSchedule(command)}>{v21CommandLabel(command)}<ChevronRight size={16}/></button>)}<small>走動與進出房間不消耗 AP</small></div>
      </> : <>
        {room&&<button className="v21-return" disabled={locked} onClick={()=>navigate({corridor:navigation.corridor,room:null})}><ArrowLeft size={16}/>返回走廊</button>}
        <section className="v21-actions" aria-label="七天遊戲操作">
          {room&&<div className="v21-room-heading"><span>{room.number}</span><h2>{room.name}</h2></div>}
          <div className="v21-options">{pending ? <button onClick={advancePresentation} disabled={busy||session.syncRequired}>{cursor+1<pendingSteps.length?'下一段':appliedIntent?'確認演出，繼續':pending.uiAction==='status'?'查看病歷':pending.uiAction==='endDay'?'結束今日':pending.uiAction==='submitReport'?'提交七天最終評估':'確認演出，繼續'}<ChevronRight size={16}/></button> : moreDialogue ? <button disabled={busy} onClick={advanceDialogue}>繼續對話<ChevronRight size={16}/></button> : <>
            {room&&state.phase==='care'&&!choiceEvent?visibleEvents.map(event=><button key={event.id} disabled={locked} aria-label={eventTitle(event)} onClick={()=>{setSelected(event.id);if(event.options.length===1&&event.options[0].command.type!=='core')submit(event.options[0].command);}}><span>{eventTitle(event)}</span><small>{event.options[0]?.command.type==='action'?'1 AP':'核心事件'}</small><ChevronRight size={16}/></button>):(choiceEvent??active)?.options.map(option=><button key={commandKey(option.command)} disabled={locked} onClick={()=>submit(option.command)}>{v21CommandLabel(option.command,option.label)}<ChevronRight size={16}/></button>)}
            {choiceEvent&&<button disabled={locked} onClick={()=>setSelected('')}>返回照護行動<ArrowLeft size={16}/></button>}
            {room&&visibleEvents.length===0&&<p className="v21-build-note">今天的行動點已用完。可以查看病歷，或返回走廊結束今日。</p>}
          </>}</div>
        </section>
        <section className="vn-dialogue" aria-label={pending?'待播放演出':'當日劇情'}>
          <div className="vn-avatar" data-character={characterId}><div className="vn-avatar-image"><Asset key={portrait?.path??'avatar'} asset={portrait} alt={line?.speaker?.name??NAMES[selectedPatient]??''}/></div></div>
          <div className="vn-dialogue-content"><div className="vn-speaker"><span/>{line?.speaker?.name ?? (pending?'療養院':eventTitle(active)||PHASES[state.phase])}</div>
            <div className="v21-dialogue-lines"><p>{line?.text??(pending?.uiAction==='status'?'查看病患的治癒、信任與風險狀態。':pending?.uiAction==='submitReport'?'確認後將結算結局與人格結果，結束後無法再行動。':state.phase==='crisisComplete'?'危機處置已完成。準備好後，進入最後一天。':PENDING)}</p></div>
            <div className="vn-dialogue-foot"><span>{pending?`演出 ${Math.min(cursor+1,Math.max(1,pendingSteps.length))} / ${Math.max(1,pendingSteps.length)}`:`第 ${state.day} 天 · ${PHASES[state.phase]}`}</span><span className="vn-dialogue-diamond"/></div>
          </div>
        </section>
      </>}
    </div>}
    {panel&&<div className="v21-overlay"><section className="v2-card" role="dialog" aria-modal="true" aria-label={panel==='analysis'?'人格分析':panel==='status'?'病歷':panel==='history'?'對話紀錄':'遊戲選單'}>
      <button className="v21-close" aria-label="關閉視窗" autoFocus onClick={()=>setPanel(null)}><X size={20}/></button><h2>{panel==='analysis'?'人格分析':panel==='status'?'病歷':panel==='history'?'對話紀錄':'遊戲選單'}</h2>
      {panel==='analysis'?<div className="v21-history"><p>人格：{state?.personality.result?.type??'未完整判定'}</p><p>人格結果與劇情結局分開計算。目前選項評分尚未交付，顯示結果使用既有測試設定，不能作正式人格分析。</p></div>:panel==='status'?<div className="v21-history"><p>第 {state?.day} 天 · {PHASES[state?.phase]}</p>{Object.entries(state?.patients??{}).map(([id,s])=><p key={id}>{NAMES[id]}：治癒 {s.H}／信任 {s.T}／風險 {s.R}</p>)}<p>核心：{Object.entries(state?.cores??{}).map(([core,done])=>`${NAMES[CORE_PATIENT[core]]}${done?' ✓':' —'}`).join('　')}</p></div>:panel==='history'?<div className="v21-history">{transcript.length?transcript.map(item=><p key={item.id}>{item.speaker}：{item.text}</p>):<p>目前沒有已發生的對話紀錄。</p>}</div>:
        <><p className="v2-muted">進度會在每次操作後同步。伺服器重啟後需要重新開始。</p><button className="v2-btn-primary" onClick={()=>setPanel(null)}>繼續療程</button><button className="v2-btn-secondary" disabled={busy} onClick={()=>run(()=>session.refresh())}><RefreshCw size={15}/>重新同步</button><button className="v2-btn-secondary" onClick={onExit}>返回主選單</button></>}
    </section></div>}
  </main>;
}

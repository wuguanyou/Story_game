import { useEffect, useRef, useState } from 'react';
import {Prologue} from './V21Prologue.jsx';
import {KnockGame,PruneGame,BreatheGame,MinigameFrame,minigameReaction} from './V21Minigames.jsx';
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
// 進房尚未選擇行動時的場景描述（取自 Day 1 主線對三間病房的描寫）。
const ROOM_INTRO = {
  A: '沈霧把椅子移到門邊，等你先開口。',
  B: '夏藤抬起頭看你，像是怕你下一秒就要離開。',
  C: '赤野把桌上的照片翻了面，示意你坐下。',
  device: '設備室裡，儀器低聲運轉，螢幕上的波形忽高忽低。',
};
// 常規照護正式台詞交付前的暫用旁白；交付後由劇本的 dialogue 取代。
const ACTION_LINES = {
  rationalAnalysis: name => `你和${name}一起把這幾天的變化攤開來，一條一條理清楚。`,
  gentleCompanion: name => `你在${name}身旁坐下，沒有多問，只是安靜地陪著。`,
  forcedPruning: name => `你剪下${name}身上失控的枝條。${name}咬著牙，沒有出聲。`,
  coPlan: name => `你把療程表攤在桌上，讓${name}自己決定下一步。`,
  listenMemory: name => `${name}說起了很久以前的事，你沒有打斷。`,
};
// 照護小遊戲：強制修剪 → 剪枝，溫柔陪伴 → 呼吸。主線三短一長：第 1 天教學、第 3 天通風口。
const CARE_MINIGAMES = { forcedPruning: 'prune', gentleCompanion: 'breathe' };
const KNOCK_EVENTS = { 'main-1-recording': true, 'main-3-vent': false };
const minigameKey = id => `greenhouse-v21-minigames-${id}`;
const prologueKey = id => `greenhouse-v21-prologue-${id}`;
const STATS = [['H', '治癒'], ['T', '信任'], ['R', '風險']];
const signed = value => (value > 0 ? '+' : value < 0 ? '−' : '±') + Math.abs(value);
/** 比較兩次狀態，回傳每位病患的數值變化文字；沒有變化時回傳空陣列。 */
export function describePatientChanges(before = {}, after = {}) {
  return Object.keys(NAMES).flatMap(id => {
    const changes = STATS.filter(([key]) => before[id] && after[id] && after[id][key] !== before[id][key])
      .map(([key, label]) => `${label} ${signed(after[id][key] - before[id][key])}`);
    return changes.length ? [{ patient: id, text: `${NAMES[id]}　${changes.join('　')}` }] : [];
  });
}
// 照護風格分析：依七天選擇整理，不是正式心理測驗。
const PERSONA_AXES = [
  ['E', 'I', '與人討論', '獨自沉澱', '你習慣把線索說出來，和身邊的人一起拼湊答案。', '你習慣先在心裡把事情想清楚，再決定要說什麼。'],
  ['S', 'N', '注重細節', '追問意義', '你注意眼前看得見的東西：字跡、日期、讀數。', '你會追問細節背後的意義，以及事情可能的樣子。'],
  ['T', 'F', '依據事實', '顧及感受', '做決定時，你先確認事實和後果是否站得住。', '做決定時，你先想到這件事對人的感受與關係。'],
  ['J', 'P', '先做計畫', '保留彈性', '你喜歡先排好順序，再一步步執行。', '你傾向保留彈性，跟著當下的狀況調整。'],
];
const PERSONA_TITLES = {
  NF: ['共感型植心師', '你在意病患說不出口的部分，願意等他們自己開口。'],
  NT: ['洞察型植心師', '你在照護中不斷追問原因，想看清整座療養院的真相。'],
  SJ: ['守護型植心師', '你用穩定的規律與約定，替病患撐出一個安全的空間。'],
  SP: ['應變型植心師', '你相信當下的判斷，在變化中找到最直接的幫助方式。'],
};
export function personaTitle(type) {
  if (!type) return null;
  const key = type[1] === 'N' ? 'N' + type[2] : 'S' + type[3];
  return PERSONA_TITLES[key] ?? null;
}
function PersonaReport({ personality }) {
  const type = personality?.result?.type ?? null;
  const scores = personality?.scores ?? {};
  const [title, summary] = personaTitle(type) ?? ['照護風格尚未完整判定', '這一輪的選擇還不足以判斷每一種傾向。'];
  return <section className="v21-persona" aria-label="照護風格分析">
    <p className="v21-edition">照護風格分析</p>
    <h2>{type ? `${type} · ${title}` : title}</h2>
    <p>{summary}</p>
    <div className="v21-persona-axes">{PERSONA_AXES.map(([left, right, leftLabel, rightLabel, leftText, rightText], index) => {
      const a = scores[left] ?? 0, b = scores[right] ?? 0, total = a + b;
      const lean = personality?.result?.axes?.[index] ?? (a >= b ? left : right);
      const share = total ? Math.round(a / total * 100) : 50;
      return <div key={left} className="v21-persona-axis">
        <div className="v21-persona-labels"><span className={lean === left ? 'is-lean' : ''}>{left} {leftLabel}</span><span className={lean === right ? 'is-lean' : ''}>{rightLabel} {right}</span></div>
        <div className="v21-persona-bar" role="img" aria-label={`${leftLabel} ${share}%，${rightLabel} ${100 - share}%`}><span style={{ width: `${share}%` }}/></div>
        <p>{lean === left ? leftText : rightText}</p>
      </div>;
    })}</div>
    <p className="v21-build-note">依你在七天中的選擇整理出的照護風格，不是正式的心理測驗。</p>
  </section>;
}
const PORTRAITS = ['A', 'B', 'C'].map(id => `/assets/characters/${id}-i.PNG`);
const BACKGROUNDS = ['corridor-main', 'room-a', 'room-b', 'room-c', 'room-device'].map(name => `/assets/backgrounds/${name}.png`);
let preloaded = false;
/** 開始遊戲時預先載入立繪與背景，避免換場時畫面短暫全黑。 */
function preloadArt() {
  if (preloaded || typeof Image === 'undefined') return;
  preloaded = true;
  for (const src of [...PORTRAITS, ...BACKGROUNDS]) { const image = new Image(); image.src = src; }
}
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
export default function V21StoryGame({settings={textSize:'standard'},onSettings=null,resumeId='',onExit=()=>{},session:supplied}) {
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
  // 照護後的回饋：顯示在對話框與提示列，離開房間或換日即清除。
  const [feedback,setFeedback]=useState(null);
  // 新選項出現後短暫不接受滑鼠點擊，避免連點「繼續」時誤選。
  const [cooling,setCooling]=useState(false);
  // 進行中的小遊戲：{kind, command?, patient?, eventId?}
  const [minigame,setMinigame]=useState(null);
  const [minigameDone,setMinigameDone]=useState({});
  // 序章：新局第一次進入時介紹世界觀與玩法；選單可重看。
  const [prologue,setPrologue]=useState(false);
  const coolTimer=useRef(0);
  const booted=useRef(false);
  const {game,busy}=snap;
  const state=game?.state;
  useEffect(()=>session.subscribe(setSnap),[session]);
  useEffect(()=>{if(game?.id)preloadArt();},[game?.id]);
  useEffect(()=>{if(!game?.id)return;try{setMinigameDone(JSON.parse(localStorage.getItem(minigameKey(game.id))||'{}'));}catch{setMinigameDone({});}setMinigame(null);},[game?.id]);
  useEffect(()=>{
    if(!game?.id)return;
    let seen=false;try{seen=localStorage.getItem(prologueKey(game.id))==='1';}catch{/* storage unavailable */}
    setPrologue(!seen&&game.state?.day===1&&game.state?.phase==='main'&&(game.revision??0)===0);
  },[game?.id]);
  function closePrologue(){setPrologue(false);try{localStorage.setItem(prologueKey(game.id),'1');}catch{/* storage unavailable */}}
  function markMinigame(key){setMinigameDone(current=>{const next={...current,[key]:true};try{localStorage.setItem(minigameKey(game.id),JSON.stringify(next));}catch{/* storage unavailable */}return next;});}
  useEffect(()=>()=>clearTimeout(coolTimer.current),[]);
  useEffect(()=>{setFeedback(null);},[game?.id,state?.day]);
  function coolDown(){clearTimeout(coolTimer.current);setCooling(true);coolTimer.current=setTimeout(()=>setCooling(false),450);}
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
  const advanceRef=useRef(()=>false);
  useEffect(()=>{
    const onKey=e=>{
      if((e.key!==' '&&e.key!=='Enter')||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.target?.closest?.('button,input,textarea,select,a,[role="dialog"]'))return;
      // 空白鍵在遊戲畫面上不捲動頁面，避免整個畫面往上跑。
      if(advanceRef.current()||e.key===' ')e.preventDefault();
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[]);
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
  // 只顯示說話的病患或所在病房的病患；系統提示（如「療養院」）不配立繪。
  const selectedPatient=corridor?null:(NAMES[line?.speaker?.id]?line.speaker.id:null) ?? (sceneRoom?.patient?sceneRoom.id:null);
  const isEndingCG =
  scene?.background?.path?.includes('/ending-');

const portrait = isEndingCG
  ? null
  : line?.portrait ?? (
      NAMES[selectedPatient]
        ? {
            path: `/assets/characters/${selectedPatient}-i.PNG`
          }
        : null
    ); 
  const characterId = portrait?.path
  ?.split('/')
  .pop()
  .split('-')[0];
  const locked=busy || session.syncRequired || !!pending;
  function acknowledgePresentation(){const next=Math.max(pending.revision,Number(read(playedKey(game.id),'0'))||0);write(playedKey(game.id),next);setPlayed(next);coolDown();}
  function advanceDialogue(){const next=Math.min(dialogueCursor+1,beforeSteps.length-1);write(beforeKey,next);setDialoguePosition({key:beforeKey,index:next});if(next+1>=beforeSteps.length)coolDown();}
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
  const root=`vn-game v2-game v21-game text-${settings.textSize}${state?.day===6?' is-crisis':''}${corridor?' is-corridor':room?' is-room':''}${portrait?.path&&!corridor?' has-portrait':''}`;
  const submit=(command,reaction=null)=>run(async()=>{
    const before=state?.patients;
    const view=await session.send(command);
    const after=(view??session.game)?.state?.patients;
    const changes=describePatientChanges(before,after);
    if(command.type==='action'||changes.length){
      const patient=command.patient??CORE_PATIENT[command.core]??changes[0]?.patient;
      const name=NAMES[patient];
      const played=(view??session.game)?.story?.presentations?.some(item=>item.revision===(view??session.game)?.revision&&item.scenes?.length);
      const story=reaction??(command.type==='action'&&name&&!played?ACTION_LINES[command.action]?.(name):null);
      setFeedback({room:navigation.room,patient,speaker:played||reaction?'照護結果':name??'療養院',story,changes:changes.map(change=>change.text)});
    }
  });
  // 點對話框、空白鍵或 Enter 推進演出／對話；與右側按鈕效果相同。
  const canAdvance=!panel&&((!!pending&&!busy&&!session.syncRequired)||moreDialogue);
  function advance(){if(!canAdvance)return false;if(pending)advancePresentation();else advanceDialogue();return true;}
  advanceRef.current=advance;
  const choiceEvent=state?.phase==='care'?visibleEvents.find(event=>event.id===selected && (event.options.length>1 || event.options[0]?.command.type==='core')):null;
  function navigate(next){if(locked)return;const value={day:state.day,...next};setNavigation(value);setSelected('');setFeedback(null);write(locationKey(game.id),JSON.stringify(value));}
  function enterRoom(id){if(allowedRooms.includes(id))navigate({corridor:WARD_ROOMS[id].corridor,room:id});}
  function submitSchedule(command){if(command.type==='advance'&&state.ap>0&&!window.confirm(`今天還有 ${state.ap} AP，仍要結束今日？`))return;submit(command);}
  const skipGames=!!settings?.skipMinigames;
  function careAction(command){
    const kind=command.type==='action'?CARE_MINIGAMES[command.action]:null;
    const key=kind&&`${state.day}:${kind}`;
    if(!kind||skipGames||minigameDone[key]||locked)return submit(command);
    setMinigame({kind,command,patient:command.patient,key});
  }
  function finishCare(result){
    const current=minigame;setMinigame(null);markMinigame(current.key);
    submit(current.command,result?minigameReaction(current.kind,result,NAMES[current.patient]):null);
  }
  const knockEvent=!prologue&&state?.phase==='main'&&!pending&&!moreDialogue&&active&&active.id in KNOCK_EVENTS&&!minigameDone[`knock:${active.id}`]&&!skipGames?active:null;
  const roomNote=room&&state.phase==='care'&&!pending&&!moreDialogue&&!line&&!choiceEvent
    ? (feedback&&feedback.room===room.id&&(feedback.story||feedback.changes.length)
      ? {speaker:feedback.speaker,text:feedback.story,changes:feedback.changes}
      : {speaker:room.name,text:ROOM_INTRO[room.id]??PENDING,changes:[]})
    : null;
  const stepCount=Math.max(1,pendingSteps.length);
  const footer=`第 ${state?.day} 天 · ${PHASES[state?.phase]}`+(pending&&stepCount>1?` · ${Math.min(cursor+1,stepCount)} / ${stepCount}`:'');
  const PATIENT_CORE=Object.fromEntries(Object.entries(CORE_PATIENT).map(([core,patient])=>[patient,core]));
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
        <p className="v21-build-note">結局條件與人格計分為試玩版本，仍待團隊核定。</p>
        <div className="v21-report-stats">{Object.entries(state.patients).map(([id,s])=><div key={id}><h2>{NAMES[id]}</h2><p>治癒 {s.H} · 信任 {s.T} · 風險 {s.R}</p></div>)}</div>
        <PersonaReport personality={state.personality}/>
        <button className="v2-btn-secondary" onClick={()=>setPanel('analysis')}>放大檢視分析</button>
        <button className="v2-btn-secondary" onClick={onExit}>返回主選單</button>
      </section> : corridor ? <>
        <div className="v21-map-caption"><p className="v21-edition">療養院 · {navigation.corridor==='west'?'西側走廊':'東側走廊'}</p><h1>{state.phase==='rescue'?'尋找需要救援的病房':state.phase==='mother'?'前往設備室':state.phase==='crisisComplete'?'危機暫歇':'選擇要前往的房間'}</h1><p>{state.phase==='crisisComplete'?'準備好後，結束今日。':'點選房門進入，沿箭頭走向另一側。'}</p></div>
        <div className="v21-room-shortcuts" role="group" aria-label="目前走廊房間">{Object.values(WARD_ROOMS).filter(info=>info.corridor===navigation.corridor).map(info=><button key={info.id} disabled={locked||!allowedRooms.includes(info.id)} onClick={()=>enterRoom(info.id)}>{info.number} · {info.patient??info.name}</button>)}</div>
        <button className="v21-mobile-turn" disabled={locked} onClick={()=>navigate({corridor:navigation.corridor==='west'?'east':'west',room:null})}>{navigation.corridor==='west'?'轉角 → 東側走廊':'← 返回西側走廊'}</button>
        <div className="v21-schedule" aria-label="日程操作">{schedule.map(command=><button key={command.type} className={command.type==='advance'&&state.ap>0?'v2-btn-secondary':'v2-btn-primary'} disabled={locked} onClick={()=>submitSchedule(command)}>{v21CommandLabel(command)}<ChevronRight size={16}/></button>)}<small>走動與進出房間不消耗 AP</small></div>
      </> : <>
        {room&&<button className="v21-return" disabled={locked} onClick={()=>navigate({corridor:navigation.corridor,room:null})}><ArrowLeft size={16}/>返回走廊</button>}
        <section className="v21-actions" aria-label="七天遊戲操作">
          {room&&<div className="v21-room-heading"><span>{room.number}</span><h2>{room.name}</h2></div>}
          <div className={`v21-options${cooling?' is-cooling':''}`}>{pending ? <button onClick={advancePresentation} disabled={busy||session.syncRequired}>{cursor+1<pendingSteps.length?'下一段':appliedIntent?'繼續':pending.uiAction==='status'?'查看病歷':pending.uiAction==='endDay'?'結束今日':pending.uiAction==='submitReport'?'提交七天最終評估':'繼續'}<ChevronRight size={16}/></button> : moreDialogue ? <button disabled={busy} onClick={advanceDialogue}>繼續對話<ChevronRight size={16}/></button> : <>
            {room&&state.phase==='care'&&!choiceEvent?visibleEvents.map(event=><button key={event.id} disabled={locked} aria-label={eventTitle(event)} onClick={()=>{setSelected(event.id);if(event.options.length===1&&event.options[0].command.type!=='core')careAction(event.options[0].command);}}><span>{eventTitle(event)}</span><small>{event.options[0]?.command.type==='action'?'1 AP':'核心事件'}</small><ChevronRight size={16}/></button>):(choiceEvent??active)?.options.map(option=><button key={commandKey(option.command)} disabled={locked} onClick={()=>submit(option.command)}>{v21CommandLabel(option.command,option.label)}<ChevronRight size={16}/></button>)}
            {choiceEvent&&<button disabled={locked} onClick={()=>setSelected('')}>返回照護行動<ArrowLeft size={16}/></button>}
            {room&&visibleEvents.length===0&&<p className="v21-build-note">今天的行動點已用完。可以查看病歷，或返回走廊結束今日。</p>}
          </>}</div>
        </section>
        <section className={`vn-dialogue${canAdvance?' is-advanceable':''}`} aria-label={pending?'待播放演出':'當日劇情'} onClick={advance} title={canAdvance?'點一下或按空白鍵繼續':undefined}>
          <div className="vn-avatar" data-character={characterId}><div className="vn-avatar-image"><Asset key={portrait?.path??'avatar'} asset={portrait} alt={line?.speaker?.name??NAMES[selectedPatient]??''}/></div></div>
          <div className="vn-dialogue-content"><div className="vn-speaker"><span/>{roomNote?.speaker ?? line?.speaker?.name ?? (pending?'療養院':eventTitle(active)||PHASES[state.phase])}</div>
            <div className="v21-dialogue-lines">{roomNote?<>{roomNote.text&&<p>{roomNote.text}</p>}{roomNote.changes.map(text=><p key={text} className="v21-change">{text}</p>)}</>:<p>{line?.text??(pending?.uiAction==='status'?'查看病患的治癒、信任與風險狀態。':pending?.uiAction==='submitReport'?'確認後將結算結局與人格結果，結束後無法再行動。':state.phase==='crisisComplete'?'危機處置已完成。準備好後，進入最後一天。':PENDING)}</p>}</div>
            <div className="vn-dialogue-foot"><span>{footer}</span><span className="vn-dialogue-diamond"/></div>
          </div>
        </section>
      </>}
    </div>}
    {prologue&&<Prologue onDone={closePrologue} reducedMotion={settings?.reducedMotion}/>}
    {knockEvent&&!panel&&<MinigameFrame key={knockEvent.id} title="三短一長" intro={KNOCK_EVENTS[knockEvent.id]?'林序的指節自己動了起來。照著記憶裡的節奏，敲出三短一長。':'通風口裡的敲擊聲停了，像在等你回應。'} onSkip={()=>markMinigame(`knock:${knockEvent.id}`)}>
      <KnockGame tutorial={KNOCK_EVENTS[knockEvent.id]} onDone={()=>markMinigame(`knock:${knockEvent.id}`)}/>
    </MinigameFrame>}
    {minigame&&<MinigameFrame title={minigame.kind==='prune'?`強制修剪 · ${NAMES[minigame.patient]}`:`溫柔陪伴 · ${NAMES[minigame.patient]}`} intro={minigame.kind==='prune'?'按住並拖曳剪刀，劃過發黑的枯枝；小心別剪到粉色的花苞。':'跟著圓圈的節奏，陪病患把呼吸放慢。'} onSkip={()=>finishCare(null)}>
      {minigame.kind==='prune'?<PruneGame name={NAMES[minigame.patient]} onDone={finishCare}/>:<BreatheGame name={NAMES[minigame.patient]} reducedMotion={settings?.reducedMotion} onDone={finishCare}/>}
    </MinigameFrame>}
    {panel&&<div className="v21-overlay"><section className="v2-card" role="dialog" aria-modal="true" aria-label={panel==='analysis'?'人格分析':panel==='status'?'病歷':panel==='history'?'對話紀錄':'遊戲選單'}>
      <button className="v21-close" aria-label="關閉視窗" autoFocus onClick={()=>setPanel(null)}><X size={20}/></button><h2>{panel==='analysis'?'人格分析':panel==='status'?'病歷':panel==='history'?'對話紀錄':'遊戲選單'}</h2>
      {panel==='analysis'?<div className="v21-history"><PersonaReport personality={state?.personality}/><p className="v21-build-note">照護風格與劇情結局分開計算，不會影響結局。</p></div>:panel==='status'?<div className="v21-history"><p>第 {state?.day} 天 · {PHASES[state?.phase]}</p><div className="v21-chart">{Object.entries(state?.patients??{}).map(([id,s])=><section key={id} className="v21-chart-patient" aria-label={NAMES[id]}>
        <h3>{NAMES[id]}<small>{state?.cores?.[PATIENT_CORE[id]]?'核心事件 ✓ 已完成':'核心事件 未完成'}</small></h3>
        {STATS.map(([key,label])=><div key={key} className={`v21-stat is-${key}`}><span>{label}</span><span className="v21-bar" aria-hidden="true"><span style={{width:`${Math.max(0,Math.min(100,s[key]))}%`}}/></span><b>{s[key]}</b></div>)}
      </section>)}</div><p className="v21-build-note">試玩規則：任一人風險到達 100 會走向壞結局；三人的核心事件都完成，才會走向好結局。</p></div>:panel==='history'?<div className="v21-history">{transcript.length?transcript.map(item=><p key={item.id}>{item.speaker}：{item.text}</p>):<p>目前沒有已發生的對話紀錄。</p>}</div>:
        <><p className="v2-muted">進度會在每次操作後同步。伺服器重啟後需要重新開始。</p><button className="v2-btn-secondary" onClick={()=>{setPanel(null);setPrologue(true);}}>重看序章</button>{onSettings&&<button className="v2-btn-secondary" aria-pressed={!!settings.skipMinigames} onClick={()=>onSettings({...settings,skipMinigames:!settings.skipMinigames})}>{settings.skipMinigames?'互動小遊戲：已略過（點此開啟）':'互動小遊戲：開啟（點此略過）'}</button>}<button className="v2-btn-primary" onClick={()=>setPanel(null)}>繼續療程</button><button className="v2-btn-secondary" disabled={busy} onClick={()=>run(()=>session.refresh())}><RefreshCw size={15}/>重新同步</button><button className="v2-btn-secondary" onClick={onExit}>返回主選單</button></>}
    </section></div>}
  </main>;
}

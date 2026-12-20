import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import App from '../../App.jsx';
import V21StoryGame, {describePatientChanges,personaTitle} from './V21StoryGame.jsx';
import {createCandidateClient,createCandidateSession} from '../../api/v21GameApi.js';
const main={type:'main',step:'daily',choice:'next'};
const action={type:'action',patient:'A',action:'coPlan',choice:'default'};
const scene=text=>({id:'scene',name:'療養院',assetStatus:'pending',background:null,lines:[{speaker:{name:'旁白'},text,portrait:null}]});
function view(revision=0,{phase='main',day=1,presentations=[]}={}) {
  const command=phase==='main'?main:action;
  return {id:'seven-day',schemaVersion:'2.1-candidate',profile:'candidate-import',revision,
    state:{day,ap:day===6?0:5,phase,patients:Object.fromEntries(['A','B','C'].map(p=>[p,{H:40,T:40,R:40}])),cores:{K1:false,K2:false,K3:false},ending:phase==='finished'?'normal':null,personality:{scores:{E:0,I:0,S:0,N:0,T:0,F:0,J:0,P:0},result:phase==='finished'?{type:'ISFJ'}:null}},
    availableCommands:phase==='finished'?[]:[command],
    story:{source:'test',events:phase==='finished'?[]:[{id:phase==='main'?'main-1-daily':'action-A-coPlan',title:'今日主線',scenes:[],options:[{label:phase==='main'?'繼續今日主線':'共同制定療程',command}]}],presentations,ending:phase==='finished'?{title:'無菌溫室',scenes:[]}:null}};
}
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
async function click(name){await act(async()=>fireEvent.click(screen.getByRole('button',{name})));}
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();vi.restoreAllMocks();});
it('首頁預設進入七天 API，舊 21 天存檔不當作七天續玩',async()=>{
  localStorage.setItem('greenhouse-v2-last-game-id','old-21');
  const fetch=vi.fn(async()=>json(view(),201));vi.stubGlobal('fetch',fetch);
  render(<App/>);
  expect(screen.getByRole('button',{name:'繼續遊戲'}).disabled).toBe(true);
  await click('開始遊戲');await click('開始七天療程');
  expect(fetch.mock.calls[0][0]).toBe('/api/v21/games');
  expect(screen.getByTestId('v21-day').textContent).toContain('/ 7');
  expect(localStorage.getItem('greenhouse-v21-last-game-id')).toBe('seven-day');
  expect(localStorage.getItem('greenhouse-v2-last-game-id')).toBe('old-21');
});
it('多段演出須逐段確認，重載恢復段落與七天進度',async()=>{
  const care=view(1,{phase:'care',presentations:[{revision:1,commandId:'one',scenes:[scene('第一段'),scene('第二段')]}]});
  const fetch=vi.fn().mockImplementationOnce(async()=>json(view(),201)).mockImplementation(async()=>json(care));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  const mounted=render(<V21StoryGame session={session}/>);
  await click('開始七天療程');await click('繼續今日主線');
  expect(screen.getByText('第一段')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'共同制定療程'})).toBeNull();
  await click('下一段');mounted.unmount();
  const reload=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  render(<V21StoryGame session={reload} resumeId="seven-day"/>);
  expect(await screen.findByText('第二段')).toBeTruthy();
  await click('繼續');
  expect(screen.queryByLabelText('待播放演出')).toBeNull();
  expect(screen.getByLabelText('可探索走廊')).toBeTruthy();
  await click('進入沈霧病房');
  expect(screen.getByRole('button',{name:'共同制定療程'})).toBeTruthy();
  expect(fetch.mock.calls[2][0]).toBe('/api/v21/games/seven-day');
});
it('請求結果不明會鎖定行動，成功同步後才能繼續',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(json(view(),201)).mockRejectedValueOnce(Error('offline')).mockResolvedValue(json(view()));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  render(<V21StoryGame session={session}/>);
  await click('開始七天療程');await click('繼續今日主線');
  expect(screen.getByRole('button',{name:'繼續今日主線'}).disabled).toBe(true);
  await click('重試連線');
  expect(screen.getByRole('button',{name:'繼續今日主線'}).disabled).toBe(false);
});
it('七天報告顯示結局與人格，且不再顯示可提交指令',()=>{
  const game=view(8,{phase:'finished',day:7});
  const session={game,busy:false,syncRequired:false,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);
  expect(screen.getByRole('heading',{name:'無菌溫室'})).toBeTruthy();
  expect(screen.getByRole('heading',{name:'ISFJ · 守護型植心師'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'提交七天最終評估'})).toBeNull();
});

it('房門、轉角與返回走廊不送出遊戲指令，重新載入保留房間',async()=>{
  const care=view(1,{phase:'care'});
  const fetch=vi.fn(async()=>json(care));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  await session.load('seven-day');
  const mounted=render(<V21StoryGame session={session}/>);
  expect(screen.getByLabelText('可探索走廊')).toBeTruthy();
  await click('進入沈霧病房');
  expect(screen.getByRole('heading',{name:'沈霧病房'})).toBeTruthy();
  expect(screen.getByRole('button',{name:'共同制定療程'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'結束今日，進入下一天'})).toBeNull();
  await click('返回走廊');await click('前往東側走廊');await click('進入赤野病房');
  expect(screen.getByRole('heading',{name:'赤野病房'})).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(session.game.state.ap).toBe(5);
  mounted.unmount();
  const reloaded=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  render(<V21StoryGame session={reloaded} resumeId="seven-day"/>);
  expect(await screen.findByRole('heading',{name:'赤野病房'})).toBeTruthy();
  expect(fetch.mock.calls[1][0]).toBe('/api/v21/games/seven-day');
});

it('第六天只開放後端允許的救援病房，鍵盤不能進入未開放房門',async()=>{
  const rescue={type:'rescue',patient:'A',choice:'ordinary'};
  const game=view(1,{phase:'rescue',day:6});
  game.availableCommands=[rescue];
  game.story.events=[{id:'rescue-A',title:'沈霧救援',scenes:[],options:[{label:'進行一般救援',command:rescue}]}];
  const session={game,busy:false,syncRequired:false,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);
  const closed=screen.getByRole('button',{name:'進入夏藤病房'});
  expect(closed.getAttribute('aria-disabled')).toBe('true');
  await act(async()=>fireEvent.keyDown(closed,{key:'Enter'}));
  expect(screen.queryByRole('heading',{name:'夏藤病房'})).toBeNull();
  await act(async()=>fireEvent.keyDown(screen.getByRole('button',{name:'進入沈霧病房'}),{key:'Enter'}));
  expect(screen.getByRole('button',{name:'進行一般救援'})).toBeTruthy();
  expect(screen.queryByRole('button',{name:'共同制定療程'})).toBeNull();
});

it('已交付的多段主線逐句播放，重載保留讀到的位置且不提前送出選項',async()=>{
  const initial=view();initial.story.events[0].dialogueStatus='ready';
  initial.story.events[0].scenes=[scene('先敲門。'),{...scene('等我回答。'),id:'secondScene'}];
  const fetch=vi.fn(async()=>json(initial));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});await session.load('seven-day');
  const mounted=render(<V21StoryGame session={session}/>);
  expect(screen.getByText('先敲門。')).toBeTruthy();
  expect(screen.queryByRole('button',{name:'繼續今日主線'})).toBeNull();
  await click('繼續對話');expect(screen.getByText('等我回答。')).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);mounted.unmount();
  render(<V21StoryGame session={session}/>);
  expect(screen.getByText('等我回答。')).toBeTruthy();
  expect(screen.getByRole('button',{name:'繼續今日主線'})).toBeTruthy();
});
it('劇本的查看狀態選項確實打開病歷，不送額外指令或扣點',async()=>{
  const game=view(1,{phase:'care',presentations:[{revision:1,commandId:'status-choice',scenes:[],uiAction:'status',day:1}]});
  const send=vi.fn();const session={game,busy:false,syncRequired:false,send,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);await click('查看病歷');
  expect(screen.getByRole('dialog',{name:'病歷'})).toBeTruthy();expect(send).not.toHaveBeenCalled();
  await click('關閉視窗');expect(screen.getByLabelText('可探索走廊')).toBeTruthy();
});
it('重載已結算的換日演出只確認一次，不把下一天再結算',async()=>{
  const game=view(2,{day:6,presentations:[{revision:1,commandId:'end-day-five',scenes:[],uiAction:'endDay',day:5}]});
  const send=vi.fn();const session={game,busy:false,syncRequired:false,send,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);await click('繼續');
  expect(send).not.toHaveBeenCalled();expect(screen.getByTestId('v21-day').textContent).toContain('6');
  expect(screen.getByRole('button',{name:'繼續今日主線'})).toBeTruthy();
});
it('取消劇本的結束今日確認後留在事件池，可繼續照護',async()=>{
  const game=view(1,{phase:'care',day:5,presentations:[{revision:1,commandId:'end-five',scenes:[],uiAction:'endDay',day:5}]});
  game.availableCommands.push({type:'advance'});vi.spyOn(window,'confirm').mockReturnValue(false);
  const send=vi.fn();const session={game,busy:false,syncRequired:false,send,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);await click('結束今日');
  expect(send).not.toHaveBeenCalled();expect(screen.getByLabelText('可探索走廊')).toBeTruthy();
  await click('進入沈霧病房');expect(screen.getByRole('button',{name:'共同制定療程'})).toBeTruthy();
});
it.each([
  ['endDay',5,'結束今日','advance'],
  ['submitReport',7,'提交七天最終評估','submit'],
])('確認劇本 %s 後才送出實際結算，且不重複送出',async(uiAction,day,label,type)=>{
  const game=view(1,{phase:'care',day,presentations:[{revision:1,commandId:'settlement',scenes:[],uiAction,day}]});
  const command={type};game.availableCommands.push(command);
  vi.spyOn(window,'confirm').mockReturnValue(true);
  const send=vi.fn().mockResolvedValue(undefined);
  const session={game,busy:false,syncRequired:false,send,subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);
  expect(send).not.toHaveBeenCalled();await click(label);
  expect(send).toHaveBeenCalledExactlyOnceWith(command);
  expect(screen.queryByLabelText('待播放演出')).toBeNull();
});

it('數值變化文字只列出有變動的病患與數值',()=>{
  const before={A:{H:40,T:40,R:40},B:{H:40,T:40,R:40},C:{H:40,T:40,R:40}};
  const after={A:{H:42,T:50,R:35},B:{H:40,T:40,R:40},C:{H:40,T:40,R:40}};
  expect(describePatientChanges(before,after)).toEqual([{patient:'A',text:'沈霧　治癒 +2　信任 +10　風險 −5'}]);
  expect(describePatientChanges(before,before)).toEqual([]);
});
it('進房先顯示病房描述；照護後在對話框顯示旁白與數值變化，不顯示待交付字樣',async()=>{
  const care=view(1,{phase:'care'});
  const after=view(2,{phase:'care'});after.state.ap=4;after.state.patients.A={H:42,T:50,R:35};
  const fetch=vi.fn().mockImplementationOnce(async()=>json(care)).mockImplementation(async()=>json(after));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
  await session.load('seven-day');
  render(<V21StoryGame session={session}/>);
  await click('進入沈霧病房');
  expect(screen.getByText('沈霧把椅子移到門邊，等你先開口。')).toBeTruthy();
  expect(screen.queryByText('（本段正式台詞待交付）')).toBeNull();
  await click('共同制定療程');
  expect(screen.getByText('你把療程表攤在桌上，讓沈霧自己決定下一步。')).toBeTruthy();
  expect(screen.getByText(/^沈霧\s+治癒 \+2\s+信任 \+10\s+風險 −5$/)).toBeTruthy();
  expect(screen.queryByText('（本段正式台詞待交付）')).toBeNull();
  await click('返回走廊');await click('進入沈霧病房');
  expect(screen.queryByText(/治癒 \+2/)).toBeNull();
});
it('空白鍵與點對話框都能推進對話，但不會替玩家選擇選項',async()=>{
  const initial=view();initial.story.events[0].dialogueStatus='ready';
  initial.story.events[0].scenes=[scene('第一句。'),{...scene('第二句。'),id:'s2'},{...scene('第三句。'),id:'s3'}];
  const fetch=vi.fn(async()=>json(initial));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});await session.load('seven-day');
  render(<V21StoryGame session={session}/>);
  await act(async()=>fireEvent.keyDown(window,{key:' '}));
  expect(screen.getByText('第二句。')).toBeTruthy();
  await act(async()=>fireEvent.click(screen.getByLabelText('當日劇情')));
  expect(screen.getByText('第三句。')).toBeTruthy();
  await act(async()=>fireEvent.keyDown(window,{key:'Enter'}));
  await act(async()=>fireEvent.keyDown(window,{key:' '}));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button',{name:'繼續今日主線'})).toBeTruthy();
});
it('系統提示不配病患立繪',()=>{
  const game=view(1,{phase:'care',presentations:[{revision:1,commandId:'status-choice',scenes:[],uiAction:'status',day:1}]});
  game.story.events=[{id:'action-A-coPlan',title:'共同制定療程',scenes:[],options:[{label:'共同制定療程',command:action}]}];
  const session={game,busy:false,syncRequired:false,send:vi.fn(),subscribe:()=>()=>{}};
  const {container}=render(<V21StoryGame session={session}/>);
  expect(screen.getByText('查看病患的治癒、信任與風險狀態。')).toBeTruthy();
  expect(container.querySelector('img[src*="/assets/characters/"]')).toBeNull();
});

it('照護風格稱號依四軸組合決定',()=>{
  expect(personaTitle('INFP')[0]).toBe('共感型植心師');
  expect(personaTitle('ENTJ')[0]).toBe('洞察型植心師');
  expect(personaTitle('ESTJ')[0]).toBe('守護型植心師');
  expect(personaTitle('ISFP')[0]).toBe('應變型植心師');
  expect(personaTitle(null)).toBeNull();
});

function careView(actionName,revision=1){
  const game=view(revision,{phase:'care'});
  const command={type:'action',patient:'A',action:actionName,choice:'default'};
  game.availableCommands=[command];
  game.story.events=[{id:`action-A-${actionName}`,title:actionName==='forcedPruning'?'強制修剪':'溫柔陪伴',scenes:[],options:[{label:actionName,command}]}];
  return game;
}
const wait=ms=>act(()=>new Promise(resolve=>setTimeout(resolve,ms)));
it('強制修剪先玩剪枝，結果只換反應台詞；同一天第二次直接結算',async()=>{
  const first=careView('forcedPruning');
  const after=careView('forcedPruning',2);after.state.ap=4;after.state.patients.A={H:44,T:28,R:48};
  const fetch=vi.fn().mockImplementationOnce(async()=>json(first)).mockImplementation(async()=>json(after));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});await session.load('seven-day');
  render(<V21StoryGame session={session}/>);
  await click('進入沈霧病房');await click('強制修剪');
  expect(screen.getByRole('dialog',{name:'強制修剪 · 沈霧'})).toBeTruthy();
  expect(fetch).toHaveBeenCalledTimes(1);
  for(const name of ['失控枝條 1','失控枝條 2','失控枝條 3','失控枝條 4'])await act(async()=>fireEvent.keyDown(screen.getByRole('button',{name}),{key:'Enter'}));
  await wait(1300);
  expect(screen.queryByRole('dialog',{name:'強制修剪 · 沈霧'})).toBeNull();
  expect(JSON.parse(fetch.mock.calls[1][1].body).command.action).toBe('forcedPruning');
  expect(screen.getByText('修剪乾淨俐落。沈霧看著剪下的枝條，緊繃的肩膀鬆了一點。')).toBeTruthy();
  await click('強制修剪');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(3);
});
it('誤剪花苞會換成不同的反應，略過設定則直接送出照護',async()=>{
  const first=careView('forcedPruning');
  const after=careView('forcedPruning',2);after.state.ap=4;
  const fetch=vi.fn().mockImplementationOnce(async()=>json(first)).mockImplementation(async()=>json(after));
  const session=createCandidateSession({client:createCandidateClient({fetch}),retries:0});await session.load('seven-day');
  const mounted=render(<V21StoryGame session={session}/>);
  await click('進入沈霧病房');await click('強制修剪');
  await act(async()=>fireEvent.keyDown(screen.getByRole('button',{name:'花苞 1'}),{key:'Enter'}));
  for(const name of ['失控枝條 1','失控枝條 2','失控枝條 3','失控枝條 4'])await act(async()=>fireEvent.keyDown(screen.getByRole('button',{name}),{key:'Enter'}));
  await wait(1300);
  expect(screen.getByText('你剪到了花苞。沈霧別過頭，很久都沒有說話。')).toBeTruthy();
  mounted.unmount();localStorage.clear();
  const again=createCandidateSession({client:createCandidateClient({fetch:vi.fn(async()=>json(careView('gentleCompanion')))}),retries:0});await again.load('seven-day');
  render(<V21StoryGame session={again} settings={{textSize:'standard',skipMinigames:true}}/>);
  await click('進入沈霧病房');await click('溫柔陪伴');
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('第 1 天錄影結束後出現三短一長教學，敲對才顯示回應，略過後不再出現',async()=>{
  const game=view(1);game.story.events=[{id:'main-1-recording',title:'錄影',scenes:[],options:[{label:'請葉眠說說當時在場的人。',command:{type:'main',step:'recording',choice:'people'}}]}];
  const session={game,busy:false,syncRequired:false,send:vi.fn(),subscribe:()=>()=>{}};
  let clock=0;vi.spyOn(performance,'now').mockImplementation(()=>clock);
  const mounted=render(<V21StoryGame session={session}/>);
  const door=screen.getByRole('button',{name:'按住門板敲擊'});
  for(const held of [100,100,100,700]){
    await act(async()=>{fireEvent.pointerDown(door);clock+=held;fireEvent.pointerUp(door);clock+=200;});
  }
  expect(screen.getByText('牆的另一頭，也傳來了三短一長。有人在回應你。')).toBeTruthy();
  await click('略過');
  expect(screen.queryByRole('dialog',{name:'三短一長'})).toBeNull();
  expect(screen.getByRole('button',{name:'請葉眠說說當時在場的人。'})).toBeTruthy();
  mounted.unmount();
  render(<V21StoryGame session={session}/>);
  expect(screen.queryByRole('dialog',{name:'三短一長'})).toBeNull();
});

it('新遊戲先播放序章旁白，點一下補完整句、再點下一句，看完後不再出現，選單可以重看',async()=>{
  const game=view(0);
  const session={game,busy:false,syncRequired:false,send:vi.fn(),subscribe:()=>()=>{}};
  const mounted=render(<V21StoryGame session={session}/>);
  const prologue=()=>screen.queryByRole('dialog',{name:'序章：植心溫室的世界'});
  expect(prologue()).toBeTruthy();
  expect(screen.getByText('沒有人知道，第一株是從哪裡長出來的。',{selector:'.v21-prologue-sr'})).toBeTruthy();
  expect(screen.queryByText(/怎麼玩|行動點/)).toBeNull();
  await act(async()=>fireEvent.click(prologue()));
  await act(async()=>fireEvent.click(prologue()));
  expect(screen.getByText('只知道，當一個人的心痛到承受不住，身體會替它長出枝葉。',{selector:'.v21-prologue-sr'})).toBeTruthy();
  for(let i=0;i<40&&prologue();i++)await act(async()=>fireEvent.click(prologue()));
  expect(prologue()).toBeNull();
  mounted.unmount();
  render(<V21StoryGame session={session}/>);
  expect(prologue()).toBeNull();
  await click('選單');await click('重看序章');
  expect(prologue()).toBeTruthy();
  await click('略過開場');
  expect(prologue()).toBeNull();
});
it('已經開始的局不會播放序章',()=>{
  const session={game:view(3),busy:false,syncRequired:false,send:vi.fn(),subscribe:()=>()=>{}};
  render(<V21StoryGame session={session}/>);
  expect(screen.queryByRole('dialog',{name:'序章：植心溫室的世界'})).toBeNull();
});

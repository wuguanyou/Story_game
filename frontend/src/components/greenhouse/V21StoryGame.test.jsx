import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import App from '../../App.jsx';
import V21StoryGame from './V21StoryGame.jsx';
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
afterEach(()=>{cleanup();localStorage.clear();vi.unstubAllGlobals();});
it('首頁預設進入七天 API，舊 21 天存檔不當作七天續玩',async()=>{
  localStorage.setItem('greenhouse-v2-last-game-id','old-21');
  const fetch=vi.fn(async()=>json(view(),201));vi.stubGlobal('fetch',fetch);
  render(<App/>);
  expect(screen.getByRole('button',{name:'繼續遊戲'}).disabled).toBe(true);
  await click('開始遊戲');await click(/進入 2.1 七天版/);await click('開始七天療程');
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
  await click('確認演出，繼續');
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
  expect(screen.getByText('人格：ISFJ')).toBeTruthy();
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

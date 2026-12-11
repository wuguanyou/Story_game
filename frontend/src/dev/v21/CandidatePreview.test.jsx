import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import CandidatePreview from './CandidatePreview.jsx';
import { createCandidateClient, createCandidateSession } from '../../api/v21GameApi.js';

const main = { type:'main', step:'daily', choice:'next' };
const action = { type:'action', patient:'A', action:'coPlan', choice:'default' };
const scene={id:'test',name:'合成場景',assetStatus:'pending',background:null,lines:[{speaker:{name:'測試'},text:'合成演出',portrait:null}]};
function view(revision=0,phase='main',overrides={}) {
  const commands=phase==='main'?[main]:phase==='care'?[action,{type:'advance'}]:[];
  return {
    id:'candidate-1',schemaVersion:'2.1-candidate',profile:'synthetic',revision,
    state:{day:1,ap:phase==='main'||revision<2?5:4,phase,
      patients:Object.fromEntries(['A','B','C'].map(id=>[id,{H:40,T:40,R:40}])),
      cores:{K1:false,K2:false,K3:false},ending:phase==='finished'?'normal':null,
      personality:{scores:{E:0,I:0,S:0,N:0,T:0,F:0,J:0,P:0},result:phase==='finished'?{type:'ISFJ'}:null}},
    availableCommands:commands,
    story:{source:'synthetic',events:phase==='finished'?[]:[{id:phase==='main'?'main-1-daily':'action-A-coPlan',title:'主線',scenes:[],options:[{label:phase==='main'?'繼續主線':'確認行動',command:phase==='main'?main:action}]}],presentations:[],ending:null},
    ...overrides
  };
}
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function setup(...replies) {
  const fetch=vi.fn(async(..._args)=>{const next=replies.shift();if(next instanceof Error)throw next;return next;});
  const client=createCandidateClient({fetch});
  const session=createCandidateSession({client,retries:0,newCommandId:()=> 'test-command',sleep:async()=>{}});
  return {fetch,session,render:()=>render(<CandidatePreview session={session}/>)};
}
async function click(name){await act(async()=>{fireEvent.click(screen.getByRole('button',{name}));});}
afterEach(()=>{cleanup();localStorage.clear();});

describe('2.1 candidate local preview',()=>{
  it('refuses legacy schema and unlisted story options',async()=>{
    const invalid=view(0);invalid.story.events[0].options[0].command=action;
    const {session}=setup(response({...view(),schemaVersion:'2.0'},201),response(invalid,201));
    await expect(session.start()).rejects.toMatchObject({code:'invalid_response'});
    await expect(session.start()).rejects.toMatchObject({code:'invalid_response'});
    expect(session.game).toBeNull();
  });
  it('renders story choices, blocks until after-scene acknowledged, and restores progress after reload',async()=>{
    const care=view(1,'care');
    care.story.presentations=[{revision:1,commandId:'test-command',scenes:[scene]}];
    const {session,fetch,render:mount}=setup(response(view(),201),response(care),response(care));
    const mounted=mount();
    await click('建立新局');
    expect(screen.getByTestId('candidate-ap').textContent).toBe('AP 5');
    await click('繼續主線');
    expect(screen.getByText('合成演出',{exact:false})).toBeTruthy();
    expect(screen.queryByRole('button',{name:'確認行動'})).toBeNull();
    await click('確認演出，繼續');
    expect(screen.getByRole('button',{name:'確認行動'})).toBeTruthy();
    expect(fetch.mock.calls[1][0]).toBe('/api/v21/games/candidate-1/commands');
    mounted.unmount();
    const reloaded=createCandidateSession({client:createCandidateClient({fetch}),retries:0});
    render(<CandidatePreview session={reloaded}/>);
    expect(screen.getByRole('textbox',{name:'遊戲 ID'}).value).toBe('candidate-1');
    await click('讀取進度');
    expect(screen.queryByRole('button',{name:'確認演出，繼續'})).toBeNull();
    expect(screen.getByRole('button',{name:'確認行動'})).toBeTruthy();
  });
  it('locks after uncertain command until successful sync and renders ending',async()=>{
    const done=view(2,'finished');
    const {session,fetch,render:mount}=setup(response(view(),201),new Error('offline'),response(view()),response(done));
    mount();
    await click('建立新局');
    await click('繼續主線');
    expect(screen.getByRole('button',{name:'繼續主線'}).disabled).toBe(true);
    expect(session.syncRequired).toBe(true);
    await click('同步後端');
    expect(screen.getByRole('button',{name:'繼續主線'}).disabled).toBe(false);
    await click('同步後端');
    expect(screen.getByRole('heading',{name:'無菌溫室'})).toBeTruthy();
    expect(screen.getByText('人格：ISFJ')).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import express from 'express';
import {compileBundle} from './V21Bundle.js';
import {createCandidateEngine,type CandidateState,type CandidateCommand} from './V21CandidateEngine.js';
import {compileStory} from './V21Story.js';
import {candidateRoutes} from './V21CandidateRoutes.js';
const bundle=JSON.parse(readFileSync(new URL('../../stories/v21-import-20261217.json',import.meta.url),'utf8'));
const options=compileBundle(bundle);
const finishMain=(engine:ReturnType<typeof createCandidateEngine>,input:CandidateState)=>{
  let state=input;
  while(state.phase==='main')state=engine.apply(state,engine.candidates(state).find(c=>c.type==='main')!);
  return state;
};
test('classmate source: all 21 scenes, original spoken dialogue and three endings are imported',()=>{
  const source=JSON.parse(readFileSync(new URL('../../stories/sources/v21-seven-day-main-20261217.json',import.meta.url),'utf8'));
  assert.equal(source.scenes.length,21);
  const imported=new Set(bundle.story.scenes.flatMap((s:any)=>s.lines.map((l:any)=>l.text)));
  for(const scene of source.scenes)for(const line of scene['角色台詞'].matchAll(/：「([^」]*)」/g))assert.ok(imported.has(line[1]),`Missing original line: ${line[1]}`);
  assert.equal(bundle.story.events.filter((e:any)=>e.dialogueStatus==='ready').length,22);
  assert.equal(bundle.story.events.filter((e:any)=>e.dialogueStatus==='pending').length,15);
  assert.deepEqual(Object.values(bundle.story.endings).map((e:any)=>e.title),['共生之花','無菌溫室','枯萎殆盡']);
  assert.ok(Object.values(bundle.story.endings).every((e:any)=>e.dialogueStatus==='ready'));
});
test('imported main story: no AP cost or automatic core grants; both authored core options cost 1 AP and succeed once',()=>{
  for(const [day,core]of [[2,'K1'],[3,'K2'],[4,'K3']]as const)for(const choice of ['first','second']){
    const engine=createCandidateEngine(options.rules);let state=engine.create();
    for(let d=1;d<=day;d++){
      const ap=state.ap;state=finishMain(engine,state);assert.equal(state.ap,ap);
      assert.deepEqual(state.cores,{K1:false,K2:false,K3:false});
      if(d<day)state=engine.apply(state,{type:'advance'});
    }
    const done=engine.apply(state,{type:'core',core,choice});
    assert.equal(done.ap,state.ap-1);assert.equal(done.cores[core],true);
    assert.throws(()=>engine.apply(done,{type:'core',core,choice}),/已完成/);
  }
  const initial=createCandidateEngine(options.rules).create();
  assert.equal(initial.phase,'main');assert.equal(initial.ap,5);
});
test('imported seven-day script: three candidate endings remain reachable and Day 6 is ordered with no AP',()=>{
  for(const target of ['good','normal','bad']){
    const engine=createCandidateEngine(options.rules);let state=engine.create();
    for(let day=1;day<=7;day++){
      assert.equal(state.ap,day===6?0:5);state=finishMain(engine,state);
      if(day===6){
        for(const patient of ['A','B','C']as const)state=engine.apply(state,{type:'rescue',patient,choice:target==='good'?'special':'ordinary'});
        state=engine.apply(state,{type:'mother',plan:'shutdown'});
      }else{
        if(target==='bad')for(let i=0;i<5;i++)state=engine.apply(state,{type:'action',patient:'A',action:'forcedPruning',choice:'default'});
        else for(const patient of ['A','B','C']as const)state=engine.apply(state,{type:'action',patient,action:'coPlan',choice:'default'});
        const core=({2:'K1',3:'K2',4:'K3'}as const)[day as 2|3|4];
        if(target==='good'&&core)state=engine.apply(state,{type:'core',core,choice:'second'});
      }
      if(day<7)state=engine.apply(state,{type:'advance'});
    }
    state=engine.apply(state,{type:'submit'},options.endings);
    assert.equal(state.ending,target);assert.equal(state.phase,'finished');
    assert.throws(()=>engine.apply(state,{type:'advance'}),/已結束/);
  }
});
test('presentation UI actions reject unknown commands and misplaced settlement hints',()=>{
  for(const [eventId,action]of [['core-K1','status'],['main-1-arrival','endDay'],['main-7-lastCare','endDay'],['main-5-lastShift','submitReport'],['main-7-lastCare','unknown']]){
    const changed=structuredClone(bundle);
    Object.values(changed.story.events.find((e:any)=>e.id===eventId).choices).forEach((c:any)=>c.uiAction=action);
    assert.throws(()=>compileBundle(changed),/畫面操作|結算操作/);
  }
  assert.equal(compileStory(options.story,options.rules).source,'classmate-seven-day-main-20261217');
});
test('HTTP: authored status presentation survives refresh and command replay without extra AP or scoring',async()=>{
  const app=express();app.use(express.json());app.use('/games',candidateRoutes(options));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  const address=server.address();assert(address&&typeof address!=='string');const base=`http://127.0.0.1:${address.port}/games`;
  try{
    let game=await(await fetch(base,{method:'POST'})).json();let envelope:any;
    while(game.state.phase==='main'){
      const command=game.availableCommands.find((c:CandidateCommand)=>c.type==='main'&&(c.step!=='doors'||c.choice==='status'));
      envelope={revision:game.revision,commandId:'source-'+game.revision,command};
      const reply=await fetch(`${base}/${game.id}/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope)});
      assert.equal(reply.status,200);game=await reply.json();
    }
    const last=game.story.presentations.at(-1);assert.equal(last.uiAction,'status');assert.equal(last.day,1);assert.equal(game.state.ap,5);
    assert.ok(Object.values(game.state.personality.scores).every(score=>score===0));
    const refreshed=await(await fetch(`${base}/${game.id}`)).json();assert.deepEqual(refreshed.story.presentations,game.story.presentations);
    const replay=await(await fetch(`${base}/${game.id}/commands`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(envelope)})).json();
    assert.equal(replay.replayed,true);assert.equal(replay.revision,game.revision);assert.deepEqual(replay.story.presentations,game.story.presentations);
  }finally{server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});

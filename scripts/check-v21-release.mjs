// Run against the built Express app locally, or set V21_RELEASE_URL for the deployed app.
// Browser tooling stays outside application dependencies, as in check-v21-browser.mjs.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require(join(resolve(process.env.V21_BROWSER_DEPS??'output/browser-deps'),'node_modules','playwright-core'));
const output=resolve(process.env.V21_RELEASE_OUTPUT??'output/v21-release');
await mkdir(output,{recursive:true});
const base=process.env.V21_RELEASE_URL??'http://127.0.0.1:38125';
// Opt-in full interaction check: keep the ordinary three-route smoke test fast.
const interactive=process.env.V21_RELEASE_MINIGAMES==='1';
let server;
if(!process.env.V21_RELEASE_URL){
  server=spawn(process.execPath,['--import','tsx','src/server.js'],{cwd:fileURLToPath(new URL('../backend/',import.meta.url)),env:{...process.env,PORT:'38125',V21_BUNDLE_FILE:'stories/v21-demo.json',V2_CANDIDATE_PROFILE:'',V2_STORY_FILE:'',GAME_STORY_FILE:'',ENABLE_GAME_DEMO:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
  process.on('exit',()=>server.kill());
  await new Promise((done,fail)=>{const timer=setTimeout(()=>fail(Error('Server startup timeout')),20000);server.stdout.on('data',data=>{if(String(data).includes('Server listening')){clearTimeout(timer);done();}});server.on('exit',code=>{clearTimeout(timer);fail(Error('Server exited: '+code));});server.stderr.on('data',data=>process.stderr.write(data));});
}
let browser;
try {
  console.log('V21_RELEASE_START',base);
  const version=await(await fetch(base+'/api/version',{signal:AbortSignal.timeout(15000)})).json();
  assert.equal(version.version,'2.1');assert.equal(version.days,7);
  console.log('V21_RELEASE_VERSION',version);
  browser=await chromium.launch({executablePath:process.env.V21_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  console.log('V21_RELEASE_BROWSER_READY');
  for(const target of interactive?['normal']:['good','normal','bad']){
    const mobile=target==='normal';
    const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900}});
    await context.addInitScript(skipMinigames=>localStorage.setItem('greenhouse-ui-settings-v1',JSON.stringify({textSize:'standard',reducedMotion:true,skipMinigames})),!interactive);
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',dialog=>dialog.accept());
    const button=name=>page.getByRole('button',{name,exact:true});
    const options=name=>page.locator('.v21-options, .v21-schedule').getByRole('button',{name,exact:true});
    let sentCommands=0;
    const testedCareGames=new Set();
    page.on('request',request=>{if(request.url().endsWith('/commands')&&request.method()==='POST')sentCommands++;});
    const isGame=r=>r.url().includes('/api/v21/games');
    const isCommand=r=>isGame(r)&&r.url().endsWith('/commands')&&r.request().method()==='POST';
    async function readView(response) {
      if (!process.env.V21_RELEASE_URL) return response.json();
      // Remote Chrome may discard HTTP/2 response bodies. Read the same isolated
      // session through Node's HTTP client after verifying the browser POST status.
      let url=response.url().replace(/\/commands$/,'');
      if(url.endsWith('/games')){
        await page.waitForFunction(()=>localStorage.getItem('greenhouse-v21-last-game-id'));
        url+='/'+await page.evaluate(()=>localStorage.getItem('greenhouse-v21-last-game-id'));
      }
      const result=await fetch(url,{signal:AbortSignal.timeout(15000)});
      assert.equal(result.status,200);
      return result.json();
    }
    async function command(name,match){
      const [r]=await Promise.all([page.waitForResponse(isCommand),options(name).click()]);
      assert.equal(r.status(),200);const next=await readView(r);assert.ok(match(next),JSON.stringify(next.state));
      await page.getByTestId('v21-day').filter({hasText:String(next.state.day)}).waitFor();
      await page.getByTestId('v21-ap').filter({hasText:new RegExp('^AP\\s*'+next.state.ap+'$')}).waitFor();
      await page.waitForFunction(()=>!document.querySelector('.v21-options button:disabled'));
      return next;
    }
    async function title(){await button('拉動吊燈開關，點亮溫室').click();}
    async function reload(view){
      const savedLocation=await page.evaluate(id=>JSON.parse(localStorage.getItem('greenhouse-v21-location-'+id)||'null'),view.id);
      await page.reload();await title();
      const [r]=await Promise.all([page.waitForResponse(r=>isGame(r)&&r.request().method()==='GET'),button('繼續遊戲').click()]);
      assert.equal(r.status(),200);const next=await readView(r);assert.equal(next.id,view.id);assert.equal(next.revision,view.revision);assert.deepEqual(next.state,view.state);
      // The response can arrive before React restores the saved room. Wait for
      // the restored view before deciding whether to click "return to corridor".
      await page.getByTestId('v21-day').waitFor();
      if(next.state.phase==='care'){
        if(savedLocation?.room)await page.getByRole('heading',{name:({A:'沈霧病房',B:'夏藤病房',C:'赤野病房'})[savedLocation.room],exact:true}).waitFor();
        else await page.getByRole('region',{name:'可探索走廊'}).waitFor();
      }
      return next;
    }
    async function enterRoom(patient){
      const name=({A:'沈霧病房',B:'夏藤病房',C:'赤野病房',device:'設備室'})[patient];
      if(await page.getByRole('heading',{name,exact:true}).count())return;
      const before=sentCommands;
      if(await button('返回走廊').count())await button('返回走廊').click();
      if(!await button('進入'+name).count())await button(['C','device'].includes(patient)?'前往東側走廊':'返回西側走廊').click();
      await button('進入'+name).click();
      await page.getByRole('heading',{name,exact:true}).waitFor();
      assert.equal(sentCommands,before,'Walking must never send a game command or spend AP');
    }
    async function returnToCorridor(){if(await button('返回走廊').count())await button('返回走廊').click();}
    async function dialogue(){
      for(let i=0;i<100&&await options('繼續對話').count();i++)await options('繼續對話').click();
    }
    async function presentations(){
      for(let i=0;i<150&&await page.getByRole('region',{name:'待播放演出'}).count();i++){
        if(await options('下一段').count())await options('下一段').click();
        else if(await options('查看病歷').count()){
          await options('查看病歷').click();await button('關閉視窗').click();
        }else await options('繼續').click();
      }
      assert.equal(await page.getByRole('region',{name:'待播放演出'}).count(),0);
      // Rescue completion changes the accessible room. React normalizes the old
      // room after acknowledging the presentation; wait before querying doors.
      if(['rescue','mother','crisisComplete'].includes(view.state.phase))await page.getByRole('region',{name:'可探索走廊'}).waitFor();
    }
    async function eventCommand(predicate,match){
      await dialogue();
      const option=view.story.events.flatMap(event=>event.options).find(option=>predicate(option.command));
      assert.ok(option,'Expected authored command option');
      if(interactive&&option.command.type==='main'&&['recording','vent'].includes(option.command.step)){
        const puzzle=page.getByRole('dialog',{name:'三短一長'});
        await puzzle.waitFor();
        const before=sentCommands;
        if(option.command.step==='recording'){
          const door=puzzle.getByRole('button',{name:'按住門板敲擊'});
          await door.focus();
          for(const held of [80,80,80,650]){
            await page.keyboard.down('Space');await page.waitForTimeout(held);await page.keyboard.up('Space');
          }
          await puzzle.getByText('牆的另一頭，也傳來了三短一長。有人在回應你。',{exact:true}).waitFor();
        }else await puzzle.getByRole('button',{name:'略過',exact:true}).click();
        await puzzle.waitFor({state:'hidden'});
        assert.equal(sentCommands,before,'Knock game must not submit a story choice');
      }
      view=await command(option.label,match);
      await presentations();
    }
    async function action(patient,id){
      await enterRoom(patient);
      const name=({coPlan:'共同制定療程',forcedPruning:'強制修剪',gentleCompanion:'溫柔陪伴'})[id];
      const ap=view.state.ap;
      if(interactive&&view.state.day===1&&id!=='coPlan'&&!testedCareGames.has(id)){
        const before=sentCommands,revision=view.revision,previous=view.state.patients[patient];
        const modal=page.getByRole('dialog',{name:new RegExp('^'+name)});
        await options(name).click();await modal.waitFor();
        assert.equal(sentCommands,before,'Opening a minigame must not spend AP');
        const response=page.waitForResponse(isCommand,{timeout:35000});
        if(id==='forcedPruning'){
          for(let i=1;i<=4;i++){
            await modal.getByRole('button',{name:`失控枝條 ${i}`,exact:true}).focus();
            await page.keyboard.press('Enter');
          }
        }else await modal.getByRole('button',{name:'略過',exact:true}).click();
        const r=await response;assert.equal(r.status(),200);view=await readView(r);
        await modal.waitFor({state:'hidden'});
        assert.equal(sentCommands,before+1);assert.equal(view.revision,revision+1);assert.equal(view.state.ap,ap-1);
        await page.getByTestId('v21-ap').filter({hasText:new RegExp('^AP\\s*'+view.state.ap+'$')}).waitFor();
        const deltas=id==='forcedPruning'?{H:18,T:-12,R:8}:{H:2,T:10,R:-5};
        for(const key of ['H','T','R'])assert.equal(view.state.patients[patient][key],Math.max(0,Math.min(100,previous[key]+deltas[key])));
        testedCareGames.add(id);
        console.log('V21_MINIGAME_INTEGRATION_PASS',id,view.revision,view.state.ap);
      }else view=await command(name,next=>next.state.ap===ap-1);
      // Care actions now play authored after-action dialogue.
      await presentations();
    }
    let view;
    try {
      await page.goto(base);await title();await button('開始遊戲').click();
      const [created]=await Promise.all([page.waitForResponse(r=>isGame(r)&&r.url().endsWith('/games')&&r.request().method()==='POST'),button('開始七天療程').click()]);
      assert.equal(created.status(),201);view=await readView(created);assert.equal(view.schemaVersion,'2.1-candidate');
      // New games open with the prologue; check it once, then skip it.
      await page.getByRole('dialog',{name:'序章：植心溫室的世界'}).waitFor();await button('略過開場').click();
      assert.equal(view.story.source,'classmate-seven-day-main-20261217-expanded');
      await page.getByRole('region',{name:'當日劇情'}).waitFor();
      await page.screenshot({path:join(output,target+'-opening-dialogue.png')});
      for(let day=1;day<=7;day++){
        assert.equal(view.state.day,day);assert.equal(view.state.ap,day===6?0:5);
        while(view.state.phase==='main'){
          const ap=view.state.ap;
          await eventCommand(c=>c.type==='main'&&!(c.step==='lastShift'&&c.choice==='endDay')&&!(c.step==='lastCare'&&c.choice==='submit')&&(c.step!=='doors'||c.choice===(target==='good'?'status':'events')),next=>next.state.ap===ap);
        }
        if(day===1){
          if(target==='good')view=await reload(view);
          await page.getByRole('region',{name:'可探索走廊'}).waitFor();
          await page.screenshot({path:join(output,target+'-corridor-west.png')});
          await button('前往東側走廊').click();
          await page.screenshot({path:join(output,target+'-corridor-east.png')});
        }
        if(day===6){
          for(const patient of ['A','B','C']) {await enterRoom(patient);await eventCommand(c=>c.type==='rescue'&&c.patient===patient&&c.choice===(target==='good'?'special':'ordinary'),next=>next.state.rescues.includes(patient));}
          await enterRoom('device');
          await page.screenshot({path:join(output,target+'-device.png')});
          await eventCommand(c=>c.type==='mother'&&c.plan==='shutdown',next=>next.state.phase==='crisisComplete');
          assert.equal(view.state.ap,0);
          await page.screenshot({path:join(output,target+'-day6.png')});
        } else if(target==='bad'){
          for(let i=0;i<5;i++)await action('A','forcedPruning');
        } else {
          if(interactive&&day===1){
            await action('A','forcedPruning');view=await reload(view);
            await action('A','forcedPruning');await action('A','gentleCompanion');
          }
          for(const patient of interactive&&day===1?['B','C']:['A','B','C'])await action(patient,'coPlan');
          const core=({2:'K1',3:'K2',4:'K3'})[day];
          if(target==='good'&&core){
            const patient=({K1:'A',K2:'B',K3:'C'})[core];
            await enterRoom(patient);
            await options(({K1:'沈霧的日記',K2:'夏藤的獨處練習',K3:'赤野的道別信'})[core]).click();
            await eventCommand(c=>c.type==='core'&&c.core===core&&c.choice==='second',next=>next.state.cores[core]===true);
          }
        }
        if(day===1){
          await page.screenshot({path:join(output,target+'-day1.png')});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
          if(target==='good'||interactive)view=await reload(view);
        }
        if(day<7){await returnToCorridor();view=await command('結束今日，進入下一天',next=>next.state.day===day+1);}
      }
      await returnToCorridor();
      view=await command('提交七天最終評估',next=>next.state.phase==='finished'&&next.state.ending===target);
      await page.locator(
  `img.vn-background[src$="ending-${target}.png"]`
).waitFor({ state: 'visible' });

await page.waitForFunction(() => {
  const img = document.querySelector('img.vn-background');
  return img?.complete && img.naturalWidth > 0;
});

await page.screenshot({
  path: join(output, target + '-cg.png')
});
      await presentations();
      await page.getByRole('heading',{name:({good:'共生之花',normal:'無菌溫室',bad:'枯萎殆盡'})[target],exact:true}).waitFor();
      assert.equal(view.availableCommands.length,0);assert.deepEqual(errors,[]);
      await page.screenshot({path:join(output,target+'-ending.png')});
      console.log('V21_RELEASE_PASS',JSON.stringify({base,target,day:view.state.day,revision:view.revision,mobile,personality:view.state.personality.result.type}));
    } catch(e){await page.screenshot({path:join(output,target+'-failure.png')}).catch(()=>{});console.error(await page.locator('body').innerText());throw e;}
    finally{await context.close();}
  }
} finally {await browser?.close();server?.kill();}

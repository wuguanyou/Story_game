// Focused art/interaction check; browser tooling remains outside app dependencies.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {mkdir} from 'node:fs/promises';
import {basename,join,resolve} from 'node:path';
const require=createRequire(import.meta.url);
const {build}=require('esbuild');
const {chromium}=require(join(resolve(process.env.V21_BROWSER_DEPS??'output/browser-deps'),'node_modules/playwright-core'));
const output=resolve(process.env.V21_PRUNE_OUTPUT??'output/pruning-art');
await mkdir(output,{recursive:true});
const bundled=await build({stdin:{contents:`
 import React from 'react'; import {createRoot} from 'react-dom/client';
 import {PruneGame,VINES,bezier} from './src/components/greenhouse/V21PruneGame.jsx';
 import {MinigameFrame} from './src/components/greenhouse/V21Minigames.jsx';
 import './src/styles.css'; import './src/components/greenhouse/styles/v2-story-game.css';
 import './src/components/greenhouse/styles/v21-story-game.css';
 window.pruneResults=[];window.prunePoints=VINES.map(v=>bezier(v.points,.7));
 createRoot(document.getElementById('root')).render(React.createElement('div',{className:'greenhouse-app reduce-motion'},
 React.createElement(MinigameFrame,{title:'強制修剪 · 沈霧',intro:'按住並拖曳剪刀，劃過發黑的枯枝；小心別剪到粉色的花苞。',onSkip:()=>window.pruneResults.push('skip')},
 React.createElement(PruneGame,{name:'沈霧',onDone:r=>window.pruneResults.push(r)}))));`,
 resolveDir:resolve('frontend'),loader:'jsx',sourcefile:'prune-browser-check.jsx'},jsx:'automatic',bundle:true,write:false,
 outfile:join(output,'preview.js'),define:{'process.env.NODE_ENV':'"production"'},external:['/assets/*'],logLevel:'silent'});
const files=new Map(bundled.outputFiles.map(file=>['/'+basename(file.path),file.contents]));
const html='<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/preview.css"><div id="root"></div><script src="/preview.js"></script></html>';
const server=createServer((req,res)=>{if(req.url==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);}else if(files.has(req.url)){res.setHeader('Content-Type',req.url.endsWith('.css')?'text/css':'application/javascript');res.end(files.get(req.url));}else{res.statusCode=404;res.end();}});
server.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.V21_CHROME??'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 for(const mobile of [false,true]){
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:900},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // External fonts are optional; keep this check offline and deterministic.
  await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
  await page.goto(base);await page.getByRole('button',{name:'失控枝條 1',exact:true}).waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');
  assert.ok(await page.getByRole('button',{name:'略過',exact:true}).isVisible());
  await page.screenshot({path:join(output,mobile?'mobile.png':'desktop.png')});
  for(const [x,y]of await page.evaluate(()=>window.prunePoints)){
   const [a,b]=await page.locator('svg.v21-prune2').evaluate((svg,{x,y})=>[-25,25].map(offset=>{const p=svg.createSVGPoint();p.x=x;p.y=y+offset;const q=p.matrixTransform(svg.getScreenCTM());return{x:q.x,y:q.y};}),{x,y});
   if(mobile){const cdp=await context.newCDPSession(page);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[b]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();}
   else{await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:8});await page.mouse.up();}
  }
  await page.waitForFunction(()=>window.pruneResults.includes('clean'));
  assert.equal(await page.getByRole('button',{name:/失控枝條/}).count(),0);
  await page.reload();await page.getByRole('button',{name:'失控枝條 1',exact:true}).focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-label')),'失控枝條 2');
  for(const name of ['花苞 1','花苞 2','失控枝條 1','失控枝條 2','失控枝條 3','失控枝條 4']){await page.getByRole('button',{name,exact:true}).focus();await page.keyboard.press('Enter');}
  await page.waitForFunction(()=>window.pruneResults.includes('rough'));
  assert.deepEqual(await page.evaluate(()=>window.pruneResults),['rough']);
  await page.getByRole('button',{name:'略過',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.pruneResults),['rough','skip']);
  assert.deepEqual(errors,[]);console.log('V21_PRUNE_BROWSER_PASS',mobile?'390px touch, keyboard and skip':'desktop drag, keyboard and skip');await context.close();
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}

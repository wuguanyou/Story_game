// Deterministic import of the classmate-provided DOCX text. No generated dialogue.
import {readFile,writeFile} from 'node:fs/promises';
import {compileBundle,expectedMappingKeys} from '../backend/src/v21/V21Bundle.ts';
import {createStoryTemplate} from '../backend/src/v21/V21Story.ts';
const fields=['場景名稱／地點','劇情內容','登場角色','角色台詞','玩家選項','選擇後台詞與演出'];
const recorded=JSON.parse(await readFile(process.argv[2]??'backend/stories/sources/v21-seven-day-main-20261217.json','utf8'));
const source=recorded.scenes;
if(source.length!==21||source.some(s=>fields.some(f=>!s[f]||s[f].includes('［請填寫］'))))throw Error('Incomplete source document');
const get=(day,scene)=>source.find(s=>s.day===day&&s.scene===scene);
const bundle=JSON.parse(await readFile('backend/stories/v21-demo.json','utf8'));
const choices=(...ids)=>Object.fromEntries(ids.map(id=>[id,{effects:{}}]));
bundle.rules.mainSteps={
  1:[{id:'arrival',choices:choices('next')},{id:'recording',choices:choices('people','timeline')},{id:'doors',choices:choices('events','status')}],
  2:[{id:'boundary',choices:choices('next')},{id:'knock',choices:choices('next')}],
  3:[{id:'labels',choices:choices('next')},{id:'vent',choices:choices('next')}],
  4:[{id:'photo',choices:choices('next')},{id:'echo',choices:choices('next')}],
  5:[{id:'record',choices:choices('reason','device')},{id:'p000',choices:choices('past','evacuation')},{id:'lastShift',choices:choices('events','endDay')}],
  6:[{id:'daily',choices:choices('next')}],
  7:[{id:'rounds',choices:choices('status','briefing')},{id:'lastCare',choices:choices('events','submit')}],
};
for(const core of ['K1','K2','K3'])bundle.rules.coreChoices[core]={
  first:{cost:1,grantsCore:true,effects:{},countsAsVisit:true},
  second:{cost:1,grantsCore:true,effects:{},countsAsVisit:true},
};
// The document explicitly leaves treatment scores, MBTI scoring and thresholds open.
// Preserve existing synthetic H/T/R/endings; every new choice is explicitly unscored.
bundle.personality.mapping=Object.fromEntries(expectedMappingKeys(bundle.rules).map(key=>[key,null]));
bundle.story=createStoryTemplate(bundle.rules);
const story=bundle.story;story.source='classmate-seven-day-main-20261217';
const speakerIds={'旁白':'narrator','林序':'linXu','葉眠':'yeMian','白衡':'baiHeng','沈霧':'A','夏藤':'B','赤野':'C','錄影聲':'recording','舊錄音（童聲）':'youngLinXu','沈霧（門後）':'ADoor','沈霧（門內）':'AInside','葉眠（廣播）':'yeMianBroadcast'};
story.speakers=Object.entries(speakerIds).map(([name,id])=>({id,name}));
story.assets=[...['A','B','C'].map(id=>({id:id+'Portrait',kind:'portrait',path:`/assets/characters/${id}-i.PNG`})),...['corridor-main','room-a','room-b','room-c','room-device'].map(id=>({id,kind:'background',path:`/assets/backgrounds/${id}.png`}))];
const background=location=>/A101/.test(location)?'room-a':/B102/.test(location)?'room-b':/C103/.test(location)?'room-c':/地下研究室/.test(location)?'room-device':/走廊/.test(location)?'corridor-main':null;
function line(name,text){const speaker=speakerIds[name];if(!speaker)throw Error('Unknown speaker '+name);return{speaker,text,portrait:({沈霧:'APortrait','沈霧（門後）':'APortrait','沈霧（門內）':'APortrait',夏藤:'BPortrait',赤野:'CPortrait'})[name]??null,audio:null};}
function dialogue(text){const rows=[];for(const m of text.matchAll(/([^：「」\n]+)：「([^」]*)」/g))rows.push(line(m[1].trim(),m[2]));if(!rows.length)throw Error('No dialogue: '+text);return rows;}
function scene(id,name,lines,bg=null){story.scenes.push({id,name,assetStatus:'pending',background:bg,audio:[],lines});return id;}
const narration=text=>line('旁白',text);
function before(id,d,s,narrative){const row=get(d,s);return scene(id,row['場景名稱／地點'],[...(narrative?[narration(narrative)]:[]),...dialogue(row['角色台詞'])],background(row['場景名稱／地點']));}
function after(id,d,s,rows){return [scene(id,get(d,s)['場景名稱／地點'],rows,background(get(d,s)['場景名稱／地點']))];}
function event(id,d,s,scenes,options,title){const e=story.events.find(e=>e.id===id);if(!e)throw Error('Missing event '+id);e.title=title??get(d,s)['場景名稱／地點'];e.dialogueStatus='ready';e.scenes=scenes;e.choices=Object.fromEntries(Object.entries(options).map(([choice,value])=>[choice,{label:value.label,afterScenes:value.after??[],...(value.uiAction?{uiAction:value.uiAction}:{})}]));}
event('main-1-arrival',1,1,[before('d1s1',1,1,get(1,1)['劇情內容'])],{next:{label:'繼續',after:after('d1s1After',1,1,[narration(get(1,1)['選擇後台詞與演出'])])}});
event('main-1-recording',1,2,[before('d1s2',1,2,get(1,2)['劇情內容'])],{
  people:{label:'請葉眠說說當時在場的人。',after:after('d1s2People',1,2,[narration('葉眠指出顧岑在場。')])},
  timeline:{label:'倒回去核對警報和畫面中斷的時間。',after:after('d1s2Timeline',1,2,[narration('林序發現警報早於斷訊。')])},
});
const doorLines=dialogue(get(1,3)['角色台詞']);
event('main-1-doors',1,3,doorLines.map((l,i)=>scene('d1s3'+['A','B','C'][i],['A101','B102','C103'][i],[...(i===0?[narration(get(1,3)['劇情內容'])]:[]),l],['room-a','room-b','room-c'][i])),{
  events:{label:'現在開啟事件選擇。'},status:{label:'先查看三人的狀態，再開啟事件選擇。',uiAction:'status'},
});
event('main-2-boundary',2,1,[before('d2s1',2,1,'沈霧的日記被通風掀掉幾頁。他不是怕被問，而是怕別人沒問過就替他決定。')],{next:{label:'繼續',after:after('d2s1After',2,1,[narration('沈霧親手把紙收回日記。')])}});
event('core-K1',2,2,[before('d2s2',2,2,'沈霧願意談日記裡的事：以前每個進房的人都覺得，有他的資料就等於了解他。')],{
  first:{label:'請沈霧自己翻一頁，只聽他想念的部分。',after:after('k1First',2,2,[narration('沈霧念完一句，自己把本子合上。'),line('沈霧','下次想知道，先問我。')])},
  second:{label:'合上日記，請他自己說一條希望被尊重的規則。',after:after('k1Second',2,2,[narration('他撕下一張空白便條。'),line('沈霧','寫『敲門後等我回答』。')])},
},'沈霧的日記');
event('main-2-knock',2,3,[before('d2s3',2,3,'葉眠照便條敲門，第一次沒有立刻把門推開。')],{next:{label:'回到事件選擇',after:after('d2s3After',2,3,[narration('鏡頭停在門把，沈霧自己從裡面開門。')])}});
event('main-3-labels',3,1,[before('d3s1',3,1,get(3,1)['劇情內容'])],{next:{label:'繼續',after:after('d3s1After',3,1,[narration('鏡頭帶到她攥住的第二塊牌子。')])}});
event('core-K2',3,2,[before('d3s2',3,2,get(3,2)['劇情內容'])],{
  first:{label:'林序到門外等；由夏藤自己替花盆寫標籤。',after:after('k2First',3,2,[narration('林序回來時，小牌子上寫著『等我認出你』。')])},
  second:{label:'林序留在房內，不給答案；由夏藤自己決定花盆放哪裡。',after:after('k2Second',3,2,[narration('夏藤把盆移離直曬處。'),line('夏藤','我先試一天。要是不好，我明天再換。')])},
},'夏藤的獨處練習');
event('main-3-vent',3,3,[before('d3s3',3,3,get(3,3)['劇情內容'])],{next:{label:'回到事件選擇',after:after('d3s3After',3,3,[narration('放大通風口。三短一長的聲響再次出現。')])}});
event('main-4-photo',4,1,[before('d4s1',4,1,get(4,1)['劇情內容'])],{next:{label:'繼續',after:after('d4s1After',4,1,[narration('赤野把照片翻回正面，第一次讓林序看見合照。')])}});
event('core-K3',4,2,[before('d4s2',4,2,get(4,2)['劇情內容'])],{
  first:{label:'請他寫一次兩人一起笑的事。',after:after('k3First',4,2,[line('赤野','妳上次買的那種爛雨傘，我還在用。')])},
  second:{label:'請他寫今天想對妹妹說、卻沒說出口的一句話。',after:after('k3Second',4,2,[line('赤野','今天我有去聽雨。妳不用等我一起難過。')])},
},'赤野的道別信');
event('main-4-echo',4,3,[before('d4s3',4,3,get(4,3)['劇情內容'])],{next:{label:'回到事件選擇'}});
event('main-5-record',5,1,[before('d5s1',5,1,get(5,1)['劇情內容'])],{
  reason:{label:'問葉眠為什麼現在才拿出紀錄。',after:after('d5s1Reason',5,1,[line('葉眠','我怕病房被封。但再不說，明天就有人要替我們承擔代價。')])},
  device:{label:'先問地下室的裝置現在是否仍在運轉。',after:after('d5s1Device',5,1,[line('葉眠','還在，今晚的讀數比事故當天更高。')])},
});
event('main-5-p000',5,2,[before('d5s2',5,2,get(5,2)['劇情內容'])],{
  past:{label:'追問當年為什麼沒讓林序知道。',after:after('d5s2Past',5,2,[narration('白衡避開他視線。'),line('白衡','我以為忘掉比較好。')])},
  evacuation:{label:'追問明天母株失控時誰先撤離。',after:after('d5s2Evacuation',5,2,[narration('白衡停頓後說。'),line('白衡','三個病房都在同一條線上。')])},
});
event('main-5-lastShift',5,3,[before('d5s3',5,3,'葉眠與林序把病房和研究室的救援順序談清楚。')],{
  events:{label:'回到事件池。'},endDay:{label:'確認結束 Day 5。',uiAction:'endDay',after:after('d5s3End',5,3,[narration('研究室警報亮紅。')])},
});
event('main-6-daily',6,1,[scene('d6Alarm','滿月危機',[narration('研究室警報亮紅。')],'corridor-main')],{next:{label:'開始救援'}});
const rescueAB=dialogue(get(6,1)['角色台詞']);
event('rescue-A',6,1,[scene('d6RescueA','第一間房／A101',rescueAB.slice(0,2),'room-a')],{
  ordinary:{label:'由林序指示撤離路線。',after:after('rescueAOrdinary',6,1,[narration('門外留出一條退路。')])},
  special:{label:'讓沈霧自己喊開始、停止，林序配合。',after:after('rescueASpecial',6,1,[narration('他喊了一聲『現在』，自己跨出門。')])},
},'第一間房／A101');
event('rescue-B',6,1,[scene('d6RescueB','第二間房／B102',rescueAB.slice(2),'room-b')],{
  ordinary:{label:'由林序示範最近出口。',after:[scene('rescueBOrdinary','第二間房／B102',[narration('她跟著林序離開溫室管線旁。')],'room-b')]},
  special:{label:'讓夏藤自己辨認並選定撤離方向。',after:[scene('rescueBSpecial','第二間房／B102',[narration('她指向走廊。'),line('夏藤','這次我自己走。')],'room-b')]},
},'第二間房／B102');
event('rescue-C',6,2,[before('d6RescueC',6,2,get(6,2)['劇情內容'])],{
  ordinary:{label:'先帶赤野離開，在安全處等候。',after:after('rescueCOrdinary',6,2,[narration('赤野在安全處攤開空著的手，林序陪他停一會。')])},
  special:{label:'讓赤野自己決定把信留下，或只帶走靠近手邊的一頁，再撤離。',after:after('rescueCSpecial',6,2,[narration('赤野望向信。'),line('赤野','我記得我寫了什麼。'),narration('他自己往外走。')])},
});
event('mother',6,3,[before('d6Mother',6,3,get(6,3)['劇情內容'])],{
  support:{label:'支持白衡繼續實驗，要求疏散後再穩定讀數。',after:after('motherSupport',6,3,[narration('裝置聲持續，監測值短暫平穩。')])},
  shutdown:{label:'關閉研究裝置，交由值班人員接手後續照護。',after:after('motherShutdown',6,3,[narration('燈熄滅一拍，葉眠帶人接手觀察。')])},
});
event('main-7-rounds',7,1,[before('d7s1',7,1,'林序確認三人的最新狀態。')],{
  status:{label:'先看病患狀態。',uiAction:'status'},
  briefing:{label:'先聽葉眠簡報再看狀態。',uiAction:'status',after:after('d7s1Briefing',7,1,[narration('葉眠簡述昨夜後續。')])},
});
event('main-7-lastCare',7,2,[before('d7s2',7,2,null)],{
  events:{label:'進入事件池，選擇照護。'},submit:{label:'確認結束 Day 7。',uiAction:'submitReport'},
});
const endingParts=get(7,3)['角色台詞'].split(/(共生之花|無菌溫室|枯萎殆盡)｜/).filter(Boolean);
const endingDirections={good:'三張標籤留在溫室，門開著。',normal:'簽好的考核表擺在空桌上。',bad:'警報蓋過三短一長，畫面切黑。'};
for(const [i,id]of ['good','normal','bad'].entries()){
  const title=endingParts[i*2],spoken=endingParts[i*2+1];
  story.endings[id]={title,dialogueStatus:'ready',scenes:[scene('ending'+id,'三種告別／中央溫室',[...dialogue(spoken),narration(endingDirections[id])])]};
}
compileBundle(bundle);
await writeFile('backend/stories/v21-main-20261217.json',JSON.stringify(bundle,null,2)+'\n');
// Keep the public demo path compatible with already-configured Render services.
await writeFile('backend/stories/v21-demo.json',JSON.stringify(bundle,null,2)+'\n');
console.log(JSON.stringify({sourceScenes:source.length,mainSteps:Object.values(bundle.rules.mainSteps).reduce((n,s)=>n+s.length,0),events:story.events.length,readyEvents:story.events.filter(e=>e.dialogueStatus==='ready').length,readyEndings:3,dialogueLines:story.scenes.reduce((n,s)=>n+s.lines.length,0)},null,2));

// 2026-12-19 劇情擴充：以同學七天主線（v21-import-20261217.json）為基礎，
// 保留所有原稿台詞，只「增加」內容：
//   1. 15 個常規照護的選後台詞（3 位病患 × 5 種照護）
//   2. 把 6 段只有「繼續」的主線改成二選一，讓人格四軸各有 3 題主線選擇
//   3. 補充既有選項的選後台詞（原稿多半只有一句旁白）
//   4. 人格計分對照表（主線 2 分、核心 1 分、照護傾向 1 分且每種只計一次）
// 這些選擇只影響演出與人格，不改變治癒／信任／風險與結局規則。
// 用法（專案根目錄）：node --import tsx scripts/expand-v21-story.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { compileBundle, expectedMappingKeys } from '../backend/src/v21/V21Bundle.ts';

const bundle = JSON.parse(await readFile('backend/stories/v21-import-20261217.json', 'utf8'));
const story = bundle.story;
story.source = 'classmate-seven-day-main-20261217-expanded';

const PORTRAITS = { A: 'APortrait', ADoor: 'APortrait', AInside: 'APortrait', B: 'BPortrait', C: 'CPortrait' };
const speakers = new Set(story.speakers.map(s => s.id));
const scenes = new Map(story.scenes.map(s => [s.id, s]));
const events = new Map(story.events.map(e => [e.id, e]));

/** 一句台詞。speaker 用角色 ID：narrator、linXu、yeMian、baiHeng、A、B、C…… */
function say(speaker, text) {
  if (!speakers.has(speaker)) throw Error('Unknown speaker ' + speaker);
  return { speaker, text, portrait: PORTRAITS[speaker] ?? null, audio: null };
}
const n = text => say('narrator', text);
function addScene(id, name, background, lines) {
  if (scenes.has(id)) throw Error('Duplicate scene ' + id);
  const scene = { id, name, assetStatus: 'pending', background, audio: [], lines };
  story.scenes.push(scene);
  scenes.set(id, scene);
  return id;
}
/** 在既有場景後面接上新台詞，原稿台詞保留在前。 */
function extend(sceneId, lines) {
  const scene = scenes.get(sceneId);
  if (!scene) throw Error('Missing scene ' + sceneId);
  scene.lines.push(...lines);
}
function event(id) {
  const found = events.get(id);
  if (!found) throw Error('Missing event ' + id);
  return found;
}
/** 把只有「繼續」的主線步驟改成二選一；兩個選項都不改數值。 */
function branch(day, stepId, options) {
  const step = bundle.rules.mainSteps[day].find(s => s.id === stepId);
  if (!step || Object.keys(step.choices).join() !== 'next') throw Error(`main-${day}-${stepId} is not a single-choice step`);
  step.choices = Object.fromEntries(Object.keys(options).map(choice => [choice, { effects: {} }]));
  const target = event(`main-${day}-${stepId}`);
  const sceneName = scenes.get(target.scenes[0])?.name ?? target.title;
  const background = scenes.get(target.scenes[0])?.background ?? null;
  target.choices = Object.fromEntries(Object.entries(options).map(([choice, { label, lines }]) => [choice, {
    label,
    afterScenes: [addScene(`d${day}${stepId}-${choice}`, sceneName, background, lines)],
  }]));
}

// ===== 第 1 天 =====
extend('d1s1After', [
  say('yeMian', '這是我們這裡的第一條規矩。你記得就好。'),
  say('linXu', '先問，再碰。'),
]);
const knock = n('林序的指節在桌面上輕輕敲著——三短，一長。他自己沒有發現。');
extend('d1s2People', [
  say('yeMian', '顧岑。當時的值班醫師，也是最後一個離開觀察窗的人。'),
  say('linXu', '她怎麼說？'),
  say('yeMian', '她說，那天不是病人先動的。可是沒有人把這句話寫進報告。'),
  knock,
]);
extend('d1s2Timeline', [
  say('linXu', '警報先響，畫面才斷。中間差了四秒。'),
  say('yeMian', '……報告上寫的順序，是反過來的。'),
  knock,
]);
const doors = event('main-1-doors');
const apTutorial = say('yeMian', '你今天有五個行動點，每做一次照護用一點。在走廊走動、進出病房都不用。');
doors.choices.events.afterScenes = [addScene('d1s3Events', '三扇門／療養院走廊', 'corridor-main', [
  apTutorial,
  say('yeMian', '每個人想要的照顧不一樣。同一種方法用太多次，不一定有用。'),
  say('linXu', '先問，再碰。我記得。'),
])];
doors.choices.status.afterScenes = [addScene('d1s3Status', '三扇門／療養院走廊', 'corridor-main', [
  say('yeMian', '病歷上有三個數字：治癒、信任、風險。'),
  say('yeMian', '風險升到頂的人，我們就拉不回來了。'),
  apTutorial,
])];

// ===== 第 2 天 =====
branch(2, 'boundary', {
  stay: { label: '把紙放好後，留下來陪他說幾句話。', lines: [
    n('沈霧親手把紙收回日記。'),
    say('linXu', '今天的茶，我泡得太濃了嗎？'),
    say('A', '……你話很多。'),
    n('沈霧低頭喝了一口，沒有趕他走。'),
  ] },
  withdraw: { label: '把紙字朝下放好，安靜地退回門外。', lines: [
    n('林序把紙字朝下放在桌角，退回門外。沈霧親手把紙收回日記。'),
    say('AInside', '你剛剛沒有看。'),
    say('linXu', '你說字朝下。'),
    say('AInside', '……嗯。'),
  ] },
});
extend('d2s3After', [
  say('yeMian', '原來多等幾秒，門是會自己開的。'),
]);

// ===== 第 3 天 =====
branch(3, 'labels', {
  detail: { label: '先看清楚兩塊牌子上的字跡有什麼不同。', lines: [
    n('第一塊的字工整得像印出來的；第二塊寫了又擦，邊角都起毛了。'),
    say('linXu', '這一塊，妳擦了幾次？'),
    say('B', '三次。……你連這個都看得出來。'),
    n('鏡頭帶到她攥住的第二塊牌子。'),
  ] },
  meaning: { label: '問她：第二塊牌子，是想留給誰看的？', lines: [
    say('B', '……留給以後的我。'),
    say('B', '等它開花，我就知道它是不是向日葵了。到時候，不用問任何人。'),
    n('鏡頭帶到她攥住的第二塊牌子。'),
  ] },
});
branch(3, 'vent', {
  schedule: { label: '把聲音出現的時間記進巡房表，明天照計畫去查。', lines: [
    say('yeMian', '你連幾點幾分都記？'),
    say('linXu', '如果它會再響，就會有規律。'),
    n('放大通風口。三短一長的聲響再次出現。'),
    say('linXu', '……下午三點十二分。記下來了。'),
  ] },
  follow: { label: '現在就把耳朵貼上管線，跟著聲音走一段。', lines: [
    n('林序沿著管線一路走到轉角，聲音忽近忽遠。'),
    say('yeMian', '再往前就是封起來的西側了。今天先到這裡。'),
    n('放大通風口。三短一長的聲響再次出現。'),
  ] },
});

// ===== 第 4 天 =====
branch(4, 'photo', {
  facts: { label: '請他說說照片是在哪裡、什麼時候拍的。', lines: [
    say('C', '海邊。她十六歲那年。'),
    say('C', '那天下雨，她的傘被風吹翻了三次，她笑到蹲在地上。'),
    n('赤野把照片翻回正面，第一次讓林序看見合照。'),
  ] },
  imagine: { label: '問他：如果她看見這張照片被翻過去，會說什麼？', lines: [
    say('C', '……她會說我很笨。'),
    say('C', '她會說：「你把我翻過去，我就不在了嗎？」'),
    n('赤野把照片翻回正面，第一次讓林序看見合照。'),
  ] },
});
branch(4, 'echo', {
  together: { label: '找葉眠和赤野一起，把今天聽到的全部對一遍。', lines: [
    say('C', '三下短的，一下長的。我數過，一直是這樣。'),
    say('yeMian', '……跟錄影裡那聲警報，是同一個節奏。'),
    say('linXu', '所以它不是雜音。是有人在叫。'),
  ] },
  alone: { label: '讓他們先回去，一個人在窗邊把線索想清楚。', lines: [
    n('走廊只剩林序一個人。他在筆記本上把三短一長畫成符號，旁邊寫下：P-017、顧岑、地下。'),
    say('linXu', '是有人在叫。……而且，我好像回應過。'),
  ] },
});

// ===== 第 5 天 =====
extend('d5s1Reason', [
  say('linXu', '謝謝妳現在說。'),
  say('yeMian', '別謝我。明天要是出事，你會比我更需要這份紀錄。'),
]);
extend('d5s1Device', [
  say('linXu', '比事故當天還高……'),
  say('yeMian', '所以我才說，不能再等了。'),
]);
extend('d5s2Past', [
  say('linXu', '忘掉的人是我，不是你。你一直都記得。'),
  n('白衡沒有回答。觀察窗的另一頭，管線輕輕震了一下。'),
]);
extend('d5s2Evacuation', [
  say('linXu', '那就從離管線最近的那間開始。'),
  say('baiHeng', 'A101。'),
  n('白衡說出房號時，沒有任何猶豫，像是早就算過很多次。'),
]);

// ===== 第 6 天：危機 =====
extend('d6Alarm', [
  say('yeMianBroadcast', '全院注意，西側管線壓力異常。所有病房門鎖已解除，值班人員到走廊集合。'),
  say('linXu', '三間房都在同一條線上。最近的是 A101。'),
]);
branch(6, 'daily', {
  plan: { label: '先在腦中排好三間房的撤離順序，再出發。', lines: [
    say('linXu', 'A101、B102，最後 C103。每間房不超過三分鐘。'),
    say('yeMian', '我在走廊盡頭接人。你只管往前。'),
  ] },
  listen: { label: '先站在走廊聽，哪一間的聲音最急就往哪裡去。', lines: [
    n('警報聲裡，A101 的門板被撞了一下，接著是 B102 的哭聲。'),
    say('linXu', '先沈霧，再夏藤。赤野……撐住。'),
  ] },
});
extend('rescueAOrdinary', [
  say('linXu', '左轉，貼著牆走，不要碰管線。'),
  say('A', '……我知道。你不用拉我。'),
  n('沈霧跟在林序身後半步，始終沒有讓他碰到。'),
]);
extend('rescueASpecial', [
  n('他喊「停」，林序就停；他再喊「現在」，兩人一起穿過走廊。'),
]);
extend('rescueBOrdinary', [
  say('B', '你不要放手……'),
  say('linXu', '我不放。出口就在前面。'),
]);
extend('rescueBSpecial', [
  n('藤蔓還纏在她的腳踝上，但她一步一步往前，沒有回頭找林序的手。'),
]);
extend('rescueCOrdinary', [
  say('C', '……信沒拿到。'),
  say('linXu', '你寫過的東西不會不見。你記得，它就還在。'),
]);
extend('motherSupport', [
  say('baiHeng', '謝謝你。……三個病房的讀數，都降下來了。'),
  say('yeMian', '暫時。'),
  n('管線深處，三短一長的聲響又響了一次。這一次，沒有人回應。'),
]);
extend('motherShutdown', [
  say('baiHeng', '你知道關掉之後，他們要花多久才能穩下來嗎？'),
  say('linXu', '知道。所以這一次，換我們等他們。'),
]);

// ===== 第 7 天 =====
extend('d7s1Briefing', [
  say('yeMian', '昨晚三個人都出來了，現在在觀察室。有人睡了，有人整夜沒睡。'),
  say('yeMian', '讀數我寫在病歷裡了。剩下的，你自己去看他們。'),
]);
event('main-7-rounds').choices.status.afterScenes = [addScene('d7s1Status', '雨停後的巡房／療養院走廊', 'corridor-main', [
  n('林序沒有等簡報，先翻開了三本病歷。'),
  say('linXu', '數字我先看。人，我等一下親自去看。'),
])];

// ===== 核心事件：補上林序的回應 =====
extend('k1First', [
  say('linXu', '好。下次我先問。'),
  n('沈霧把日記放回桌上，這次沒有把它壓在手底下。'),
]);
extend('k1Second', [
  say('linXu', '我把它貼在門上，讓每個人都看得到。'),
  say('A', '……也貼一張在葉眠的值班表上。'),
]);
extend('k2First', [
  say('B', '你回來了。……是我自己寫的。你覺得呢？'),
  say('linXu', '寫得很好。而且是妳自己決定的。'),
]);
extend('k2Second', [
  say('linXu', '好。明天我來看結果，但決定還是妳的。'),
]);
extend('k3First', [
  n('赤野寫完，盯著那行字看了很久。'),
  say('C', '……原來我還記得她笑的樣子。'),
]);
extend('k3Second', [
  n('赤野把信折好，夾進照片的背面。'),
  say('C', '不寄了。她應該收到了。'),
]);

// ===== 常規照護：3 位病患 × 5 種照護 =====
const ROOM = { A: ['A101 沈霧病房', 'room-a'], B: ['B102 夏藤病房', 'room-b'], C: ['C103 赤野病房', 'room-c'] };
const CARE = {
  A: {
    rationalAnalysis: [
      say('linXu', '這幾天枝葉長得最快的時候，都是有人進房之後。'),
      say('A', '所以問題是我，還是進來的人？'),
      say('linXu', '是沒先問就進來的人。'),
      n('沈霧沒有反駁。他把那句話寫進了日記。'),
    ],
    gentleCompanion: [
      n('林序把椅子留在門邊，自己坐在門外。'),
      say('A', '……你不進來？'),
      say('linXu', '你沒說可以。'),
      say('A', '今天可以。'),
    ],
    forcedPruning: [
      n('枝條纏住了門框。林序拿起剪刀。'),
      say('A', '等一下——我還沒說——'),
      n('剪刀落下。沈霧別過頭，很久都沒有再開口。'),
    ],
    coPlan: [
      say('linXu', '明天幾點來、待多久、坐哪裡，你決定。'),
      say('A', '……四點。十五分鐘。椅子放門邊。'),
      say('linXu', '好，我寫下來。'),
      n('沈霧看著紙上的字，肩膀鬆了一點。'),
    ],
    listenMemory: [
      say('A', '以前有個護理師，每次都先敲三下才進來。'),
      say('A', '後來她調走了。之後，就沒有人敲門了。'),
      say('linXu', '我會敲。'),
    ],
  },
  B: {
    rationalAnalysis: [
      say('linXu', '妳每次問我幾點來，是怕我不來，還是怕不知道要等多久？'),
      say('B', '……等。我最怕等。'),
      say('linXu', '那我們先讓等待變短：我說幾點，就是幾點。'),
    ],
    gentleCompanion: [
      n('林序在床邊坐下，夏藤立刻抓住他的袖口。'),
      say('B', '你可以再待一下嗎？一下就好。'),
      say('linXu', '我在這裡。'),
      n('窗台上的藤蔓，慢慢鬆開了一圈。'),
    ],
    forcedPruning: [
      n('藤蔓纏上林序的手腕，他不得不剪斷。'),
      say('B', '不要剪！那是……那是我想留住你的……'),
      n('夏藤縮到床角，抱著膝蓋，不再看他。'),
    ],
    coPlan: [
      say('linXu', '今天，妳想自己做一件事，做完再告訴我結果，好嗎？'),
      say('B', '那……我自己澆水。你不要看。'),
      say('B', '澆好了！你看——不對，我是說，你可以看了。'),
    ],
    listenMemory: [
      say('B', '小時候，我在公車站等媽媽，等到天黑。'),
      say('B', '她後來有來。可是從那天起，我一直覺得下一次她不會來。'),
      say('linXu', '謝謝妳告訴我。我會記得這件事。'),
    ],
  },
  C: {
    rationalAnalysis: [
      say('linXu', '那天的電話，就算你接了，雨還是會下，車還是會開過那個路口。'),
      say('C', '我知道。我都知道。'),
      say('C', '可是知道沒有用。'),
      n('他的語氣很平，但握著照片的手，鬆開了一些。'),
    ],
    gentleCompanion: [
      n('窗外在下雨。林序沒有說話，陪赤野一起聽。'),
      say('C', '她以前說，雨聲像有人在敲門。'),
      say('linXu', '那今天敲門的人，是我。'),
    ],
    forcedPruning: [
      n('枝葉爬滿了窗框。林序剪掉最靠近赤野的那一段。'),
      say('C', '……隨便你。反正我也留不住什麼。'),
      n('剪下的枝條落在照片上。赤野沒有撿。'),
    ],
    coPlan: [
      say('linXu', '接下來幾天，你想從哪件事開始？'),
      say('C', '……想去窗邊坐。下雨的時候。'),
      say('linXu', '好。那就排進每天的行程。'),
    ],
    listenMemory: [
      say('C', '她很愛買便宜的傘，一下雨就壞。'),
      say('C', '每次壞了都打給我，叫我去接她。'),
      n('赤野停了很久，才把下一句說完：「那天，我沒有去。」'),
    ],
  },
};
for (const [patient, actions] of Object.entries(CARE)) {
  for (const [action, lines] of Object.entries(actions)) {
    const target = event(`action-${patient}-${action}`);
    const [name, background] = ROOM[patient];
    target.dialogueStatus = 'ready';
    target.choices.default.afterScenes = [addScene(`care-${patient}-${action}`, name, background, lines)];
  }
}

// ===== 人格計分 =====
// 每軸主線 3 題 × 2 分 + 核心 1 分；T／F 另加照護傾向（每位病患每種照護只計一次）。
// 同分時以最後一次相關選擇決定。
const main = (day, step, choice) => JSON.stringify(['main', day, step, choice]);
const once = (letter, points) => ({ scores: { [letter]: points }, repeat: 'once' });
const scored = {
  [main(1, 'recording', 'people')]: once('F', 2), [main(1, 'recording', 'timeline')]: once('T', 2),
  [main(1, 'doors', 'events')]: once('P', 2), [main(1, 'doors', 'status')]: once('J', 2),
  [main(2, 'boundary', 'stay')]: once('E', 2), [main(2, 'boundary', 'withdraw')]: once('I', 2),
  [main(3, 'labels', 'detail')]: once('S', 2), [main(3, 'labels', 'meaning')]: once('N', 2),
  [main(3, 'vent', 'schedule')]: once('J', 2), [main(3, 'vent', 'follow')]: once('P', 2),
  [main(4, 'photo', 'facts')]: once('S', 2), [main(4, 'photo', 'imagine')]: once('N', 2),
  [main(4, 'echo', 'together')]: once('E', 2), [main(4, 'echo', 'alone')]: once('I', 2),
  [main(5, 'record', 'reason')]: once('N', 2), [main(5, 'record', 'device')]: once('S', 2),
  [main(5, 'p000', 'past')]: once('F', 2), [main(5, 'p000', 'evacuation')]: once('T', 2),
  [main(6, 'daily', 'plan')]: once('J', 2), [main(6, 'daily', 'listen')]: once('P', 2),
  [main(7, 'rounds', 'status')]: once('I', 2), [main(7, 'rounds', 'briefing')]: once('E', 2),
  [JSON.stringify(['mother', 'support'])]: once('T', 2), [JSON.stringify(['mother', 'shutdown'])]: once('F', 2),
  [JSON.stringify(['core', 'K1', 'first'])]: once('P', 1), [JSON.stringify(['core', 'K1', 'second'])]: once('J', 1),
  [JSON.stringify(['core', 'K2', 'first'])]: once('I', 1), [JSON.stringify(['core', 'K2', 'second'])]: once('E', 1),
  [JSON.stringify(['core', 'K3', 'first'])]: once('S', 1), [JSON.stringify(['core', 'K3', 'second'])]: once('N', 1),
};
for (const patient of ['A', 'B', 'C']) {
  const action = (name, letter) => { scored[JSON.stringify(['action', patient, name, 'default'])] = once(letter, 1); };
  action('rationalAnalysis', 'T'); action('forcedPruning', 'T');
  action('gentleCompanion', 'F'); action('listenMemory', 'F');
}
const expected = expectedMappingKeys(bundle.rules);
for (const key of Object.keys(scored)) if (!expected.includes(key)) throw Error('Unknown personality key ' + key);
bundle.personality.mapping = Object.fromEntries(expected.map(key => [key, scored[key] ?? null]));
bundle.personality.tie = 'lastChoice';

// 結局 CG
const endingCGs = {
  endinggood: 'ending-good',
  endingnormal: 'ending-normal',
  endingbad: 'ending-bad',
};

for (const [sceneId, assetId] of Object.entries(endingCGs)) {
  story.assets.push({
    id: assetId,
    kind: 'background',
    path: `/assets/backgrounds/${assetId}.png`,
  });

  const scene = scenes.get(sceneId);
  scene.background = assetId;
  scene.assetStatus = 'ready';
}


compileBundle(bundle);
const text = JSON.stringify(bundle, null, 2) + '\n';
await writeFile('backend/stories/v21-main-20261217.json', text);
// 既有 Render 服務讀取的相容路徑，內容相同。
await writeFile('backend/stories/v21-demo.json', text);
const lines = story.scenes.reduce((sum, scene) => sum + scene.lines.length, 0);
console.log(JSON.stringify({
  source: story.source,
  readyEvents: story.events.filter(e => e.dialogueStatus === 'ready').length,
  pendingEvents: story.events.filter(e => e.dialogueStatus === 'pending').length,
  scenes: story.scenes.length, lines,
  scoredChoices: Object.values(bundle.personality.mapping).filter(Boolean).length,
}));

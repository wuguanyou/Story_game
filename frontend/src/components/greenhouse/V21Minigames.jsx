import { useEffect, useRef, useState } from 'react';

/**
 * 照護與主線小遊戲。結果只決定反應台詞，不改變治癒／信任／風險。
 * 每個遊戲都可用滑鼠、觸控或鍵盤操作，並可隨時略過。
 */

const LONG_PRESS_MS = 450;
const TARGET = ['S', 'S', 'S', 'L'];

/** 三短一長：按住門板，快按為短、按住半秒以上為長。 */
export function KnockGame({ tutorial, onDone }) {
  const [knocks, setKnocks] = useState([]);
  const [tries, setTries] = useState(0);
  const [result, setResult] = useState(null);
  const pressedAt = useRef(null);
  const finish = useRef(null);
  useEffect(() => () => clearTimeout(finish.current), []);

  function down(event) {
    if (result === 'success' || pressedAt.current !== null) return;
    event.preventDefault();
    pressedAt.current = performance.now();
  }
  function up() {
    if (pressedAt.current === null) return;
    const held = performance.now() - pressedAt.current;
    pressedAt.current = null;
    const next = [...knocks, held >= LONG_PRESS_MS ? 'L' : 'S'];
    setResult(null);
    if (next.length < TARGET.length) { setKnocks(next); return; }
    setKnocks(next);
    if (next.join('') === TARGET.join('')) {
      setResult('success');
      finish.current = setTimeout(() => onDone('success'), 1600);
    } else {
      setResult('miss');
      setTries(count => count + 1);
      finish.current = setTimeout(() => setKnocks([]), 900);
    }
  }
  const keyDown = event => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) down(event); };
  const keyUp = event => { if (event.key === ' ' || event.key === 'Enter') up(); };

  const message = result === 'success' ? '牆的另一頭，也傳來了三短一長。有人在回應你。'
    : result === 'miss' ? (tutorial || tries >= 1 ? '敲擊聲在管線裡散開，沒有回應。照著「短、短、短、長」再試一次。' : '敲擊聲在管線裡散開，沒有回應。')
    : tutorial ? '快速按一下是「短」，按住半秒以上再放開是「長」。' : '通風口後面安靜了下來，等你回應。';

  return <div className="v21-minigame-body">
    <div className="v21-knock">
      <button type="button" className="v21-knock-door" aria-label="按住門板敲擊" aria-describedby="v21-knock-message"
        onPointerDown={down} onPointerUp={up} onPointerLeave={() => pressedAt.current !== null && up()} onKeyDown={keyDown} onKeyUp={keyUp}>
        <span aria-hidden="true">敲</span>
      </button>
      <div>
        <div className="v21-knock-slots" aria-label={`已敲 ${knocks.length} 下`}>
          {TARGET.map((kind, index) => <span key={index} className={`v21-knock-slot${kind === 'L' ? ' is-long' : ''}${knocks[index] ? ` is-${knocks[index] === 'L' ? 'long-hit' : 'short-hit'}` : ''}`}/>)}
        </div>
        {(tutorial || tries >= 1) && <p className="v21-minigame-hint">暗號：短　短　短　長</p>}
      </div>
    </div>
    <p className="v21-minigame-message" id="v21-knock-message" aria-live="polite" aria-atomic="true">{message}</p>
    {result !== 'success' && tries >= 2 && <button type="button" className="v2-btn-secondary" onClick={() => onDone('skip')}>先記下節奏，之後再試</button>}
  </div>;
}

const VINES = [
  { id: 'v1', kind: 'vine', d: 'M320 170 C260 150 210 160 150 120', tip: [150, 120] },
  { id: 'v2', kind: 'vine', d: 'M320 140 C390 120 440 130 500 90', tip: [500, 90] },
  { id: 'v3', kind: 'vine', d: 'M320 110 C270 90 240 60 200 40', tip: [200, 40] },
  { id: 'v4', kind: 'vine', d: 'M320 190 C400 185 460 200 540 170', tip: [540, 170] },
  { id: 'b1', kind: 'bud', d: 'M320 95 C345 80 365 70 380 50', tip: [382, 46] },
  { id: 'b2', kind: 'bud', d: '', tip: [320, 62] },
];

/** 剪枝：剪掉發黑失控的枝條，避開花苞。 */
export function PruneGame({ name, onDone }) {
  const [cut, setCut] = useState([]);
  const [message, setMessage] = useState(`${name}盯著你手上的剪刀。`);
  const finish = useRef(null);
  useEffect(() => () => clearTimeout(finish.current), []);
  const left = VINES.filter(item => item.kind === 'vine' && !cut.includes(item.id)).length;
  const misses = cut.filter(id => id.startsWith('b')).length;

  function snip(item) {
    if (cut.includes(item.id) || !left) return;
    const next = [...cut, item.id];
    setCut(next);
    const remaining = VINES.filter(vine => vine.kind === 'vine' && !next.includes(vine.id)).length;
    const missed = next.filter(id => id.startsWith('b')).length;
    if (item.kind === 'bud') setMessage(`你剪到了花苞。${name}倒吸了一口氣。`);
    else setMessage(remaining ? `枝條落下。還剩 ${remaining} 條。` : '最後一條枝條落下。');
    if (!remaining) finish.current = setTimeout(() => onDone(missed ? 'rough' : 'clean'), 1200);
  }
  return <div className="v21-minigame-body">
    <svg className="v21-prune" viewBox="0 0 640 220" role="group" aria-label={`纏繞${name}的植物，剩 ${left} 條失控枝條`}>
      <path d="M320 210 C318 160 322 120 320 70" className="v21-prune-stem"/>
      {VINES.map((item, index) => {
        const gone = cut.includes(item.id);
        return <g key={item.id} className={`v21-prune-${item.kind}${gone ? ' is-cut' : ''}`} tabIndex={gone ? -1 : 0} role="button"
          aria-label={item.kind === 'vine' ? `失控枝條 ${index + 1}` : `花苞 ${index - 3}`} aria-disabled={gone}
          onClick={() => snip(item)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); snip(item); } }}>
          {item.d && <><path className="v21-prune-hit" d={item.d}/><path d={item.d}/></>}
          <circle cx={item.tip[0]} cy={item.tip[1]} r={item.kind === 'vine' ? 16 : 14}/>
        </g>;
      })}
    </svg>
    <p className="v21-minigame-message" aria-live="polite" aria-atomic="true">{message}{misses ? `（誤剪 ${misses}）` : ''}</p>
  </div>;
}

const CYCLE_MS = 6000;
const CYCLES = 3;

/** 呼吸：圓圈變大時按住、變小時放開，跟著節奏呼吸三次。 */
export function BreatheGame({ name, reducedMotion, onDone }) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [holding, setHolding] = useState(false);
  const [score, setScore] = useState(null);
  const tally = useRef({ good: 0, total: 0 });
  const holdingRef = useRef(false);
  const finish = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => () => clearTimeout(finish.current), []);
  useEffect(() => {
    if (!running) return undefined;
    const start = performance.now();
    const timer = setInterval(() => {
      const now = performance.now() - start;
      const inhale = (now % CYCLE_MS) / CYCLE_MS < 0.5;
      tally.current.total += 1;
      if (holdingRef.current === inhale) tally.current.good += 1;
      setElapsed(now);
      if (now >= CYCLE_MS * CYCLES) {
        clearInterval(timer);
        setRunning(false);
        const value = Math.round(tally.current.good / Math.max(1, tally.current.total) * 100);
        setScore(value);
        finish.current = setTimeout(() => done.current(value >= 75 ? 'synced' : value >= 45 ? 'partial' : 'rushed'), 1600);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [running]);
  const hold = value => { holdingRef.current = value; setHolding(value); };
  const phase = (elapsed % CYCLE_MS) / CYCLE_MS;
  const inhale = phase < 0.5;
  const size = running ? 60 + 90 * (inhale ? phase * 2 : 2 - phase * 2) : 60;
  const label = score !== null ? `同步率 ${score}%` : running ? (inhale ? '吸氣……' : '吐氣……') : '準備好就開始';

  return <div className="v21-minigame-body">
    <div className="v21-breathe">
      <div className="v21-breathe-stage" aria-hidden="true">
        <span className={`v21-breathe-orb${reducedMotion ? ' is-still' : ''}`} style={{ width: size, height: size }}/>
      </div>
      <div>
        <p className="v21-breathe-phase" aria-live="polite" aria-atomic="true">{label}</p>
        {!running && score === null && <button type="button" className="v2-btn-primary" onClick={() => { tally.current = { good: 0, total: 0 }; setRunning(true); }}>開始</button>}
        {running && <button type="button" className={`v21-breathe-hold${holding ? ' is-holding' : ''}`} aria-pressed={holding}
          onPointerDown={event => { event.preventDefault(); hold(true); }} onPointerUp={() => hold(false)} onPointerLeave={() => hold(false)}
          onKeyDown={event => { if (event.key === ' ' && !event.repeat) { event.preventDefault(); hold(true); } }} onKeyUp={event => { if (event.key === ' ') hold(false); }}>
          按住吸氣
        </button>}
      </div>
    </div>
    <p className="v21-minigame-message">{`${name}的呼吸很急。圓圈變大時按住、變小時放開，陪${name}把呼吸放慢。`}</p>
  </div>;
}

/** 小遊戲外框：標題、說明與略過按鈕。 */
export function MinigameFrame({ title, intro, onSkip, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('button,[tabindex="0"]')?.focus({ preventScroll: true }); }, []);
  return <div className="v21-overlay v21-minigame-overlay">
    <section ref={ref} className="v2-card v21-minigame" role="dialog" aria-modal="true" aria-label={title}>
      <p className="v21-edition">互動</p>
      <h2>{title}</h2>
      <p className="v21-minigame-hint">{intro}</p>
      {children}
      <button type="button" className="v21-minigame-skip" onClick={onSkip}>略過</button>
    </section>
  </div>;
}

/** 照護小遊戲的結果台詞（不改變數值）。 */
export function minigameReaction(kind, result, name) {
  const lines = {
    prune: {
      clean: `修剪乾淨俐落。${name}看著剪下的枝條，緊繃的肩膀鬆了一點。`,
      rough: `你剪到了花苞。${name}別過頭，很久都沒有說話。`,
    },
    breathe: {
      synced: `${name}的呼吸慢慢跟上了你，最後輕聲說：「……好一點了。」`,
      partial: `${name}的呼吸稍微緩了下來，但還是有點急。`,
      rushed: `節奏亂了。${name}的呼吸比剛才更急。`,
    },
  };
  return lines[kind]?.[result] ?? null;
}

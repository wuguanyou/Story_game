import { useEffect, useRef, useState } from 'react';

/**
 * 序章：新遊戲開始時的片頭旁白，只交代世界觀——這個世界是什麼樣子、為什麼會這樣。
 * 依《植心溫室》企劃的世界觀（植心病的萌芽、扎根、共振、吞噬；植物象徵疾病與自我保護；
 * 白棘只剩三名住院者）與 2.1 主線（P-017 事故、被刪掉的十二秒、七天評估）整理，
 * 不提前揭露第 5 天的真相。文本組要改用字，直接改 BEATS。
 */
export const BEATS = [
  { lines: ['沒有人知道，第一株是從哪裡長出來的。'] },
  { lines: ['只知道，當一個人的心痛到承受不住，', '身體會替它長出枝葉。'], grow: 1 },
  { lines: ['醫生說那是病。', '他們叫它——植心病。'], grow: 2 },
  { lines: ['它會萌芽、扎根，與心跳共振，', '最後，把整個人吞沒。'], grow: 3 },
  { lines: ['但植心師知道，那些枝葉其實是保護。', '像一道籬笆，圍住不想再被碰觸的傷口。'], grow: 3 },
  { lines: ['只是籬笆長得太高，', '人就再也走不出來了。'], grow: 4 },
  { lines: ['於是有了療養院。', '有了修剪、抑制、共生療程——', '每一種方法，都要有人付出代價。'], grow: 4 },
  { lines: ['白棘，是少數還沒關門的療養院。'], scene: 'corridor' },
  { lines: ['多年前，病患 P-017 在觀察室裡被枝葉吞沒。', '事故錄影，少了十二秒。'], scene: 'corridor', alarm: true },
  { lines: ['從那以後，所有人都說：', '是病人先失控的。'], scene: 'corridor' },
  { lines: ['如今，白棘只剩下三個病人，', '和最後七天。'], scene: 'corridor' },
  { lines: ['而你，是被派來的植心師。'], scene: 'corridor', last: true },
];
const CHAR_MS = 55;

/** 邊緣慢慢長出的藤蔓，隨旁白推進而生長。 */
const VINES = [
  'M-10 820 C 60 700 30 600 110 520 S 150 360 90 260 S 140 120 60 -10',
  'M1450 860 C 1370 760 1400 640 1320 560 S 1270 400 1340 300 S 1290 140 1380 -10',
  'M-10 120 C 80 160 140 120 200 180 S 260 300 230 360',
  'M1450 700 C 1360 680 1310 720 1260 660 S 1210 540 1250 480',
];

export function Prologue({ onDone, reducedMotion = false }) {
  const [beat, setBeat] = useState(0);
  const [shown, setShown] = useState(reducedMotion ? Infinity : 0);
  const current = BEATS[beat];
  const fullText = current.lines.join('');
  const typing = shown < fullText.length;
  const ref = useRef(null);
  const advanceRef = useRef(null);

  useEffect(() => { setShown(reducedMotion ? Infinity : 0); }, [beat, reducedMotion]);
  useEffect(() => {
    if (!typing) return undefined;
    const timer = setInterval(() => setShown(count => count + 1), CHAR_MS);
    return () => clearInterval(timer);
  }, [typing, beat]);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);

  function advance() {
    if (typing) { setShown(Infinity); return; }
    if (current.last) onDone();
    else setBeat(value => value + 1);
  }
  advanceRef.current = advance;
  useEffect(() => {
    const onKey = event => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (event.target?.closest?.('button')) return;
      event.preventDefault();
      advanceRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 逐字顯示：把已顯示的字數分配到各行。
  let remaining = shown;
  const visible = current.lines.map(line => { const part = line.slice(0, Math.max(0, remaining)); remaining -= line.length; return part; });
  const growth = Math.max(0, ...BEATS.slice(0, beat + 1).map(item => item.grow ?? 0));

  return <div ref={ref} tabIndex={-1} className={`v21-prologue${current.scene ? ` is-${current.scene}` : ''}${current.alarm ? ' is-alarm' : ''}`}
    role="dialog" aria-modal="true" aria-label="序章：植心溫室的世界" onClick={event => { if (!event.target.closest('button')) advance(); }}>
    <div className="v21-prologue-backdrop" aria-hidden="true"/>
    <svg className="v21-prologue-vines" viewBox="0 0 1440 810" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {VINES.map((d, index) => <path key={d} d={d} pathLength="100" style={{ strokeDashoffset: 100 - Math.min(100, Math.max(0, growth - index * 0.5) * 30) }}/>)}
    </svg>
    <button type="button" className="v21-prologue-skip" onClick={onDone}>略過開場</button>
    <p className="v21-prologue-sr" aria-live="polite">{current.lines.join('')}</p>
    <div key={beat} className="v21-prologue-lines" aria-hidden="true">
      {current.lines.map((line, index) => <p key={index}><span>{visible[index]}</span><span className="v21-prologue-ghost">{line.slice(visible[index].length)}</span></p>)}
    </div>
    <span className={`v21-prologue-next${typing ? '' : ' is-ready'}`} aria-hidden="true">◇</span>
  </div>;
}

import { useEffect, useRef, useState } from 'react';

/**
 * 序章：新遊戲開始時介紹世界觀、三位病患與玩法。
 * 文字依《植心溫室》企劃的世界觀與 2.1 七天主線整理，不提前揭露第 5 天的真相。
 * 文本組要修改用字，直接改下面的 PAGES 即可。
 */
const PATIENTS = [
  { id: 'A', name: '沈霧', room: 'A101', line: '日記曾被公開。從此最怕的，是失去說「不」的權利。' },
  { id: 'B', name: '夏藤', room: 'B102', line: '用乖巧留住每一個要離開的人。最怕的，是等待。' },
  { id: 'C', name: '赤野', room: 'C103', line: '錯過了妹妹最後一通電話，一直不肯原諒自己。' },
];

export const PAGES = [
  { kicker: '植心病', title: '心裡的傷，會長成植物。', body: ['這個世界上，有一種病叫做「植心病」。', '承受不住的創傷會在身上萌芽、扎根，最後把人吞沒。枝葉越失控，病患離自己就越遠。'] },
  { kicker: '植心師', title: '不是拔除，而是陪伴。', body: ['能照顧這些病患的人，被稱為「植心師」。', '他們用傾聽、陪伴，必要時也用剪刀，讓植物不再失控——但每一種照顧方式，都有代價。'] },
  { kicker: '白棘療養院', title: '被刪掉的十二秒。', body: ['白棘是一座隱蔽的療養院。多年前，病患 P-017 在觀察室裡被枝葉吞沒，事故錄影被刪掉了十二秒。', '院方說，是病人先失控。如今，這裡只剩下三位住院者。'] },
  { kicker: '你', title: '植心師・林序', body: ['你是剛抵達白棘的植心師林序。', '療養院的白衡給了你七天：照顧三位病患，並在第七天交出治療評估。'] },
  { kicker: '三位病患', title: '他們在等你敲門。', patients: true },
  { kicker: '怎麼玩', title: '七天，每一個選擇都算數。', steps: [
    ['主線', '每天先看當日劇情，在關鍵時刻做出選擇。'],
    ['照護', '走進病房，用每天 5 點行動點照顧病患；走動不消耗行動點。'],
    ['病歷', '留意「治癒、信任、風險」。風險升到頂的人，就拉不回來了。'],
    ['結局', '三種結局取決於你怎麼照顧他們；你的選擇，也會決定你是什麼樣的植心師。'],
  ] },
  { kicker: '第一條規矩', title: '先問，再碰。', body: ['這是白棘唯一不能違反的規矩。', '準備好了，就從第一天開始。'] },
];

export function Prologue({ onDone }) {
  const [page, setPage] = useState(0);
  const ref = useRef(null);
  const last = page === PAGES.length - 1;
  const current = PAGES[page];
  const next = () => (last ? onDone() : setPage(value => value + 1));
  const back = () => setPage(value => Math.max(0, value - 1));
  useEffect(() => { ref.current?.querySelector('.v21-prologue-next')?.focus({ preventScroll: true }); }, [page]);
  useEffect(() => {
    const onKey = event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); back(); }
      else if ((event.key === ' ' || event.key === 'ArrowRight') && !event.target?.closest?.('button')) { event.preventDefault(); next(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return <div className="v21-prologue" ref={ref} role="dialog" aria-modal="true" aria-label="序章：植心溫室的世界" onClick={event => { if (!event.target.closest('button')) next(); }}>
    <button type="button" className="v21-prologue-skip" onClick={onDone}>略過開場</button>
    <section key={page} className="v21-prologue-page" aria-live="polite">
      <p className="v21-prologue-kicker">{current.kicker}</p>
      <h1>{current.title}</h1>
      {current.body?.map(text => <p key={text} className="v21-prologue-text">{text}</p>)}
      {current.patients && <div className="v21-prologue-patients">{PATIENTS.map(patient => <article key={patient.id}>
        <span className="v21-prologue-portrait" aria-hidden="true"><img src={`/assets/characters/${patient.id}-i.PNG`} alt=""/></span>
        <h2><small>{patient.room}</small>{patient.name}</h2>
        <p>{patient.line}</p>
      </article>)}</div>}
      {current.steps && <ol className="v21-prologue-steps">{current.steps.map(([label, text]) => <li key={label}><b>{label}</b><span>{text}</span></li>)}</ol>}
    </section>
    <nav className="v21-prologue-nav" aria-label="序章頁面">
      <button type="button" className="v21-prologue-back" onClick={back} disabled={page === 0}>上一頁</button>
      <span className="v21-prologue-dots" aria-label={`第 ${page + 1} 頁，共 ${PAGES.length} 頁`}>{PAGES.map((_, index) => <i key={index} className={index === page ? 'is-current' : ''}/>)}</span>
      <button type="button" className="v21-prologue-next" onClick={next}>{last ? '開始第一天' : '下一頁'}</button>
    </nav>
  </div>;
}

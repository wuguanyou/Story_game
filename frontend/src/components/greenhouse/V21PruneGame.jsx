import { useEffect, useRef, useState } from 'react';

/**
 * 強制修剪小遊戲：按住並拖曳剪刀，劃過發黑的枝條就會剪斷；劃到花苞算誤剪。
 * 枝條以三次貝茲曲線定義，碰撞判定用純數學計算（不依賴 DOM），方便測試。
 * 鍵盤：Tab 選到枝條或花苞，按 Enter／空白鍵剪下。
 */

// 只顯示植物所在的範圍，讓植物在手機上也夠大。
const VIEW = { x: 120, y: 28, width: 460, height: 332 };
/** 從莖往外長的失控枝條：[起點, 控制點 1, 控制點 2, 終點] */
export const VINES = [
  { id: 'v1', points: [[321, 252], [272, 244], [222, 270], [150, 222]] },
  { id: 'v2', points: [[324, 206], [392, 196], [442, 228], [524, 182]] },
  { id: 'v3', points: [[319, 168], [272, 150], [252, 110], [196, 94]] },
  { id: 'v4', points: [[323, 278], [402, 284], [462, 302], [548, 262]] },
];
export const BUDS = [
  { id: 'b1', x: 398, y: 84, r: 15, branch: [[322, 150], [350, 130], [372, 112], [394, 92]] },
  { id: 'b2', x: 318, y: 52, r: 16, branch: null },
];
const CUTTABLE_FROM = 0.18; // 靠近主莖的那一段不能剪，避免一刀剪到根部

export function bezier([p0, p1, p2, p3], t) {
  const u = 1 - t;
  return [
    u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
    u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
  ];
}
/** de Casteljau：在 t 把曲線切成兩段。 */
export function splitBezier([p0, p1, p2, p3], t) {
  const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = lerp(p0, p1), b = lerp(p1, p2), c = lerp(p2, p3);
  const d = lerp(a, b), e = lerp(b, c), f = lerp(d, e);
  return [[p0, a, d, f], [f, e, c, p3]];
}
const pathOf = ([p0, p1, p2, p3]) => `M${p0[0]} ${p0[1]} C${p1[0]} ${p1[1]} ${p2[0]} ${p2[1]} ${p3[0]} ${p3[1]}`;
/** 由粗到細的枝幹輪廓（填色用），讓枝條看起來像真的植物而不是線條。 */
export function taperedPath(points, from, to, samples = 28) {
  const left = [], right = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const [x, y] = bezier(points, t);
    const [ax, ay] = bezier(points, Math.max(0, t - 0.01));
    const [bx, by] = bezier(points, Math.min(1, t + 0.01));
    const length = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / length, ny = (bx - ax) / length;
    const half = (from + (to - from) * t) / 2;
    left.push(`${(x + nx * half).toFixed(1)} ${(y + ny * half).toFixed(1)}`);
    right.push(`${(x - nx * half).toFixed(1)} ${(y - ny * half).toFixed(1)}`);
  }
  return `M${left.join(' L')} L${right.reverse().join(' L')} Z`;
}
const VINE_WIDTH = [11, 3];
const widthAt = t => VINE_WIDTH[0] + (VINE_WIDTH[1] - VINE_WIDTH[0]) * t;
/** 枯枝上捲曲的枯葉：t 位置與方向 */
const DEAD_LEAVES = [[0.42, 1], [0.7, -1], [0.9, 1]];
function deadLeaves(points, fromT = 0, keep = () => true) {
  return DEAD_LEAVES.filter(([t]) => t > fromT && keep(t)).map(([t, side]) => {
    const [x, y] = bezier(points, t);
    const [nx, ny] = bezier(points, t + 0.02);
    const angle = Math.atan2(ny - y, nx - x) * 180 / Math.PI + side * 70;
    return <g key={t} transform={`translate(${x} ${y}) rotate(${angle})`} aria-hidden="true"><path className="v21-prune2-deadleaf" d="M0 0 C5 -9 12 -11 23 -5 L20 -1 L25 1 C16 2 15 10 8 8 L5 4 Z"/><path className="v21-prune2-dry-vein" d="M1 0 Q11 -3 22 -4 M8 -1 L10 -6 M13 -2 L16 2"/></g>;
  });
}

function segmentsIntersect(a, b, c, d) {
  const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}
/** 剪刀這一筆（from→to）是否劃過枝條；劃過時回傳切點的 t。 */
export function crossingT(points, from, to, samples = 40) {
  let previous = bezier(points, CUTTABLE_FROM);
  for (let i = 1; i <= samples; i += 1) {
    const t = CUTTABLE_FROM + (1 - CUTTABLE_FROM) * (i / samples);
    const current = bezier(points, t);
    if (segmentsIntersect(from, to, previous, current)) return t;
    previous = current;
  }
  return null;
}
/** 剪刀這一筆是否碰到花苞（線段到圓心距離小於半徑）。 */
export function touchesBud(bud, from, to) {
  const [ax, ay] = from, [bx, by] = to;
  const dx = bx - ax, dy = by - ay;
  const length = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((bud.x - ax) * dx + (bud.y - ay) * dy) / length));
  const px = ax + t * dx - bud.x, py = ay + t * dy - bud.y;
  return px * px + py * py <= bud.r * bud.r;
}

function thorns(points) {
  return [0.32, 0.5, 0.66, 0.82].map((t, index) => {
    const [x, y] = bezier(points, t);
    const [nx, ny] = bezier(points, t + 0.02);
    const angle = Math.atan2(ny - y, nx - x) * 180 / Math.PI + (index % 2 ? 90 : -90);
    return <path key={t} d="M-3 0 L0 -9 L3 0 Z" transform={`translate(${x} ${y}) rotate(${angle + 90})`}/>;
  });
}
const LEAVES = [[318, 262, -150, 0.9], [321, 232, -35, 1], [323, 190, 30, 1.1], [320, 176, -145, 0.85], [318, 132, -30, 1], [320, 104, 25, 0.95], [319, 86, -150, 0.8], [346, 132, -60, 0.9], [366, 114, 25, 1], [380, 100, -70, 0.75]];

function Scissors({ x, y, angle, closed }) {
  const open = closed ? 3 : 19;
  return <g className="v21-scissors" transform={`translate(${x} ${y}) rotate(${angle}) scale(1.35)`} aria-hidden="true">
    <g transform={`rotate(${-open})`}>
      <path className="v21-scissors-blade" d="M-5 -4 C8 -8 26 -7 45 -2 C33 2 14 4 0 4 Z"/>
      <path className="v21-scissors-edge" d="M3 2 Q24 2 43 -2 M12 -4 L25 -3 M28 -3 L32 -2"/>
      <path className="v21-scissors-arm" d="M-1 0 C-10 0 -10 3 -17 4"/>
      <path className="v21-scissors-ring" d="M-12 1 C-18 -8 -34 -8 -35 1 C-36 11 -20 15 -13 9 C-9 6 -9 3 -12 1 Z"/>
      <path className="v21-scissors-wear" d="M-30 -3 Q-20 -5 -15 1 M-29 9 L-24 10"/>
    </g>
    <g transform={`rotate(${open})`}>
      <path className="v21-scissors-blade" d="M-5 4 C8 8 26 7 45 2 C33 -2 14 -4 0 -4 Z"/>
      <path className="v21-scissors-edge" d="M3 -2 Q24 -2 43 2 M16 4 L29 3"/>
      <path className="v21-scissors-arm" d="M-1 0 C-10 0 -10 -3 -17 -4"/>
      <path className="v21-scissors-ring" d="M-12 -1 C-18 8 -34 8 -35 -1 C-36 -11 -20 -15 -13 -9 C-9 -6 -9 -3 -12 -1 Z"/>
      <path className="v21-scissors-wear" d="M-30 3 Q-20 5 -15 -1 M-29 -9 L-24 -10"/>
    </g>
    <circle className="v21-scissors-pivot" r="3.8"/><path className="v21-scissors-screw" d="M-1.8 1.3 L1.8 -1.3"/>
  </g>;
}

export function PruneGame({ name, onDone }) {
  const svgRef = useRef(null);
  const [cuts, setCuts] = useState({});        // vineId -> t
  const [budsCut, setBudsCut] = useState([]);
  const [pointer, setPointer] = useState({ x: 470, y: 120, angle: 200 });
  const [trail, setTrail] = useState([]);
  const [closed, setClosed] = useState(false);
  const [sparks, setSparks] = useState([]);
  const [message, setMessage] = useState(`${name}盯著你手上的剪刀。按住並拖曳，劃過發黑的枝條。`);
  const dragging = useRef(false);
  const last = useRef(null);
  const state = useRef({ cuts: {}, budsCut: [] });
  const timers = useRef([]);
  const finished = useRef(false);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };

  const remaining = VINES.filter(vine => state.current.cuts[vine.id] === undefined).length;

  function snip(x, y) {
    setClosed(true); later(() => setClosed(false), 140);
    const id = `${Date.now()}-${Math.random()}`;
    setSparks(list => [...list, { id, x, y }]); later(() => setSparks(list => list.filter(s => s.id !== id)), 450);
  }
  function settle() {
    const left = VINES.filter(vine => state.current.cuts[vine.id] === undefined).length;
    const missed = state.current.budsCut.length;
    if (!left && !finished.current) {
      finished.current = true;
      setMessage(missed ? `枝條都剪下了，但也剪掉了 ${missed} 個花苞。` : '最後一條枝條落下。');
      later(() => onDone(missed ? 'rough' : 'clean'), 1300);
    }
  }
  function cutVine(vine, t) {
    if (finished.current || state.current.cuts[vine.id] !== undefined) return;
    state.current.cuts = { ...state.current.cuts, [vine.id]: t };
    setCuts(state.current.cuts);
    const [x, y] = bezier(vine.points, t);
    snip(x, y);
    const left = VINES.filter(item => state.current.cuts[item.id] === undefined).length;
    setMessage(left ? `喀嚓。枝條落下，還剩 ${left} 條。` : '');
    settle();
  }
  function cutBud(bud) {
    if (finished.current || state.current.budsCut.includes(bud.id)) return;
    state.current.budsCut = [...state.current.budsCut, bud.id];
    setBudsCut(state.current.budsCut);
    snip(bud.x, bud.y);
    setMessage(`你剪到了花苞。${name}倒吸了一口氣。`);
  }

  /** 螢幕座標換成 SVG 座標；測試環境（沒有排版）直接使用原值。 */
  function toSvg(event) {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM?.();
    if (matrix && svg.createSVGPoint) {
      const point = svg.createSVGPoint(); point.x = event.clientX; point.y = event.clientY;
      const result = point.matrixTransform(matrix.inverse());
      return [result.x, result.y];
    }
    const rect = svg?.getBoundingClientRect?.();
    if (!rect || !rect.width) return [event.clientX, event.clientY];
    return [VIEW.x + (event.clientX - rect.left) * VIEW.width / rect.width, VIEW.y + (event.clientY - rect.top) * VIEW.height / rect.height];
  }
  function move(event) {
    const to = toSvg(event);
    const from = last.current;
    if (from) {
      const angle = Math.atan2(to[1] - from[1], to[0] - from[0]) * 180 / Math.PI;
      if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 2) setPointer({ x: to[0], y: to[1], angle });
      else setPointer(current => ({ ...current, x: to[0], y: to[1] }));
    } else setPointer(current => ({ ...current, x: to[0], y: to[1] }));
    if (dragging.current && from) {
      for (const vine of VINES) {
        if (state.current.cuts[vine.id] !== undefined) continue;
        const t = crossingT(vine.points, from, to);
        if (t !== null) cutVine(vine, t);
      }
      for (const bud of BUDS) if (touchesBud(bud, from, to)) cutBud(bud);
      setTrail(points => [...points.slice(-14), to]);
    }
    last.current = to;
  }
  function down(event) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragging.current = true;
    last.current = toSvg(event);
    setTrail([last.current]);
  }
  function up() { dragging.current = false; later(() => setTrail([]), 220); }
  const key = (event, action) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); action(); } };

  return <div className="v21-minigame-body v21-pruning-study">
    <div className="v21-prune2-key" aria-hidden="true"><span><i className="is-dry"/>枯枝 · 剪除</span><span><i className="is-bud"/>花苞 · 保留</span><span className="v21-prune2-count">{4 - remaining} / 4</span></div>
    <svg ref={svgRef} className="v21-prune2" viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} role="group"
      aria-label={`纏繞${name}的植物，剩 ${remaining} 條失控枝條。按住並拖曳剪刀劃過枝條，或用 Tab 選取後按 Enter 剪下。`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (!dragging.current) last.current = null; }}>
      <defs>
        <radialGradient id="v21p-light" cx="46%" cy="34%" r="70%"><stop offset="0" stopColor="#2d3930"/><stop offset=".55" stopColor="#18231e"/><stop offset="1" stopColor="#080e0c"/></radialGradient>
        <linearGradient id="v21p-stem" x1="0" x2="1"><stop offset="0" stopColor="#374939"/><stop offset=".5" stopColor="#829078"/><stop offset="1" stopColor="#455846"/></linearGradient>
        <linearGradient id="v21p-leaf" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#8b9b78"/><stop offset=".48" stopColor="#677a60"/><stop offset="1" stopColor="#344e40"/></linearGradient>
        <linearGradient id="v21p-bud" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#dfcbb7"/><stop offset=".45" stopColor="#c39b95"/><stop offset="1" stopColor="#795752"/></linearGradient>
        <linearGradient id="v21p-pot" x1="0" x2="1"><stop offset="0" stopColor="#354641"/><stop offset=".32" stopColor="#738077"/><stop offset=".65" stopColor="#59685f"/><stop offset="1" stopColor="#273a32"/></linearGradient>
        <linearGradient id="v21p-steel" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#c1c5b7"/><stop offset=".45" stopColor="#86958c"/><stop offset=".6" stopColor="#444f4b"/><stop offset="1" stopColor="#a8afa1"/></linearGradient>
        <filter id="v21p-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
      </defs>
      <rect x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height} fill="url(#v21p-light)"/>
      <g className="v21-prune2-glass" aria-hidden="true"><path d="M172 28 L160 315 M280 28 L276 315 M434 28 L444 315 M551 28 L571 315 M120 151 Q350 143 580 151 M120 311 Q350 301 580 311"/><path className="v21-prune2-condensation" d="M183 68 l-1 32 M192 62 l-1 9 M451 51 l2 49 M460 91 l1 14 M533 134 l3 33 M264 207 l-1 13"/></g>
      <path className="v21-prune2-table" d="M120 328 Q340 315 580 326 L580 360 L120 360 Z"/>
      <ellipse cx="323" cy="350" rx="107" ry="8" fill="#030906" opacity=".65"/>

      {/* 盆栽 */}
      <g className="v21-prune2-pot" aria-hidden="true">
        <path d="M262 300 Q320 309 378 300 L367 346 Q320 358 274 346 Z" fill="url(#v21p-pot)"/>
        <path className="v21-prune2-pot-rim" d="M258 291 Q320 280 382 291 L380 304 Q318 315 259 303 Z"/>
        <ellipse cx="320" cy="292" rx="57" ry="7" fill="#161e17"/>
        <path className="v21-prune2-soil" d="M270 293 l12 -2 m7 4 l9 -3 m3 1 l11 2 m13 -4 l8 2 m12 0 l9 -2 m7 4 l7 -2"/>
        <path className="v21-prune2-pot-etch" d="M273 311 L279 341 M283 315 L286 340 M362 311 L357 340 M279 346 Q319 356 365 345 M333 306 l-5 12 5 7 -6 11 M329 318 l-8 3"/>
        <path className="v21-prune2-pot-label" d="M297 318 l34 -1 -1 17 -34 1 Z"/>
        <path className="v21-prune2-pot-script" d="M303 324 l19 -1 m-18 5 l12 0 m3 -1 l4 0"/>
      </g>

      {/* 淡色乾裂邊緣使枯枝在暗處可辨，沒有霓虹提示。 */}
      {VINES.map(vine => cuts[vine.id] === undefined && <path key={`glow-${vine.id}`} className="v21-prune2-glow" d={pathOf(vine.points)} aria-hidden="true"/>)}

      {/* 主莖與健康枝葉 */}
      <path d={taperedPath([[320, 302], [316, 230], [328, 160], [318, 60]], 16, 5)} fill="url(#v21p-stem)"/>
      {[[319, 240], [323, 180], [319, 118]].map(([x, y]) => <ellipse key={y} cx={x} cy={y} rx="6" ry="2.5" className="v21-prune2-node"/>)}
      <path d={taperedPath(BUDS[0].branch, 6, 2.5)} fill="#6a7d5e"/>
      {LEAVES.map(([x, y, angle, size]) => <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${angle}) scale(${size})`} aria-hidden="true"><path className="v21-prune2-leaf" d="M0 0 C7 -8 10 -12 18 -11 L23 -13 C32 -11 37 -5 44 -2 C34 5 29 12 20 9 L16 11 C7 9 5 4 0 0 Z"/><path className="v21-prune2-leaf-vein" d="M2 0 Q21 -2 41 -2 M10 -1 L15 -8 M17 -2 L25 -8 M26 -2 L32 -6 M12 -1 L17 6 M22 -2 L27 5 M31 -2 L34 1"/></g>)}

      {/* 失控枝條：已剪的留下殘段，剪下的那段掉落 */}
      {VINES.map((vine, index) => {
        const t = cuts[vine.id];
        if (t === undefined) {
          return <g key={vine.id} className="v21-prune2-vine" tabIndex={0} role="button" aria-label={`失控枝條 ${index + 1}`}
            onKeyDown={event => key(event, () => cutVine(vine, 0.5))}>
            <path className="v21-prune2-hit" d={pathOf(vine.points)}/>
            <path className="v21-prune2-bark" d={taperedPath(vine.points, ...VINE_WIDTH)}/>
            <path className="v21-prune2-bark-grain" d={pathOf(vine.points)} aria-hidden="true"/>
            <g className="v21-prune2-thorns">{thorns(vine.points)}</g>
            {deadLeaves(vine.points)}
          </g>;
        }
        const [stub, piece] = splitBezier(vine.points, t);
        const [cx, cy] = piece[0];
        return <g key={vine.id} aria-hidden="true">
          <path className="v21-prune2-stub" d={taperedPath(stub, VINE_WIDTH[0], widthAt(t))}/>
          <path className="v21-prune2-cutface" d={`M${cx - 3} ${cy - 3} L${cx + 3} ${cy + 3}`}/>
          {deadLeaves(vine.points, 0, leaf => leaf < t)}
          <g className="v21-prune2-fall" style={{ transformBox: 'view-box', transformOrigin: `${cx}px ${cy}px`, '--fall-turn': `${index % 2 ? 28 : -28}deg` }}>
            <path className="v21-prune2-bark" d={taperedPath(piece, widthAt(t), VINE_WIDTH[1])}/>
            {deadLeaves(vine.points, t)}
          </g>
        </g>;
      })}

      {/* 花苞 */}
      {BUDS.map((bud, index) => {
        const gone = budsCut.includes(bud.id);
        return <g key={bud.id} className={`v21-prune2-bud${gone ? ' is-cut' : ''}`} tabIndex={gone ? -1 : 0} role="button" aria-label={`花苞 ${index + 1}`} aria-disabled={gone}
          transform={`translate(${bud.x} ${bud.y})`} onKeyDown={event => key(event, () => cutBud(bud))}>
          <path className="v21-prune2-sepal" d="M-11 8 Q0 2 11 8 Q4 16 0 18 Q-4 16 -11 8 Z"/>
          <path d={`M0 ${-bud.r} C${bud.r * .9} ${-bud.r * .4} ${bud.r * .8} ${bud.r * .5} 0 ${bud.r * .7} C${-bud.r * .8} ${bud.r * .5} ${-bud.r * .9} ${-bud.r * .4} 0 ${-bud.r} Z`} fill="url(#v21p-bud)"/>
          <path className="v21-prune2-bud-line" d={`M0 ${-bud.r + 3} Q2 0 0 ${bud.r * .6} M-2 ${-bud.r + 5} Q-10 -1 -2 7 M3 -9 Q8 -2 3 5`}/>
          <path className="v21-prune2-bud-highlight" d="M-2 -11 Q-7 -6 -6 -2"/>
        </g>;
      })}

      <rect className="v21-prune2-paper" x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height} filter="url(#v21p-grain)" aria-hidden="true"/>

      {/* 剪刀軌跡、火花與剪刀 */}
      {trail.length > 1 && <polyline className="v21-prune2-trail" points={trail.map(p => p.join(',')).join(' ')}/>}
      {sparks.map(spark => <g key={spark.id} className="v21-prune2-spark" transform={`translate(${spark.x} ${spark.y})`}>
        {[0, 60, 120, 180, 240, 300].map(a => <path key={a} d="M6 0 L13 0" transform={`rotate(${a})`}/>)}
      </g>)}
      <Scissors x={pointer.x} y={pointer.y} angle={pointer.angle} closed={closed}/>
    </svg>
    <p className="v21-minigame-message" aria-live="polite" aria-atomic="true">{message}{budsCut.length > 0 && message ? `（誤剪 ${budsCut.length}）` : ''}</p>
  </div>;
}

import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import {BUDS,VINES,bezier,crossingT,PruneGame,splitBezier,touchesBud} from './V21PruneGame.jsx';

// jsdom 沒有 PointerEvent，補一個帶座標的版本讓拖曳測試能取得 clientX／clientY。
if(!window.PointerEvent)window.PointerEvent=class extends MouseEvent{constructor(type,init={}){super(type,init);this.pointerId=init.pointerId??1;}};
afterEach(()=>{cleanup();vi.useRealTimers();});

it('劃過枝條的線段會得到切點，平行或太靠近主莖的不算',()=>{
  const vine=VINES[0];
  const [x,y]=bezier(vine.points,0.6);
  expect(crossingT(vine.points,[x,y-30],[x,y+30])).toBeGreaterThan(0.5);
  expect(crossingT(vine.points,[x-60,y-80],[x+60,y-80])).toBeNull();
  const [bx,by]=bezier(vine.points,0.05);
  expect(crossingT(vine.points,[bx,by-20],[bx,by+20])).toBeNull();
});
it('切開的兩段曲線在切點相接',()=>{
  const [a,b]=splitBezier(VINES[1].points,0.4);
  expect(a[3]).toEqual(b[0]);
  const [x,y]=bezier(VINES[1].points,0.4);
  expect(a[3][0]).toBeCloseTo(x);expect(a[3][1]).toBeCloseTo(y);
});
it('劃過花苞判定為誤剪',()=>{
  const bud=BUDS[0];
  expect(touchesBud(bud,[bud.x-30,bud.y],[bud.x+30,bud.y])).toBe(true);
  expect(touchesBud(bud,[bud.x-30,bud.y+40],[bud.x+30,bud.y+40])).toBe(false);
});
it('按住拖曳剪刀劃過四條枝條即完成，結果為乾淨',async()=>{
  vi.useFakeTimers();
  const onDone=vi.fn();
  const {container}=render(<PruneGame name="沈霧" onDone={onDone}/>);
  const svg=container.querySelector('svg');
  for(const vine of VINES){
    const [x,y]=bezier(vine.points,0.7);
    fireEvent.pointerDown(svg,{clientX:x,clientY:y-25,pointerId:1});
    fireEvent.pointerMove(svg,{clientX:x,clientY:y+25,pointerId:1});
    fireEvent.pointerUp(svg,{clientX:x,clientY:y+25,pointerId:1});
  }
  expect(screen.queryAllByRole('button',{name:/失控枝條/})).toHaveLength(0);
  await act(async()=>{vi.advanceTimersByTime(1400);});
  expect(onDone).toHaveBeenCalledWith('clean');
});
it('只移動不按住不會剪',()=>{
  const {container}=render(<PruneGame name="沈霧" onDone={()=>{}}/>);
  const svg=container.querySelector('svg');
  const [x,y]=bezier(VINES[0].points,0.7);
  fireEvent.pointerMove(svg,{clientX:x,clientY:y-25});
  fireEvent.pointerMove(svg,{clientX:x,clientY:y+25});
  expect(screen.getAllByRole('button',{name:/失控枝條/})).toHaveLength(4);
});

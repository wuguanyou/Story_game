import {expect,it} from 'vitest';
import {accessibleRooms,normalizeWardLocation,commandRoom} from './wardLayout.js';
const game=(phase='care',day=1,availableCommands=[])=>({state:{phase,day},availableCommands});
it('照護與核心指令綁定同一病房，裝置指令只在設備室',()=>{
  expect(commandRoom({type:'action',patient:'B'})).toBe('B');
  expect(commandRoom({type:'core',core:'K3'})).toBe('C');
  expect(commandRoom({type:'mother'})).toBe('device');
  expect(commandRoom({type:'advance'})).toBeNull();
});
it('一般日可以查看三間病房，救援與設備室依後端可用指令開放',()=>{
  expect(accessibleRooms(game())).toEqual(['A','B','C']);
  expect(accessibleRooms(game('main'))).toEqual([]);
  expect(accessibleRooms(game('rescue',6,[{type:'rescue',patient:'C'}]))).toEqual(['C']);
  expect(accessibleRooms(game('mother',6,[{type:'mother',plan:'shutdown'}]))).toEqual(['device']);
});
it('換日清除舊房間，後續救援轉至正確走廊，損壞的位置安全回退',()=>{
  const old={day:1,corridor:'east',room:'C'};
  expect(normalizeWardLocation(game('main',2),old)).toEqual({day:2,corridor:'west',room:null});
  expect(normalizeWardLocation(game('rescue',6,[{type:'rescue',patient:'C'}]),{day:6,corridor:'west',room:'B'})).toEqual({day:6,corridor:'east',room:null});
  expect(normalizeWardLocation(game(),{day:1,corridor:'missing',room:'X'})).toEqual({day:1,corridor:'west',room:null});
  expect(normalizeWardLocation(game(),{day:1,corridor:'east',room:'A'})).toEqual({day:1,corridor:'west',room:null});
  expect(normalizeWardLocation(game(),old)).toEqual(old);
});

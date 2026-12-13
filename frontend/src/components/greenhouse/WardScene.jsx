import React, { useId, useState } from 'react';
import { WARD_ROOMS } from './wardLayout.js';

function Definitions({ id, accent = '#b6c9bd' }) {
  return <defs>
    <linearGradient id={`${id}-wall`} x2="1" y2="1"><stop stopColor="#202d2c"/><stop offset="1" stopColor="#0b1516"/></linearGradient>
    <linearGradient id={`${id}-floor`} x2="0" y2="1"><stop stopColor="#26332f"/><stop offset="1" stopColor="#070f10"/></linearGradient>
    <radialGradient id={`${id}-light`}><stop stopColor={accent} stopOpacity=".22"/><stop offset="1" stopColor={accent} stopOpacity="0"/></radialGradient>
    <linearGradient id={`${id}-glass`} x2="1" y2="1"><stop stopColor={accent} stopOpacity=".23"/><stop offset="1" stopColor="#142b2b" stopOpacity=".1"/></linearGradient>
    <pattern id={`${id}-hatch`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><path d="M0 0V9" stroke={accent} strokeOpacity=".035"/></pattern>
    <filter id={`${id}-glow`} x="-100%" y="-200%" width="300%" height="500%"><feGaussianBlur stdDeviation="12"/></filter>
  </defs>;
}

function Door({ room, side, available, onEnter, crisis }) {
  const left = side === 'left';
  // Coordinates in the corridor viewBox (1200 × 797.5).
  const vertices = left
    ? [[140,112.5], [255,200], [255,755], [140,796.25]]
    : [[868.75,230], [968.75,127.5], [968.75,796.25], [868.75,727.5]];
  const outline = vertices.map(p => p.join(',')).join(' ');
  // Draw only short corner marks, without moving the original hit area.
  const toward = (a, b) => {
    const length = Math.hypot(b[0]-a[0], b[1]-a[1]);
    const t = Math.min(20 / length, .3);
    return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t].join(',');
  };
  const corners = vertices.map((p, i) =>
    `M${toward(p, vertices[(i+3)%4])} L${p.join(',')} L${toward(p, vertices[(i+1)%4])}`
  ).join(' ');
  const x = left ? 197.5 : 918.75;
  const color = crisis && available ? '#dcb49b' : '#b6c9a8';
  return <g className={`ward-door${available ? ' is-available' : ' is-locked'}`} role="button" tabIndex={0}
    aria-label={`進入${room.name}`} aria-disabled={!available}
    onClick={() => available && onEnter?.(room.id)}
    onKeyDown={event => { if (['Enter', ' '].includes(event.key)) { event.preventDefault(); if (available) onEnter?.(room.id); } }}>
    <title>{room.name+(available ? '，可進入' : '，目前未開放')}</title>
    {/* Invisible clickable door area. */}
    <polygon points={outline} fill="transparent" pointerEvents="all"/>
    <path className="ward-door-corners" d={corners} fill="none" stroke={color} strokeWidth="1.8" pointerEvents="none"/>
    {/* Floating nameplate, matching the existing dark green interface. */}
    <g className="ward-door-sign" transform={`translate(${x} 375)`} textAnchor="middle">
      <rect className="ward-door-sign-bg" x="-78" y="-43" width="156" height="86" rx="1" fill="#091614" fillOpacity=".58" stroke="none"/>
      <path d="M-78 -43H78M-78 43H78" stroke={color} strokeOpacity=".65" strokeWidth="1" pointerEvents="none"/>
      <text x="0" y="-23" fill={color} fontSize="12" letterSpacing="3" pointerEvents="none">{room.number}</text>
      <text className="ward-door-sign-name" x="0" y="3" fill="#e1e9d7" fontSize="19" letterSpacing="2" pointerEvents="none">{room.name}</text>
      <text x="0" y="27" fill={color} fontSize="11" letterSpacing="1.5" pointerEvents="none">{available ? (crisis ? '救援入口' : '進入房間 ›') : '暫未開放'}</text>
    </g>
  </g>;
}

export function CorridorScene({ corridor = 'west', availableRooms = [], onEnter, onTurn, crisis = false, disabled = false }) {
  const [backgroundPath, setBackgroundPath] = useState('/assets/backgrounds/corridor-west.png');
  const rooms = corridor === 'west' ? ['A', 'B'] : ['C', 'device'];
  const next = corridor === 'west' ? 'east' : 'west';
  const turnLabel = corridor === 'west' ? '前往東側走廊' : '返回西側走廊';
  return <svg className="ward-scene ward-corridor" viewBox="0 0 1200 797.5" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" aria-label={corridor === 'west' ? '西側走廊：101 與 102 病房' : '東側走廊：103 病房與設備室'}>
    <rect width="1200" height="797.5" fill="#0b1415"/>
    {/* Both corridors share this background so the door coordinates remain aligned. */}
    <image href={backgroundPath} x="0" y="0" width="1200" height="797.5"
      preserveAspectRatio="xMidYMid meet" pointerEvents="none"
      onError={() => { if (backgroundPath.endsWith('.png')) setBackgroundPath('/assets/backgrounds/corridor-west.webp'); }}/>
    <Door room={WARD_ROOMS[rooms[0]]} side="left" available={availableRooms.includes(rooms[0])} onEnter={onEnter} crisis={crisis}/>
    <Door room={WARD_ROOMS[rooms[1]]} side="right" available={availableRooms.includes(rooms[1])} onEnter={onEnter} crisis={crisis}/>
    <g className="ward-turn" role="button" tabIndex={0} aria-label={turnLabel} aria-disabled={disabled} onClick={()=>!disabled&&onTurn?.(next)} onKeyDown={event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();if(!disabled)onTurn?.(next);}}}>
      <rect x="493" y="605" width="214" height="72" rx="2" fill="#091614" fillOpacity=".8" stroke="#9aaf8e" strokeOpacity=".3"/>
      <path d={next==='east'?'M560 630H638M623 618L638 630L623 642':'M638 630H560M575 618L560 630L575 642'} fill="none" stroke="#c7d7bb" strokeWidth="2"/>
      <text x="600" y="661" fill="#c7d7bb" textAnchor="middle" fontSize="16" letterSpacing="2">{next==='east'?'轉角・東側走廊':'返回・西側走廊'}</text>
    </g>
  </svg>;
}

function Plant({ x, y, accent, tall = false }) {
  return <g transform={`translate(${x} ${y})`} stroke={accent} strokeOpacity=".58" strokeWidth="1.5" fill="none">
    <path d="M-25 0H25L17 45H-17ZM-29 0Q0 10 29 0Q0 -9 -29 0M0 0Q-10 -48 10 -100M0 -25Q30 -70 42 -71M-3 -42Q-37 -63 -43 -80"/>
    <path d="M8 -80Q-16 -111 -24 -90Q-20 -71 8 -80M13 -91Q35 -119 43 -99Q38 -82 13 -91M24 -49Q53 -71 54 -48Q43 -30 24 -49M-18 -55Q-50 -47 -46 -69Q-32 -84 -18 -55" fill={accent} fillOpacity=".08"/>
    {tall&&<path d="M10 -100Q-8 -130 3 -163M3 -142Q-24 -169 -29 -146Q-18 -129 3 -142M3 -160Q24 -187 29 -163Q23 -150 3 -160"/>}
  </g>;
}

export function RoomScene({ room = 'A' }) {
  const id = 'room' + useId().replace(/\W/g, '');
  const info = WARD_ROOMS[room] ?? WARD_ROOMS.A;
  const device = room === 'device';
  return <svg className="ward-scene ward-interior" viewBox="0 0 1200 760" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-label={`${info.name}・2.5D 室內草圖`}>
    <Definitions id={id} accent={info.accent}/>
    <rect width="1200" height="760" fill="#0b1416"/>
    <path d="M0 0L280 120V500L0 760ZM1200 0L1060 120V500L1200 760Z" fill={`url(#${id}-wall)`}/>
    <path d="M280 120H1060V500H280Z" fill="#1a2828"/>
    <path d="M0 760L280 500H1060L1200 760Z" fill={`url(#${id}-floor)`}/>
    <path d="M0 0H1200L1060 120H280Z" fill="#172320"/>
    <g stroke={info.accent} strokeOpacity=".16" fill="none"><path d="M0 0L280 120H1060L1200 0M0 760L280 500H1060L1200 760M280 120V500M1060 120V500M280 395H1060M280 405H1060"/>
      {[60,250,440,630,820,1010,1200].map(x=><path key={x} d={`M650 360L${x} 760`}/>)}
      {[535,590,665].map(y=><path key={y} d={`M0 ${y}H1200`}/>)}
    </g>
    <rect width="1200" height="760" fill={`url(#${id}-hatch)`}/>
    <ellipse cx="790" cy="310" rx="510" ry="410" fill={`url(#${id}-light)`}/>
    <g stroke={info.accent} strokeOpacity=".5" fill="none" strokeWidth="1.3">
      <path d="M65 165L219 211V543L65 680ZM80 185L203 222V537L80 651"/>
      <path d="M166 420L190 413" strokeWidth="4"/>
      <path d="M715 166H1010V373H715Z" fill={`url(#${id}-glass)`}/>
      <path d="M730 180H995V358H730ZM860 180V358M730 270H995"/>
      {room==='A'&&[195,213,231,249,285,303,321,339].map(y=><path key={y} d={`M730 ${y}H995`} strokeOpacity=".28"/>)}
      <path d="M379 69H717L740 79H404Z" fill={info.accent} fillOpacity=".18"/>
    </g>
    {device ? <g stroke={info.accent} strokeOpacity=".65" strokeWidth="1.5">
      <path d="M395 450L790 441L924 557L460 582Z" fill="#162220"/><path d="M460 582L924 557V646L460 695Z" fill="#101c1b"/><path d="M395 450L460 582V695L395 546Z" fill="#0d1718"/>
      <path d="M520 284H804V460H520Z" fill="#101b1d"/><path d="M539 303H785V421H539Z" fill={`url(#${id}-glass)`}/>
      <path d="M550 374L584 374L601 341L622 399L641 356L658 374H775" fill="none"/>
      {[535,586,637,688,739].map(x=><circle key={x} cx={x} cy="502" r="9" fill="#26372c"/>)}
      <path d="M911 210V493M937 210V493M911 225H937M911 286H937M911 347H937M911 408H937" fill="none"/>
      <Plant x={965} y={463} accent={info.accent} tall/>
      <text x="663" y="448" fill={info.accent} fontSize="13" textAnchor="middle" letterSpacing="4">CONTROL / B01</text>
    </g> : <>
      <g stroke={info.accent} strokeOpacity=".58" strokeWidth="1.5">
        <path d="M360 375L577 362L774 558L469 596Z" fill="#263633"/>
        <path d="M360 375V411L469 641V596ZM469 596L774 558V601L469 641Z" fill="#172322"/>
        <path d="M373 372L576 361L636 418L402 438Z" fill="#3b4a40" fillOpacity=".6"/>
        <path d="M397 440L638 420L746 544L472 576Z" fill={info.accent} fillOpacity=".12"/>
        <path d="M351 397V326L571 312V365M462 633V560L782 519V596M365 414V471M766 599V656M464 639V686" fill="none"/>
        <path d="M363 346L570 334M477 579L769 541" fill="none"/>
        <path d="M837 417L965 411L1000 459L856 470Z" fill="#24312b"/><path d="M856 470L1000 459V576L856 600Z" fill="#17231f"/><path d="M837 417L856 470V600L837 540Z" fill="#11201c"/>
        <path d="M867 502L984 487M920 490V507M920 541V556" fill="none"/>
        <path d="M319 257V500M303 281H335M319 500L296 523M319 500L342 523" fill="none"/>
        <rect x="307" y="294" width="24" height="47" rx="3" fill={info.accent} fillOpacity=".1"/>
      </g>
      {room==='A'&&<g stroke={info.accent} strokeOpacity=".24" fill="none"><path d="M296 156H640M309 159V333M333 159V326M357 159V323M381 159V319"/><path d="M296 168Q327 180 349 168Q372 182 393 169V307L296 330Z" fill={info.accent} fillOpacity=".07"/></g>}
      {room==='B'&&<g stroke={info.accent} strokeOpacity=".4" fill="none"><path d="M1030 157V483M1002 203H1054M1002 254H1054M1002 305H1054M1002 356H1054M1002 407H1054"/><Plant x={1030} y={463} accent={info.accent} tall/></g>}
      {room==='C'&&<g stroke={info.accent} strokeOpacity=".5" fill="none"><path d="M869 365L918 360V409L869 418Z" fill="#26342a"/><path d="M878 375L908 371V401L878 407Z"/><path d="M1050 454L1101 447L1124 479L1061 490Z M1061 490V554M1124 479V536"/></g>}
      <Plant x={940} y={410} accent={info.accent} tall={room==='B'}/>
    </>}
    <text x="300" y="150" fill={info.accent} fillOpacity=".65" fontSize="13" letterSpacing="5">{info.number} / {device?'EQUIPMENT':'PATIENT ROOM'}</text>
    <path d="M26 727H100M26 727V654M1100 727H1174V654" fill="none" stroke={info.accent} strokeOpacity=".22"/>
  </svg>;
}

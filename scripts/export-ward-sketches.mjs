import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mkdir, writeFile } from 'node:fs/promises';
import { CorridorScene, RoomScene } from '../frontend/src/components/greenhouse/WardScene.jsx';
const directory=new URL('../frontend/public/assets/ward-sketches/',import.meta.url);
await mkdir(directory,{recursive:true});
const sketches=[
  ['corridor-west',CorridorScene,{corridor:'west',availableRooms:['A','B']}],
  ['corridor-east',CorridorScene,{corridor:'east',availableRooms:['C','device']}],
  ...['A','B','C','device'].map(room=>['room-'+room.toLowerCase(),RoomScene,{room}]),
];
for(const [name,component,props] of sketches){
  const markup=renderToStaticMarkup(React.createElement(component,props));
  const styled=markup.replace('><defs>', '><style>.ward-door,.ward-turn{cursor:pointer}.ward-door.is-available:hover .ward-door-halo{fill-opacity:.24}</style><defs>');
  await writeFile(new URL(name+'.svg',directory),'<?xml version="1.0" encoding="UTF-8"?>\n'+styled+'\n');
}
console.log('Exported six native SVG corridor and room sketches.');

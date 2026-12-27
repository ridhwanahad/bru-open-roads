import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {customers,type Customer} from './customers.ts';

const colours=['#20a294','#cf4563','#fc9828','#604db2','#e95a32','#479ae2','#377279','#d8508b','#2357aa','#008a88','#d1a121','#95457d'];
const skins=['#d79565','#ffca95','#b77954','#edb480','#cf8a59'];
const scarf=[1,3,7,11];
const glasses=[1,4,6,8,10];

export function portrait(name:Customer){
  const i=Object.keys(customers).indexOf(name);
  const colour=colours[i],skin=skins[i%skins.length];
  const hair=['#32252b','#4e2c22','#182139'][i%3];
  const head=scarf.includes(i)
    ?`<path fill="${colour}" d="M9 55Q13 43 13 28C13 0 51 0 51 28Q51 43 55 55L32 62Z"/>`
    :`<circle cx="32" cy="26" r="20" fill="${hair}"/>`;
  const brow=[1,2,8].includes(i)?'M20 25l8 3M36 28l8-3':'M20 26q4-3 8-1M36 25q4-2 8 1';
  const smile=i===6?'M27 41h10':i===9?'M28 43q4-5 8 0':i===1?'M27 42l9-2':'M25 39q7 10 14 0Z';
  return `<svg class="portrait" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="30" fill="#ffe7b2"/>
    <ellipse fill="${colour}" cx="32" cy="65" rx="27" ry="17"/>
    ${head}
    <rect x="16" y="13" width="32" height="38" rx="16" fill="${skin}"/>
    <path d="M14 27Q12 5 32 6T50 27Q41 22 36 15Q29 23 14 27" fill="${scarf.includes(i)?colour:hair}"/>
    ${[2,4,10].includes(i)?`<path d="M12 22Q15 3 32 3T52 21L59 24L13 23Z" fill="${colour}"/><path d="M34 21h23" stroke="#182139" stroke-width="3"/>`:''}
    <g fill="#31222b"><circle cx="25" cy="32" r="2"/><circle cx="39" cy="32" r="2"/></g>
    <g stroke="#31222b" stroke-width="2" stroke-linecap="round" fill="none">
      <path d="${brow}"/><path d="${smile}" fill="#fff"/>
      ${glasses.includes(i)?'<circle cx="24" cy="32" r="6"/><circle cx="40" cy="32" r="6"/><path d="M30 32h4"/>':''}
    </g>
    ${i===0||i===8?'<path d="M23 39Q32 31 41 39Q38 41 32 38Q26 41 23 39" fill="#43292b"/>':''}
  </svg>`;
}

// Vertex colours let the body and its waving arm each render in a single draw.
export function resident(i:number){
  const root=new T.Group(),arm=new T.Group(),surface=new T.MeshStandardMaterial();
  const skin=skins[i%skins.length],shirt=colours[i],dark='#20283c';
  const parts:T.BufferGeometry[]=[];
  function ball(x:number,y:number,z:number,w:number,h:number,d:number,colour:string){
    const g=new T.SphereGeometry(1,10,7).scale(w,h,d).translate(x,y,z);
    const rgb=new T.Color(colour),values=[];
    for(let k=0;k<g.attributes.position.count;k++)values.push(rgb.r,rgb.g,rgb.b);
    g.setAttribute('color',new T.Float32BufferAttribute(values,3));parts.push(g);
  }
  function bake(parent:T.Group){
    parent.add(new T.Mesh(mergeGeometries(parts)!,surface));
    parts.forEach(g=>g.dispose());parts.length=0;
  }
  surface.vertexColors=true;
  for(const side of [-1,1]){
    ball(side*.12,.4,0,.103,.38,.1,dark);
    ball(side*.12,.084,.04,.115,.08,.16,'#f5e8c9');
    ball(side*.074,1.49,.182,.021,.024,.016,dark);
  }
  ball(0,.97,0,.261,.425,.19,shirt);
  ball(0,1.47,0,.20,.232,.19,skin);
  ball(0,1.58,-.04,.218,.174,.193,scarf.includes(i)?shirt:dark);
  if(scarf.includes(i))ball(0,1.35,-.067,.235,.264,.198,shirt);
  if([2,4,10].includes(i))ball(0,1.65,.082,.23,.061,.25,shirt);
  ball(0,1.39,.18,.05,.012,.012,dark);
  ball(-.27,1,0,.084,.25,.09,shirt);
  ball(-.27,.75,0,.072,.105,.07,skin);
  bake(root);
  ball(0,-.18,0,.086,.23,.09,shirt);ball(0,-.4,0,.077,.102,.07,skin);
  bake(arm);arm.position.set(.24,1.19,0);root.add(arm);
  root.scale.setScalar(.94+(i%5)*.03);
  return {root,arm};
}

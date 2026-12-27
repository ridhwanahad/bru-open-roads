import {defaults,cars,paints,type Stats} from './simulation.ts';
import {career} from './career.ts';
export function migrate(s:Stats):Stats {
  // Pre-fleet upgrades replaced the active car. Restore access to earlier tiers.
  const car=Number.isInteger(s.car)&&cars[s.car]?s.car:0;
  const owned=Array.isArray(s.owned)?s.owned.filter(i=>Number.isInteger(i)&&cars[i]):cars.map((_,i)=>i).slice(0,car+1);
  const paint=Number.isInteger(s.paint)&&s.paint>=0&&s.paint<paints.length?s.paint:0;
  return {...structuredClone(defaults),...s,car,owned:[...new Set([0,...owned,car])],paint,tips:Number.isSafeInteger(s.tips)?s.tips:0,career:s.career??career(s.completed),guided:s.guided??(s.completed>0)};
}
const KEY='bru-open-roads-v1';
function valid(v:unknown):v is Stats{return !!v&&typeof v==='object'&&Number.isFinite((v as Stats).cash)&&(v as Stats).cash>=0
  &&Number.isSafeInteger((v as Stats).completed)&&(v as Stats).completed>=0
  &&Array.isArray((v as Stats).history)&&typeof (v as Stats).company==='string'
  &&['fuel','condition','rating','car','time'].every(k=>Number.isFinite((v as Record<string,unknown>)[k]))
  &&(!(v as Stats).career||Array.isArray((v as Stats).career.services)&&Number.isSafeInteger((v as Stats).career.xp))}
export async function load():Promise<Stats> {try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(valid(v))return migrate(v);}catch{}
 try{const backed=await new Promise<unknown>(resolve=>{const rq=indexedDB.open(KEY,1);let finished=false;const finish=(v:unknown)=>{if(!finished){finished=true;resolve(v)}};setTimeout(()=>finish(null),700);rq.onupgradeneeded=()=>rq.result.createObjectStore('save');rq.onerror=()=>finish(null);rq.onsuccess=()=>{const db=rq.result;try{const req=db.transaction('save').objectStore('save').get('main');req.onsuccess=()=>{finish(req.result);db.close()};req.onerror=()=>{finish(null);db.close()}}catch{finish(null);db.close()}}});if(valid(backed))return migrate(backed)}catch{}return structuredClone(defaults)}
export function save(stats:Stats){try{localStorage.setItem(KEY,JSON.stringify(stats));}catch{}try{const rq=indexedDB.open(KEY,1);rq.onupgradeneeded=()=>rq.result.createObjectStore('save');rq.onsuccess=()=>{const db=rq.result;let tx=db.transaction('save','readwrite');tx.objectStore('save').put(stats,'main');tx.oncomplete=()=>db.close()}}catch{}}

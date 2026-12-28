import {defaults,cars,paints,type Stats} from './simulation.ts';
import {career} from './career.ts';
export function migrate(s:Stats):Stats {
  // Pre-fleet upgrades replaced the active car. Restore access to earlier tiers.
  const car=Number.isInteger(s.car)&&cars[s.car]?s.car:0;
  const owned=Array.isArray(s.owned)?s.owned.filter(i=>Number.isInteger(i)&&cars[i]):cars.map((_,i)=>i).slice(0,car+1);
  const paint=Number.isInteger(s.paint)&&s.paint>=0&&s.paint<paints.length?s.paint:0;
  const clean=structuredClone(defaults);
  for(const key of Object.keys(clean) as (keyof Stats)[]){
    if(Object.hasOwn(s,key))Object.assign(clean,{[key]:s[key]});
  }
  const daily=s.daily&&typeof s.daily.day==='string'&&Number.isSafeInteger(s.daily.count)&&s.daily.count>=0?s.daily:{day:'',count:0};
  return {...clean,daily,car,owned:[...new Set([0,...owned,car])],paint,tips:Number.isSafeInteger(s.tips)?s.tips:0,career:s.career??career(s.completed),guided:s.guided??(s.completed>0)};
}
const KEY='bru-open-roads-v1';
export function valid(v:unknown):v is Stats{return !!v&&typeof v==='object'&&Number.isFinite((v as Stats).cash)&&(v as Stats).cash>=0
  &&Number.isSafeInteger((v as Stats).completed)&&(v as Stats).completed>=0
  &&Array.isArray((v as Stats).history)&&(v as Stats).history.every(h=>h&&typeof h.label==='string'&&Number.isFinite(h.delta))&&typeof (v as Stats).company==='string'
  &&['fuel','condition','rating','car','time'].every(k=>Number.isFinite((v as Record<string,unknown>)[k]))
  &&(!(v as Stats).career||Array.isArray((v as Stats).career.services)&&Number.isSafeInteger((v as Stats).career.xp))}

import {people,type Simulation,type Job,type Service} from './simulation.ts';
import {greetings} from './customers.ts';
import type {Point} from './world.ts';

export type Preferences={lesson:number,lang:string,muted:boolean};
export function checkpoint(sim:Simulation,prefs:Preferences){
  const {active,p,heading,weather,weatherClock,cleanJob,beeps}=sim;
  return {...structuredClone(sim.stats),savedAt:Date.now(),drive:{
    version:1,online:sim.bookings.online,destination:sim.destination,incident:sim.incident,offRoadTime:sim.offRoadTime,p:[...p] as Point,heading,weather,weatherClock,...prefs,
    mission:active?{job:{...active},phase:sim.phase,beeps,cleanJob,
      from:sim.net.data.stops[active.from].name,to:sim.net.data.stops[active.to].name,
      elapsed:sim.now-sim.lastJobTime,chat:sim.chatAt===Infinity?null:Math.max(0,sim.chatAt-sim.now)}:null
  }};
}
export type Snapshot=ReturnType<typeof checkpoint>;
type Stored=Stats&Partial<Pick<Snapshot,'savedAt'|'drive'>>;
const bounded=(x:number,max:number)=>Number.isFinite(x)&&x>=0&&x<=max;
const services:Service[]=['Ride','Food','Express','Logistics'];
export function restore(sim:Simulation,s:Stored){
  sim.stats=migrate(s);sim.generate();
  const d=s.drive;
  if(!d||d.version!==1||!Array.isArray(d.p)||d.p.length!==2||
     !bounded(Math.abs(d.p[0]),588)||!bounded(Math.abs(d.p[1]),738)||
     !d.p.every(Number.isFinite)||!Number.isFinite(d.heading))return null;
  const road=sim.net.nearestRoad(d.p);
  const water=sim.net.inOpenWater(d.p,road);
  if(road.d>38||sim.net.blocked(d.p)||water&&d.incident!=='water')return null;
  if(d.incident==='water'&&!water)return null;
  const m=d.mission;
  if(m){
    const j:Job=m.job,stops=sim.net.data.stops;
    if(!j||!people.includes(j.person)||!services.includes(j.service)||
      !Number.isSafeInteger(j.from)||!Number.isSafeInteger(j.to)||j.from===j.to||
      !stops[j.from]||!stops[j.to]||stops[j.from].name!==m.from||stops[j.to].name!==m.to||
      !Number.isSafeInteger(j.pay)||!bounded(j.pay,1000)||!Number.isSafeInteger(j.id)||
      (m.phase!=='pickup'&&m.phase!=='drop')||typeof m.cleanJob!=='boolean'||
      !bounded(m.elapsed,1e8)||!Number.isInteger(m.beeps)||!bounded(m.beeps,greetings[j.person][0]))return null;
    sim.active={...j};sim.phase=m.phase;sim.beeps=m.beeps;sim.cleanJob=m.cleanJob;
    sim.lastJobTime=sim.now-m.elapsed;
    sim.chatAt=m.chat!==null&&bounded(m.chat,12)?sim.now+m.chat:Infinity;
    sim.target=sim.stopNode(m.phase==='pickup'?j.from:j.to);
  }
  sim.bookings.setOnline(d.online!==false);
  sim.incident=water?'water':d.incident==='grass'?'grass':null;
  sim.offRoadTime=bounded(d.offRoadTime,2)?d.offRoadTime:0;
  sim.incidentAge=sim.incident?2:0;
  sim.p=[...d.p];sim.heading=d.heading;sim.speed=0;sim.steerInput=0;
  sim.weather=d.weather==='rain'?'rain':'clear';
  sim.weatherClock=bounded(d.weatherClock,95)?d.weatherClock:0;
  if(!m&&d.destination!==null&&Number.isInteger(d.destination)&&sim.net.data.stops[d.destination]){
    sim.destination=d.destination;sim.target=sim.stopNode(d.destination);
  }
  sim.refreshRoute();
  return {lesson:Number.isInteger(d.lesson)&&bounded(d.lesson,4)?d.lesson:0,
    lang:['bn','ms','en'].includes(d.lang)?d.lang:'bn',muted:d.muted===true};
}

// One record contains both the wallet and the journey, including the transition
// from active fare to completed fare. Never save a live reference to mutable state.
let connection:Promise<IDBDatabase>|undefined;
function database(){
  return connection??=new Promise<IDBDatabase>((resolve,reject)=>{
    const rq=indexedDB.open(KEY,1);
    rq.onupgradeneeded=()=>rq.result.createObjectStore('save');
    rq.onerror=rq.onblocked=()=>reject(Error('Local backup unavailable'));
    rq.onsuccess=()=>resolve(rq.result);
  });
}
export async function load():Promise<Stored>{
  let primary:Stored|undefined;
  try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(valid(v))primary=v}catch{}
  try{
    const backup=await Promise.race([
      database().then(db=>new Promise<Stored|undefined>(resolve=>{
        const r=db.transaction('save').objectStore('save').get('main');
        r.onsuccess=()=>resolve(valid(r.result)?r.result:undefined);
        r.onerror=()=>resolve(undefined);
      })),
      new Promise<undefined>(resolve=>setTimeout(resolve,1800))
    ]);
    if(backup&&(!primary||(backup.savedAt??0)>(primary.savedAt??0))){
      try{localStorage.setItem(KEY,JSON.stringify(backup))}catch{}
      return backup;
    }
    // Browsers can abort an asynchronous pagehide transaction. Repair the
    // backup before offering Continue, without changing the save timestamp.
    if(primary?.drive&&primary.savedAt&&(!backup||primary.savedAt>(backup.savedAt??0)))
      await Promise.race([save(primary as Snapshot),new Promise(resolve=>setTimeout(resolve,900))]);
  }catch{}
  return primary??structuredClone(defaults);
}
export async function save(record:Snapshot){
  let stored=false;
  try{localStorage.setItem(KEY,JSON.stringify(record));stored=true}catch{}
  try{
    const db=await database();
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('save','readwrite');
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject();
      tx.objectStore('save').put(record,'main');
    });
    return true;
  }catch{return stored}
}

import {customers,feedback,greetings,smallTalk,type Customer} from './customers.ts';
import {career,reward} from './career.ts';
import {distance,Network,type Point} from './world.ts';
export type Service='Ride'|'Food'|'Express'|'Logistics';
export type Job={id:number,service:Service,person:Customer,from:number,to:number,pay:number,detail:string};
export type NPC={name:Customer,job:string,home:number,work:number,shop:number,mood:string,family:string,income:number,last:string,location:number,need:string};
export type Stats={daily:{day:string,count:number},duck:boolean,owned:number[],paint:number,tips:number,career:ReturnType<typeof career>,guided:boolean,cash:number,fuel:number,condition:number,rating:number,completed:number,car:number,company:string,history:{label:string,delta:number}[],time:number};
export const defaults:Stats={daily:{day:'',count:0},duck:false,owned:[0],paint:0,tips:0,career:career(),guided:false,cash:100,fuel:100,condition:100,rating:5,completed:0,car:0,company:'BRU Transport',history:[],time:600};
export const people=Object.keys(customers) as Customer[];
// Vehicle forward is +Z. A chase camera looking along +Z has screen-right at -X;
// therefore positive player steer (right) must decrease yaw, not increase it.
export const steeringYawDelta=(steer:number,speed:number,dt:number)=>{const v=Math.abs(speed);if(v<.22)return 0;const rate=Math.min(.95,.15+v*.115)/(1+Math.max(0,v-6)*.075);return -steer*dt*rate*(speed<0?-1:1)};
export const cars=[
  {name:'City Hatch',price:0,top:72,color:0xf4b431,accel:7.8,turn:1,length:3.72,style:'Nimble · easy turns'},
  {name:'Sedan Touring',price:140,top:88,color:0x2087a8,accel:9.6,turn:.90,length:4.36,style:'Smooth · long wheelbase'},
  {name:'Cargo Utility',price:240,top:80,color:0xe6e7e9,accel:8.7,turn:.84,length:4.56,style:'Pickup · steady steering'},
  {name:'Cili GT',price:390,top:106,color:0xe3323e,accel:12,turn:1.10,length:4.12,style:'Sport · quick launch'}
];
export const paints=[0,0xefa623,0xc02941,0x166c61,0x65b7ed,0x7549ad,0xeff5f9,0x253240];
export class Simulation {
  beeps=0;
  chatAt=Infinity;
  lastHonk=-1;
  braking=false;
  get atPickup(){
    return this.active&&this.phase==='pickup'&&this.target!==null&&Math.abs(this.speed)<.3
      &&distance(this.p,this.net.data.nodes[this.target])<=12;
  }
  get tipReady(){
    return !!this.active&&this.beeps===greetings[this.active.person][0];
  }
  honk(){
    if(this.now-this.lastHonk<.18)return false;
    this.lastHonk=this.now;
    if(this.active&&this.atPickup&&!this.tipReady){
      const name=this.active.person;
      this.beeps++;
      if(this.tipReady)this.events.push(name+' · '+greetings[name][1]);
    }
    return true;
  }
  stats:Stats=structuredClone(defaults);p:Point;heading=0;speed=0;active:Job|null=null;phase:'pickup'|'drop'='pickup';jobs:Job[]=[];npcs:NPC[]=[];route:number[]=[];target:number|null=null;events:string[]=[];weather:'clear'|'rain'='clear';weatherClock=0;now=0;cleanJob=true;lastImpact=-100;lastJobTime=0;id=1;lastNpcHour=-1;ambientAt=0;offerAt=0;steerInput=0;
  constructor(public net:Network){const s=net.data.stops[0];this.p=[...net.data.nodes[s.node]];const n=net.adj[s.node][0]?.to;if(n!==undefined){let p=net.data.nodes[n];this.heading=Math.atan2(p[0]-this.p[0],p[1]-this.p[1])}this.npcs=people.map((name,i)=>({name,job:['office','vendor','student','courier'][i%4],home:i%net.data.stops.length,work:(i+2)%net.data.stops.length,shop:(i+4)%net.data.stops.length,mood:'santai',family:people[(i+3)%people.length],income:30+i*5,last:'',location:i%net.data.stops.length,need:'ride'}));this.generate();}
  generate(){const sv:Service[]=['Ride','Food','Express','Logistics'];const s=this.net.data.stops;this.jobs=sv.map((service,i)=>{const person=this.npcs[(this.stats.completed+i)%this.npcs.length];let a=person.location,b=(a+1+i)%s.length;if(a===b)b=(b+1)%s.length;if(!this.net.route(s[a].node,s[b].node).length){a=0;b=1}const d=distance(this.net.data.nodes[s[a].node],this.net.data.nodes[s[b].node]);return{id:this.id++,service,person:person.name,from:a,to:b,pay:Math.round(6+d*.025+i*3),detail:['Hantar penumpang','Nasi katok & teh tarik','Dokumen pejabat','Kotak bekalan'][i]};})}
  stopNode(i:number){return this.net.data.stops[i].node}
  choose(id:number){if(this.active)return false;const j=this.jobs.find(j=>j.id===id);if(!j)return false;this.active=j;this.beeps=0;this.cleanJob=true;this.phase='pickup';this.lastJobTime=this.now;this.target=this.stopNode(j.from);this.refreshRoute();this.events.push(j.service==='Ride'?'Assalamualaikum, boleh ambil aku sini?':j.service==='Food'?'Sekajap ah, alum siap makanannya.':'Bah, barang sudah ready.');return true}
  decline(id:number){this.jobs=this.jobs.filter(j=>j.id!==id);if(!this.jobs.length)this.generate()}
  refreshRoute(){this.route=this.target===null?[]:this.net.route(this.net.nearestNode(this.p),this.target)}
  interact(){if(!this.active||this.target===null||distance(this.p,this.net.data.nodes[this.target])>12||Math.abs(this.speed)>4)return false;const j=this.active;if(this.phase==='pickup'){this.phase='drop';this.chatAt=this.now+12;this.target=this.stopNode(j.to);this.refreshRoute();this.events.push(j.person+' · '+customers[j.person].request);return true}
    const {stars,line}=feedback(j.person,this.now-this.lastJobTime,this.cleanJob,this.stats.condition);
    const tip=this.tipReady?3:0;
    this.stats.tips+=tip;
    this.stats.cash+=j.pay+tip;this.stats.rating=Math.round((this.stats.rating*this.stats.completed+stars)/(this.stats.completed+1)*10)/10;this.stats.completed++;
    const day=new Date().toISOString().slice(0,10);
    if(this.stats.daily.day!==day)this.stats.daily={day,count:0};
    if(++this.stats.daily.count===3){
      this.stats.cash+=10;
      this.stats.history.unshift({label:'Daily bonus',delta:10});
      this.events.push('Three jobs today · +BND 10');
    }
    const xp=reward(this.stats.career,j.service,j.pay+tip,this.cleanJob,stars);
    this.stats.history.unshift({label:'BRU '+j.service+(tip?' + Hon':'') ,delta:j.pay+tip});const n=this.npcs.find(n=>n.name===j.person);if(n){n.last=line;n.mood=stars===5?'gembira':'kurang puas hati';n.location=j.to}this.events.push(j.person+' · '+line+' ★ '+stars+' · +BND '+j.pay.toFixed(2)+(tip?' + BND 3 tip':'')+' · +'+xp+' XP');this.active=null;this.chatAt=Infinity;this.target=null;this.route=[];this.generate();return true}
  spend(label:string,price:number){if(this.stats.cash<price)return false;this.stats.cash-=price;this.stats.history.unshift({label,delta:-price});return true}
  service(kind:'fuel'|'repair'){const price=kind==='fuel'?Math.ceil((100-this.stats.fuel)*.22):Math.ceil((100-this.stats.condition)*.4);if(!price||!this.spend(kind==='fuel'?'Minyak':'Baik pulih',price))return false;if(kind==='fuel')this.stats.fuel=100;else this.stats.condition=100;return true}
  buy(car:number){
    if(!Number.isInteger(car)||!cars[car]||this.stats.owned.includes(car)
      ||!this.spend(cars[car].name,cars[car].price))return false;
    this.stats.owned.push(car);
    return this.selectCar(car);
  }
  selectCar(car:number){
    if(!cars[car]||!this.stats.owned.includes(car))return false;
    this.stats.car=car;
    this.speed=0;
    this.steerInput=0;
    return true;
  }
  recover(){const n=this.net.nearestNode(this.p);this.p=[...this.net.data.nodes[n]];this.speed=0;this.steerInput=0;const options=this.net.adj[n].map(({to})=>{const p=this.net.data.nodes[to];let angle=Math.atan2(p[0]-this.p[0],p[1]-this.p[1]);return{angle,delta:Math.abs(Math.atan2(Math.sin(angle-this.heading),Math.cos(angle-this.heading)))}}).sort((a,b)=>a.delta-b.delta);if(options.length)this.heading=options[0].angle;this.stats.fuel=Math.max(this.stats.fuel,5);this.stats.condition=Math.max(this.stats.condition,20);this.refreshRoute()}
  hitsBuilding(next:Point){
    if(this.net.blocked(next))return true;
    // Let the driver back away if turning puts a corner inside a wall.
    const x=Math.sin(this.heading),z=Math.cos(this.heading),end=Math.sign(this.speed||1)*(cars[this.stats.car].length/2-.31);
    for(const side of [-.76,.76]){
      const dx=x*end+z*side,dz=z*end-x*side;
      if(this.net.blocked([next[0]+dx,next[1]+dz])&&!this.net.blocked([this.p[0]+dx,this.p[1]+dz]))return true;
    }
    return false;
  }
  tick(dt:number,actions:{throttle:number,steer:number,brake:boolean,assist:boolean}){this.now+=dt;this.stats.time=(this.stats.time+dt*1.3)%1440;this.weatherClock+=dt;if(this.weatherClock>95){this.weatherClock=0;this.weather=this.weather==='clear'?'rain':'clear';this.events.push(this.weather==='rain'?'Hujan sudah turun. Bisai driving ah.':'Hujan sudah reda.')}
    const h=Math.floor(this.stats.time/60);if(h!==this.lastNpcHour){this.lastNpcHour=h;for(const n of this.npcs){n.location=h>=7&&h<16?n.work:h>=16&&h<19?n.shop:n.home;n.need=h<8?'ride':h===12?'food':h<17?'parcel':'ride';n.mood=this.weather==='rain'?'menunggu':'santai'}}
    if(this.now>this.offerAt+40&&!this.active){this.offerAt=this.now;this.generate()}
    if(this.now>this.ambientAt+22){this.ambientAt=this.now;const close=this.npcs.filter(n=>distance(this.p,this.net.data.nodes[this.stopNode(n.location)])<100);if(close.length>=2){const a=close[0],b=close[1];const phrase=this.weather==='rain'?'Adui, hujan labat. Tunggu reda dulu ah.':h===12?'Bah, makan tah di kadai.':h>=16?'Balik tah, jam di jalan ni karang.':'Assalamualaikum, sihat kita?';this.events.push(a.name+' → '+b.name+': '+phrase);a.last='Bercakap sama '+b.name;b.last='Bercakap sama '+a.name}}
    if(this.active&&this.now>=this.chatAt){
      const name=this.active.person;
      this.events.push(name+' · '+smallTalk[name]);
      this.chatAt=Infinity;
    }
    let {throttle,steer,brake}=actions;
    this.braking=brake||throttle*this.speed<-.1;
    const model=cars[this.stats.car];const r=this.net.nearestRoad(this.p);
    // Optional GPS-assisted mode guides along the real road graph; manual driving remains free steering.
    if(actions.assist&&this.target!==null&&this.stats.fuel>0&&this.stats.condition>=8) {
      this.steerInput=0;
      if(!this.route.length)this.refreshRoute();
      while(this.route.length>1&&distance(this.p,this.net.data.nodes[this.route[0]])<1.0)this.route.shift();
      const next=this.net.data.nodes[this.route[0]??this.target];const d=distance(this.p,next),targetDistance=distance(this.p,this.net.data.nodes[this.target]);
      if(targetDistance<1.6){this.speed=0;return}
      const want=Math.atan2(next[0]-this.p[0],next[1]-this.p[1]);const a=Math.atan2(Math.sin(want-this.heading),Math.cos(want-this.heading));
      this.heading+=a*Math.min(1,dt*7);
      this.speed=Math.min(10,this.speed+dt*7);
      if(d>0){const travel=Math.min(d,Math.max(1.5,this.speed)*dt);this.p=[this.p[0]+(next[0]-this.p[0])*travel/d,this.p[1]+(next[1]-this.p[1])*travel/d];this.stats.fuel=Math.max(0,this.stats.fuel-travel*.0018)}
      return;
    }
    const off=r.d>r.w*.62;const max=(cars[this.stats.car]?.top??72)/3.6*(off?.47:1)*(this.weather==='rain'?.85:1);if(this.stats.fuel<=0||this.stats.condition<8)throttle=0;
    // Proportional throttle, progressive engine braking, and a predictable stop/reverse transition.
    if(brake){this.speed=Math.sign(this.speed)*Math.max(0,Math.abs(this.speed)-(12+Math.abs(this.speed)*1.4)*dt)}
    else {
      const opposite=Math.abs(this.speed)>.18&&Math.sign(throttle)!==Math.sign(this.speed)&&Math.abs(throttle)>.05;
      if(opposite)this.speed=Math.sign(this.speed)*Math.max(0,Math.abs(this.speed)-Math.abs(throttle)*10.5*dt);
      else {const accel=throttle<0?5.0:model.accel;this.speed+=throttle*accel*dt;this.speed*=Math.exp(-dt*(off?1.30:.36));}
      if(Math.abs(throttle)<.025&&Math.abs(this.speed)<.18)this.speed=0;
    }
    this.speed=Math.max(-5.5,Math.min(max,this.speed));
    this.steerInput+=(steer-this.steerInput)*(1-Math.exp(-dt*(Math.abs(steer)<.03?22:15)));
    this.heading+=steeringYawDelta(this.steerInput*model.turn,this.speed,dt);
    const next:Point=[this.p[0]+Math.sin(this.heading)*this.speed*dt,this.p[1]+Math.cos(this.heading)*this.speed*dt];const nextRoad=this.net.nearestRoad(next);if(Math.abs(next[0])>588||Math.abs(next[1])>738||this.hitsBuilding(next)||nextRoad.d>38||(this.net.onWater(next)&&nextRoad.d>nextRoad.w*.57+.7)){this.cleanJob=false;if(this.now-this.lastImpact>1&&Math.abs(this.speed)>2){this.stats.condition=Math.max(0,this.stats.condition-Math.abs(this.speed)*.35);this.lastImpact=this.now;this.events.push('Adui! Hati-hati.')}this.speed=Math.abs(this.speed)<3?0:this.speed*-.10}else this.p=next;
    this.stats.fuel=Math.max(0,this.stats.fuel-Math.abs(this.speed)*dt*.0018);if(this.target!==null&&Math.floor(this.now*2)!==Math.floor((this.now-dt)*2))this.refreshRoute();}
}

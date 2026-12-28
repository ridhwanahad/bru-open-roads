import {Bookings,premium,services} from './bookings.ts';
import {advanceTraffic,createTraffic,overlapsCar,type TrafficCar} from './traffic.ts';
import {lanePoints,routeFrom,turn} from './navigation.ts';
import {customers,feedback,greetings,smallTalk,type Customer} from './customers.ts';
import {career,reward} from './career.ts';
import {distance,Network,downtownStops,type Point} from './world.ts';
export type Service='Ride'|'Food'|'Express'|'Logistics';
export type Job={id:number,service:Service,person:Customer,from:number,to:number,pay:number,detail:string,bonus?:number};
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
export const repairLimit=20;
export type Incident='grass'|'water';
export class Simulation {
  traffic:TrafficCar[];
  private lane:Point[]=[];
  destination:number|null=null;
  navigate(index:number|null){
    if(this.active||this.stranded||index!==null&&!this.net.data.stops[index])return false;
    this.destination=index;
    this.target=index===null?null:this.stopNode(index);
    this.refreshRoute();return true;
  }
  incident:Incident|null=null;
  incidentAge=0;
  offRoadTime=0;
  get broken(){return this.stats.condition<=repairLimit}
  get stranded(){return !!this.incident||this.broken}
  get towPrice(){return Math.min(this.stats.cash,this.incident==='water'?15:5)}
  get repairPrice(){return Math.ceil((100-this.stats.condition)*.4)}
  get emergency(){return this.broken&&this.stats.cash<this.repairPrice}
  private stop(){
    this.speed=0;this.steerInput=0;this.braking=true;
  }
  private strand(reason:Incident){
    this.bookings.clear();this.incident=reason;this.incidentAge=0;this.stop();this.cleanJob=false;
    this.events.length=0;
    if(reason==='water')this.stats.condition=Math.max(0,this.stats.condition-35);
  }
  callTow(){
    if(!this.incident)return false;
    const cost=this.towPrice;
    if(cost>0)this.spend(this.incident==='water'?'River rescue':'Towing',cost);
    this.incident=null;this.incidentAge=0;this.offRoadTime=0;
    this.recover(true);
    return true;
  }
  roadsideRepair(){
    if(this.incident||!this.broken)return false;
    if(!this.emergency)return this.service('repair');
    this.stats.condition=35;
    this.stats.history.unshift({label:'Emergency patch',delta:0});return true;
  }
  private damage(loss:number){
    this.cleanJob=false;
    if(this.now-this.lastImpact<1)return;
    this.lastImpact=this.now;
    this.stats.condition=Math.max(0,this.stats.condition-loss);
    if(this.broken){this.bookings.clear();this.stop()}
    this.events.push('Adui! · −'+loss+'% · Kondisi '+Math.round(this.stats.condition)+'%');
  }
  private hitTraffic(next:Point,length:number){
    for(const other of this.traffic){
      if(!overlapsCar(next,this.heading,length,other))continue;
      // Let the player reverse away. A single sustained contact is one hit.
      if(distance(next,other.p)>distance(this.p,other.p))continue;
      if(!other.contact&&Math.abs(this.speed)>.4){
        const closing=Math.abs(this.speed-other.speed*Math.cos(other.yaw-this.heading));
        this.damage(Math.min(35,Math.max(4,Math.round(4+closing*1.35))));
        other.contact=true;other.paused=.7;
      }
      this.speed=this.broken?0:-this.speed*.14;
      return true;
    }
    return false;
  }

  beeps=0;
  chatAt=Infinity;
  lastHonk=-1;
  braking=false;
  get atPickup(){
    return !this.stranded&&this.active&&this.phase==='pickup'&&this.target!==null&&Math.abs(this.speed)<.3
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
  constructor(public net:Network){this.traffic=createTraffic(net);const s=net.data.stops[0];this.p=[...net.data.nodes[s.node]];const n=net.adj[s.node][0]?.to;if(n!==undefined){let p=net.data.nodes[n];this.heading=Math.atan2(p[0]-this.p[0],p[1]-this.p[1])}this.npcs=people.map((name,i)=>({name,job:['office','vendor','student','courier'][i%4],home:i%downtownStops,work:(i+2)%downtownStops,shop:(i+4)%downtownStops,mood:'santai',family:people[(i+3)%people.length],income:30+i*5,last:'',location:i%downtownStops,need:'ride'}));this.generate();}
  bookings=new Bookings();
  private rotation=0;
  quote(job:Job){
    if(job===this.bookings.pending)return;
    const {from,to,service}=job;
    const nodes=this.net.data.nodes;
    const d=distance(nodes[this.stopNode(from)],nodes[this.stopNode(to)]);
    const base=Math.round(6+d*.025+services.indexOf(service)*3);
    job.bonus=premium(this.stats.time,this.weather==='rain');
    job.pay=Math.round(base*(100+job.bonus)/100);
  }
  generate(){
    const stops=this.net.data.stops;
    this.offerAt=this.now;
    this.jobs=services.map((service,i)=>{
      const person=this.npcs[(this.stats.completed+this.rotation+i)%this.npcs.length];
      let from=person.location,to=(from+1+i)%downtownStops;
      if(from===to)to=(to+1)%downtownStops;
      if(!this.net.route(stops[from].node,stops[to].node).length){from=0;to=1}
      const job={id:this.id++,service,person:person.name,from,to,pay:0,
        detail:['Hantar penumpang','Nasi katok & teh tarik','Dokumen pejabat','Kotak bekalan'][i]};
      this.quote(job);
      return job;
    });
    // Keep the four short local offers. Long pickups have their own fares
    // and customers and are available alongside them, even when offline.
    for(let from=downtownStops;from<stops.length;from++){
      const i=from-downtownStops;
      const person=this.npcs[(this.stats.completed+this.rotation+4+i)%this.npcs.length];
      const job:Job={id:this.id++,service:'Ride',person:person.name,from,
        to:(this.stats.completed+i+1)%downtownStops,pay:0,detail:stops[from].name};
      this.quote(job);
      this.jobs.push(job);
    }
  }
  stopNode(i:number){return this.net.data.stops[i].node}
  choose(id:number){if(this.stranded||this.active)return false;const j=this.jobs.find(j=>j.id===id);if(!j)return false;this.bookings.clear();this.destination=null;this.active=j;this.beeps=0;this.cleanJob=true;this.phase='pickup';this.lastJobTime=this.now;this.target=this.stopNode(j.from);this.refreshRoute();this.events.push(j.from===5?'Aku di luar terminal. Beg ku basar sikit ah!':
    j.from===6?'Tunggu ku di Pasar Gadong. Ku bawa cucur panas!':j.service==='Ride'?'Assalamualaikum, boleh ambil aku sini?':j.service==='Food'?'Sekajap ah, alum siap makanannya.':'Bah, barang sudah ready.');return true}
  decline(id:number){if(this.bookings.pending?.id===id)this.bookings.clear();this.jobs=this.jobs.filter(j=>j.id!==id);if(!this.jobs.length)this.generate()}
  refreshRoute(){
    this.route=this.target===null?[]:routeFrom(this.net,this.p,this.target);
    this.lane=lanePoints(this.net,this.p,this.route);
  }
  interact(){if(this.stranded||!this.active||this.target===null||distance(this.p,this.net.data.nodes[this.target])>12||Math.abs(this.speed)>4)return false;const j=this.active;if(this.phase==='pickup'){this.phase='drop';this.chatAt=this.now+12;this.target=this.stopNode(j.to);this.refreshRoute();this.events.push(j.person+' · '+customers[j.person].request);return true}
    // Allow for both the drive to the pickup and the long return to town.
    const travelAllowance=j.from>=downtownStops?distance(this.net.data.nodes[this.stopNode(j.from)],this.net.data.nodes[this.stopNode(j.to)])*.32:0;
    const {stars,line}=feedback(j.person,this.now-this.lastJobTime-travelAllowance,this.cleanJob,this.stats.condition);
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
    this.stats.history.unshift({label:'BRU '+j.service+(tip?' + Hon':'') ,delta:j.pay+tip});const n=this.npcs.find(n=>n.name===j.person);if(n){n.last=line;n.mood=stars===5?'gembira':'kurang puas hati';n.location=j.to}this.events.push(j.person+' · '+line+' ★ '+stars+' · +BND '+j.pay.toFixed(2)+(tip?' + BND 3 tip':'')+' · +'+xp+' XP');this.active=null;this.bookings.clear();this.chatAt=Infinity;this.target=null;this.route=[];this.generate();return true}
  spend(label:string,price:number){if(this.stats.cash<price)return false;this.stats.cash-=price;this.stats.history.unshift({label,delta:-price});return true}
  service(kind:'fuel'|'repair'){if(this.incident)return false;const price=kind==='fuel'?Math.ceil((100-this.stats.fuel)*.22):this.repairPrice;if(!price||!this.spend(kind==='fuel'?'Minyak':'Baik pulih',price))return false;if(kind==='fuel')this.stats.fuel=100;else this.stats.condition=100;return true}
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
  recover(towed=false){
    if(this.incident||(!towed&&(this.broken||this.offRoadTime>0)))return false;
    const {nodes}=this.net.data;
    const nearest=nodes.map((p,id)=>({id,d:distance(this.p,p)})).sort((a,b)=>a.d-b.d);
    const target=this.target??this.stopNode(0);
    const safe=nearest.find(({id})=>this.net.adj[id].length&&!this.net.blocked(nodes[id])
      &&!this.net.inOpenWater(nodes[id])&&!this.traffic.some(car=>distance(car.p,nodes[id])<5)
      &&this.net.route(id,target).length);
    const n=safe?.id??this.stopNode(0);
    this.p=[...nodes[n]];this.stop();this.offRoadTime=0;
    this.stats.fuel=Math.max(this.stats.fuel,5);
    this.refreshRoute();
    const options=this.net.adj[n].map(({to})=>{
      const p=nodes[to],angle=Math.atan2(p[0]-this.p[0],p[1]-this.p[1]);
      return {angle,delta:to===this.route[1]?-1:Math.abs(turn(this.heading,angle))};
    }).sort((a,b)=>a.delta-b.delta);
    if(options.length)this.heading=options[0].angle;
    return true;
  }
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
  tick(dt:number,actions:{throttle:number,steer:number,brake:boolean,assist:boolean}){
    if(this.stranded){this.stop();this.incidentAge+=dt;return}
    advanceTraffic(this.net,this.traffic,dt,this.p,this.heading,!actions.assist&&Math.abs(this.speed)<.4);
    this.now+=dt;this.stats.time=(this.stats.time+dt*1.3)%1440;this.weatherClock+=dt;if(this.weatherClock>95){this.weatherClock=0;this.weather=this.weather==='clear'?'rain':'clear';this.events.push(this.weather==='rain'?'Hujan sudah turun. Bisai driving ah.':'Hujan sudah reda.')}
    const h=Math.floor(this.stats.time/60);if(h!==this.lastNpcHour){this.lastNpcHour=h;for(const n of this.npcs){n.location=h>=7&&h<16?n.work:h>=16&&h<19?n.shop:n.home;n.need=h<8?'ride':h===12?'food':h<17?'parcel':'ride';n.mood=this.weather==='rain'?'menunggu':'santai'}}
    if(this.now>this.offerAt+40&&!this.active&&!this.bookings.pending){this.rotation+=4;this.generate()}
    if(this.now>this.ambientAt+22){this.ambientAt=this.now;const close=this.npcs.filter(n=>distance(this.p,this.net.data.nodes[this.stopNode(n.location)])<100);if(close.length>=2){const a=close[0],b=close[1];const phrase=this.weather==='rain'?'Adui, hujan labat. Tunggu reda dulu ah.':h===12?'Bah, makan tah di kadai.':h>=16?'Balik tah, jam di jalan ni karang.':'Assalamualaikum, sihat kita?';this.events.push(a.name+' → '+b.name+': '+phrase);a.last='Bercakap sama '+b.name;b.last='Bercakap sama '+a.name}}
    if(this.active&&this.now>=this.chatAt){
      const name=this.active.person;
      this.events.push(name+' · '+smallTalk[name]);
      this.chatAt=Infinity;
    }
    let {throttle,steer,brake}=actions;
    this.braking=brake||throttle*this.speed<-.1;
    const model=cars[this.stats.car];const r=this.net.nearestRoad(this.p);
    // A brief shoulder excursion is recoverable. A car well beyond the
    // pavement bogs down, even with the accelerator or GPS held.
    const verge=r.d-r.w*.5;
    this.offRoadTime=verge>1.1?this.offRoadTime+dt:0;
    if(this.net.inOpenWater(this.p,r)){this.strand('water');return}
    if(this.offRoadTime>=1.6||verge>6){this.strand('grass');return}
    if(this.destination!==null&&this.target!==null&&distance(this.p,this.net.data.nodes[this.target])<3){
      if(actions.assist)this.stop();
      this.events.push('Sampai sudah · '+this.net.data.stops[this.destination].name);
      this.navigate(null);
      return;
    }
    if(actions.assist&&this.target!==null&&this.stats.fuel>0&&verge<=1.1){
      const nodes=this.net.data.nodes;
      if(!this.route.length)this.refreshRoute();
      if(!this.route.length){this.stop();return}
      while(this.route.length>1&&distance(this.p,this.lane[0])<.85){
        this.route.shift();this.lane.shift();
      }
      const next=this.lane[0],d=distance(this.p,next);
      const remaining=distance(this.p,nodes[this.target]);
      if(remaining<1.6){this.stop();return}
      const want=Math.atan2(next[0]-this.p[0],next[1]-this.p[1]);
      let bend=0;
      if(this.route.length>1){
        const after=this.lane[1];
        bend=turn(want,Math.atan2(after[0]-next[0],after[1]-next[1]));
      }
      // Look ahead into bends, ease off before tight turns and brake to a stop.
      const anticipate=Math.max(0,1-d/6)*.48;
      const angle=turn(this.heading,want+bend*anticipate);
      this.steerInput=Math.max(-1,Math.min(1,-angle*1.4));
      this.heading+=angle*(1-Math.exp(-dt*8));
      const highway=this.p[1]<-760&&r.w>=8;
      const cruise=(highway?16:10)*(this.weather==='rain'?.8:1);
      let desired=Math.min(cruise,Math.sqrt(12*remaining),
        Math.abs(bend)>.5?4+.65*d:cruise,Math.abs(angle)>1.1?2:cruise);
      // Match slower traffic ahead. Let crossing traffic clear first.
      for(const other of this.traffic){
        const dx=other.p[0]-this.p[0],dz=other.p[1]-this.p[1];
        const ahead=dx*Math.sin(want)+dz*Math.cos(want);
        if(ahead<=0||ahead>12||Math.abs(dx*Math.cos(want)-dz*Math.sin(want))>1.85)continue;
        const alignment=Math.cos(other.yaw-want);
        if(alignment>.65)desired=Math.min(desired,Math.max(0,other.speed+(ahead-7)*1.5));
        else if(alignment>-.65&&ahead<5)desired=0;
      }
      this.braking=desired<this.speed-.2;
      this.speed=Math.max(0,this.speed+Math.min(dt*7,Math.max(-dt*12,desired-this.speed)));
      const travel=Math.min(d,this.speed*dt);
      if(d>0){
        const step:Point=[this.p[0]+(next[0]-this.p[0])*travel/d,this.p[1]+(next[1]-this.p[1])*travel/d];
        if(this.traffic.some(c=>overlapsCar(step,this.heading,model.length,c)&&distance(step,c.p)<distance(this.p,c.p))){
          this.stop();return;
        }
        this.p=step;
        this.stats.fuel=Math.max(0,this.stats.fuel-travel*.0018);
      }
      return;
    }
    const off=r.d>r.w*.62;const max=(cars[this.stats.car]?.top??72)/3.6*(off?.47:1)*(this.weather==='rain'?.85:1);if(this.stats.fuel<=0)throttle=0;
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
    const next:Point=[this.p[0]+Math.sin(this.heading)*this.speed*dt,this.p[1]+Math.cos(this.heading)*this.speed*dt];
    const nextRoad=this.net.nearestRoad(next);
    if(!this.net.inBounds(next)||this.hitsBuilding(next)||nextRoad.d>38){
      this.cleanJob=false;
      if(Math.abs(this.speed)>2)this.damage(Math.ceil(Math.abs(this.speed)*.65));
      this.speed=Math.abs(this.speed)<3?0:this.speed*-.10;
    }else if(!this.hitTraffic(next,model.length)){
      this.p=next;
      if(this.net.inOpenWater(next,nextRoad)){this.strand('water');return}
    }
    this.stats.fuel=Math.max(0,this.stats.fuel-Math.abs(this.speed)*dt*.0018);if(this.target!==null&&Math.floor(this.now*2)!==Math.floor((this.now-dt)*2))this.refreshRoute();}
}

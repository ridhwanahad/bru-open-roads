import {distance,downtownStops,type Network,type Point} from './world.ts';

export type TrafficCar={
  path:number[],idx:number,t:number,p:Point,yaw:number,speed:number,
  paused:number,contact:boolean
};
const rand=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};

function place(net:Network,car:TrafficCar,dt:number){
  const a=net.data.nodes[car.path[car.idx]],b=net.data.nodes[car.path[car.idx+1]];
  const angle=Math.atan2(b[0]-a[0],b[1]-a[1]);
  if(dt===0)car.yaw=angle;
  else car.yaw+=Math.atan2(Math.sin(angle-car.yaw),Math.cos(angle-car.yaw))*(1-Math.exp(-dt*10));
  // Brunei drives on the left. +Z is forward, so the left normal is +X.
  car.p[0]=a[0]+(b[0]-a[0])*car.t+Math.cos(car.yaw)*1.45;
  car.p[1]=a[1]+(b[1]-a[1])*car.t-Math.sin(car.yaw)*1.45;
}
export function createTraffic(net:Network){
  const cars:TrafficCar[]=[],stops=net.data.stops;
  for(let i=0;i<13;i++){
    const from=i<11?i%downtownStops:i-11+downtownStops;
    if(!stops[from])continue;
    const path=net.route(stops[from].node,stops[(i+2)%downtownStops].node);
    if(path.length<2)continue;
    const car:TrafficCar={path,p:[0,0],idx:Math.floor(rand(i+20)*(path.length-1)),
      t:rand(i+15),yaw:0,speed:5+rand(i)*6,paused:0,contact:false};
    place(net,car,0);cars.push(car);
  }
  return cars;
}
export function advanceTraffic(net:Network,cars:TrafficCar[],dt:number,player:Point,heading:number,parked:boolean){
  for(const car of cars){
    const d=distance(car.p,player);
    if(d>5)car.contact=false;
    if(car.paused>0){car.paused-=dt;continue}
    const ahead=(player[0]-car.p[0])*Math.sin(car.yaw)+(player[1]-car.p[1])*Math.cos(car.yaw);
    const lateral=Math.abs((player[0]-car.p[0])*Math.cos(car.yaw)-(player[1]-car.p[1])*Math.sin(car.yaw));
    // Yield when merging behind the player, including a slower assisted car.
    if(ahead>0&&d<5.6&&lateral<2.35&&(parked||Math.cos(heading-car.yaw)>.38))continue;
    let travel=car.speed*dt;
    while(travel>0){
      const a=net.data.nodes[car.path[car.idx]],b=net.data.nodes[car.path[car.idx+1]];
      const len=Math.max(.1,distance(a,b));
      if((1-car.t)*len>travel){car.t+=travel/len;break}
      travel-=(1-car.t)*len;car.t=0;car.idx++;
      if(car.idx===car.path.length-1){
        const back=net.route(car.path[car.idx],car.path[0]);
        car.path=back.length>1?back:car.path.reverse();car.idx=0;
      }
    }
    place(net,car,dt);
  }
}

// Separating axes for the two oriented vehicle footprints. Checking only
// centre distance would register impacts in adjacent lanes.
export function overlapsCar(p:Point,yaw:number,length:number,other:TrafficCar){
  const x=other.p[0]-p[0],z=other.p[1]-p[1];
  if(x*x+z*z>25)return false;
  const c=Math.abs(Math.cos(yaw-other.yaw)),s=Math.abs(Math.sin(yaw-other.yaw));
  const a=length/2,b=1.825;
  return Math.abs(x*Math.sin(yaw)+z*Math.cos(yaw))<a+b*c+.91*s
    &&Math.abs(x*Math.cos(yaw)-z*Math.sin(yaw))<.93+b*s+.91*c
    &&Math.abs(x*Math.sin(other.yaw)+z*Math.cos(other.yaw))<b+a*c+.93*s
    &&Math.abs(x*Math.cos(other.yaw)-z*Math.sin(other.yaw))<.91+a*s+.93*c;
}

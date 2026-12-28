import type {Job, Simulation, Service} from './simulation.ts';
import {distance, type Network} from './world.ts';
import type {Customer} from './customers.ts';

// Fictional resident profile scores, independent of the player's driving rating.
export const customerStars:Record<Customer,string>={
  Amin:'4.9',Farah:'4.6',Hadi:'4.7',Murni:'5.0',Iman:'4.8',Nadia:'4.9',
  Hakim:'4.8',Aisyah:'5.0',Rafi:'4.7',Nina:'4.9',Danish:'4.8',Suri:'5.0'
};
export const services:Service[]=['Ride','Food','Express','Logistics'];
export const offerSeconds=15;

export function premium(minutes:number,rain:boolean){
  const hour=Math.floor(minutes/60);
  return (hour>=7&&hour<9||hour>=17&&hour<19?20:0)+(rain?15:0);
}

export function tripEstimate(net:Network,job:Job){
  const {stops,nodes,metadata}=net.data;
  const path=net.route(stops[job.from].node,stops[job.to].node);
  let metres=0;
  for(let i=1;i<path.length;i++)metres+=distance(nodes[path[i-1]],nodes[path[i]]);
  const km=metres/metadata.scale/1000;
  return km.toFixed(1)+' km · ~'+Math.max(1,Math.ceil(km*60/30))+' min';
}

// Only the availability preference survives a reload. A pending quotation
// references one job on the phone, so there is never a second payout path.
export class Bookings {
  online=true;
  pending:Job|null=null;
  remaining=0;
  private delay=8;
  private cursor=0;
  private rideCursor=0;

  clear(){
    this.pending=null;
    this.remaining=0;
    this.delay=30;
  }
  setOnline(value:boolean){
    this.online=value;
    this.clear();
    this.delay=8;
  }
  advance(sim:Simulation,seconds:number){
    if(!this.online||!sim.stats.guided||sim.active||sim.stranded){
      if(this.pending)this.clear();
      return;
    }
    if(this.pending){
      this.remaining-=seconds;
      if(!sim.jobs.includes(this.pending)||this.remaining<=0)this.clear();
      return;
    }
    this.delay-=seconds;
    if(this.delay>0||sim.offRoadTime>0)return;
    for(let i=0;i<services.length;i++){
      const service=services[this.cursor++%services.length];
      const choices=sim.jobs.filter(j=>j.service===service);
      const job=service==='Ride'?choices[this.rideCursor++%choices.length]:choices[0];
      if(!job)continue;
      sim.quote(job);
      this.pending=job;
      this.remaining=offerSeconds;
      break;
    }
  }
}

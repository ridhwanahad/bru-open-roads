import {customerStars,offerSeconds,tripEstimate} from './bookings.ts';
import {customers} from './customers.ts';
import {portrait} from './residents.ts';
import type {Job,Simulation} from './simulation.ts';

type Translate=(bn:string,en:string,ms?:string)=>string;

export function bookingCard(sim:Simulation,tr:Translate,ring:()=>void,accept:(id:number)=>void){
  const el=(id:string)=>document.getElementById(id)!;
  const card=el('booking');
  let displayed:Job|null=null;
  let last=performance.now();
  const resetClock=()=>{last=performance.now()};
  document.addEventListener('visibilitychange',resetClock);

  function answer(yes:boolean){
    if(document.hidden||card.hidden||!displayed||sim.bookings.pending!==displayed||sim.stranded||sim.active)return;
    // A tap may arrive between animation frames on a slow phone.
    if((performance.now()-last)/1000>=sim.bookings.remaining){
      sim.bookings.clear();card.hidden=true;return;
    }
    const id=displayed.id;
    card.hidden=true;
    if(yes)accept(id);
    else sim.decline(id);
  }
  el('takeBooking').onclick=()=>answer(true);
  el('passBooking').onclick=()=>answer(false);
  window.addEventListener('keydown',e=>{
    if(card.hidden||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    const key=e.key.toLowerCase();
    if(key==='y'||key==='n')answer(key==='y');
  });

  function render(job:Job){
    const {person,service,bonus}=job;
    const profile=customers[person];
    const stops=sim.net.data.stops;
    const label={Ride:tr('Penumpang','Ride'),Food:tr('Makanan','Food'),
      Express:tr('Dokumen','Express'),Logistics:tr('Bungkusan','Parcel')};
    el('bookingType').textContent=tr('Tempahan','Booking')+' · '+label[service];
    el('bookingFace').innerHTML=portrait(person);
    el('bookingName').textContent=person;
    el('bookingStars').textContent='★ '+customerStars[person];
    el('bookingTrait').textContent=profile.trait;
    el('bookingFare').textContent='BND '+job.pay.toFixed(2);
    el('bookingBonus').textContent=bonus?'+'+bonus+'%':'';
    el('bookingRoute').textContent=stops[job.from].name+' → '+stops[job.to].name;
    el('bookingDistance').textContent=tripEstimate(sim.net,job);
    el('bookingQuote').textContent='“'+profile.request+'”';
    el('takeBooking').textContent=tr('Terima','Accept');
    el('passBooking').textContent=tr('Tolak','Decline');
  }
  function pause(){
    if(!card.hidden)card.hidden=true;
    resetClock();
  }
  function tick(paused:boolean){
    if(paused||document.hidden){pause();return}
    const now=performance.now();
    sim.bookings.advance(sim,(now-last)/1000);
    last=now;
    const job=sim.bookings.pending;
    if(!job){displayed=null;if(!card.hidden)card.hidden=true;return}
    if(job!==displayed||card.hidden){
      render(job);
      card.hidden=false;
      if(job!==displayed){
        ring();
        displayed=job;
      }
    }
    const remaining=sim.bookings.remaining;
    const countdown=Math.ceil(remaining)+'s';
    if(el('bookingTimer').textContent!==countdown)el('bookingTimer').textContent=countdown;
    el('bookingBar').style.transform='scaleX('+remaining/offerSeconds+')';
  }
  return {tick,pause,resetClock};
}

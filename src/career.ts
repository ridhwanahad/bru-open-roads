import type {Stats,Service} from './simulation.ts';

export const tiers = ['Rookie','Bronze','Silver','Gold','Platinum','Diamond','Elite'];
const thresholds = [0,150,500,1200,2500,5000,10000];
export const tierIndex = (xp:number) => thresholds.filter(min=>xp>=min).length-1;

export function career(completed=0) {
  return {xp:completed*100,services:[] as Service[],clean:0,bestClean:0,bestPay:0,perfect:0};
}

export function reward(c:ReturnType<typeof career>,service:Service,pay:number,safe:boolean,stars:number) {
  const first=!c.services.includes(service);
  if(first)c.services.push(service);
  c.clean=safe?c.clean+1:0;
  c.bestClean=Math.max(c.bestClean,c.clean);
  c.bestPay=Math.max(pay,c.bestPay);
  if(stars===5)c.perfect++;
  const earned=100+(first?25:0)+(safe?25:0)+(stars===5?25:0);
  c.xp+=earned;
  return earned;
}

export function profile(s:Stats) {
  const c=s.career,i=tierIndex(c.xp),next=thresholds[i+1];
  const badges=[
    ['First fare',s.completed,1],['Beep legend',Math.floor(s.tips/3),5],['Regular',s.completed,10],
    ['Safe hands',c.bestClean,3],['All services',c.services.length,4],
    ['Customer favourite',c.perfect,5]
  ] as const;
  return `<div class="job"><span class="eyebrow">DRIVER · LOCAL</span>
    <h3>${tiers[i]} · ${c.xp} XP</h3>
    ${next?`<progress value="${c.xp}" max="${next}"></progress> ${next-c.xp} XP → ${tiers[i+1]}`:'Top tier'}
    <p>${s.completed} jobs · ★ ${s.rating} · ${c.perfect} five-star jobs</p>
    <p>Horn tips · BND ${s.tips} &nbsp; Garage · ${s.owned.length} cars</p>
    <p>Best fare BND ${c.bestPay} · Best clean streak ${c.bestClean}</p>
    <p>100 XP per job. +25 each for a new service, no impact and five stars.</p></div>
    <div class="job"><span class="eyebrow">DAILY DRIVE · UTC</span>
    <h3>Three jobs · BND 10</h3><p>${s.daily.day===new Date().toISOString().slice(0,10)&&s.daily.count>=3?'Bonus collected':(s.daily.day===new Date().toISOString().slice(0,10)?s.daily.count:0)+' / 3 deliveries today'}</p></div>
    <div class="job"><h3>Badges</h3>${badges.map(([label,n,target])=>
      `<p>${n>=target?'🏅':'○'} ${label} · ${Math.min(n,target)}/${target}</p>`).join('')}
    <small>Safe hands requires three consecutive collision-free jobs.</small></div>
    <button id="replay">Replay Tutorial</button>`;
}

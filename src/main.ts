import {bookingCard} from './bookingCard.ts';
import {nextTurn} from './navigation.ts';
import {nightLevel} from './lighting.ts';
import {portrait} from './residents.ts';
import {customers,greetings,type Customer} from './customers.ts';
import {createMap,routeMetres} from './map.ts';
import './style.css';
import {Network,distance,type WorldData,type Point} from './world.ts';
import {Simulation,cars,paints} from './simulation.ts';
import {Cloud,enabled,countEnabled,ping} from './cloud.ts';
import {Presence} from './presence.ts';
import {tiers,tierIndex} from './career.ts';
import {load,save,checkpoint,restore} from './save.ts';
import {View} from './render.ts';
import {profile} from './career.ts';
import {bindJoystick} from './controls.ts';
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const safe=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
async function boot(){const r=await fetch(import.meta.env.BASE_URL+'data/bsb.json');if(!r.ok)throw Error('Data peta tidak dapat dimuatkan');const data:WorldData=await r.json();try{const elev=await fetch(import.meta.env.BASE_URL+'data/terrain.json');if(elev.ok)data.terrain=await elev.json()}catch{}const net=new Network(data),sim=new Simulation(net),view=new View(net,$<HTMLCanvasElement>('world'));const previous=await load(),resume=restore(sim,previous);
 let running=false,opened=false,tab='jobs',assisted=false,muted=resume?.muted??false,lang=resume?.lang??'bn',toastUntil=0;let keys=new Set<string>();let mobileInput=false;let last=performance.now(),lastUI=0,saveAt=0,fps=0,frames=0,fpsAt=performance.now();let audio:AudioContext|null=null,osc:OscillatorNode|null=null,gain:GainNode|null=null;
 const tr=(bn:string,en:string,ms?:string)=>lang==='en'?en:lang==='ms'?(ms??bn):bn;
 function audioStart(){try{if(!audio){audio=new AudioContext();osc=audio.createOscillator();gain=audio.createGain();let lp=audio.createBiquadFilter();lp.type='lowpass';lp.frequency.value=180;osc.type='sawtooth';osc.frequency.value=38;gain.gain.value=0;osc.connect(lp);lp.connect(gain);gain.connect(audio.destination);osc.start()}audio.resume()}catch{}}
 function chime(frequency=620,delay=0){
   if(!audio||muted)return;
   const o=audio.createOscillator(),g=audio.createGain(),at=audio.currentTime+delay;
   o.frequency.value=frequency;o.type='sine';
   g.gain.setValueAtTime(.07,at);g.gain.exponentialRampToValueAtTime(.001,at+.27);
   o.connect(g);g.connect(audio.destination);o.start(at);o.stop(at+.28);
 }
 function toast(s:string){
   const [name,...lines]=s.split(' · ');
   const customer=Object.hasOwn(customers,name)&&lines.length>0;
   const bubble=$('dialog');
   bubble.classList.toggle('customer',customer);
   if(customer)bubble.innerHTML=portrait(name as Customer)+'<div><b>'+safe(name)+'</b>'+safe(lines.join(' · '))+'</div>';
   else bubble.textContent=s;
   bubble.classList.add('visible');
   toastUntil=performance.now()+(customer?4900:3600);
   chime();
 }
 function honk(){
   if(!running||opened||!sim.honk())return;
   if(sim.atPickup)persist();
   update();
   if(!audio||muted)return;
   const t=audio.currentTime,level=audio.createGain();
   level.gain.setValueAtTime(.001,t);
   level.gain.linearRampToValueAtTime(.07,t+.012);
   level.gain.exponentialRampToValueAtTime(.001,t+.24);
   level.connect(audio.destination);
   const base=[420,345,247,526][sim.stats.car];
   for(const pitch of [base,base*1.19]){
     const sound=audio.createOscillator();
     sound.type='sawtooth';sound.frequency.setValueAtTime(pitch,t);
     sound.frequency.linearRampToValueAtTime(pitch*.91,t+.18);
     sound.connect(level);sound.start(t);sound.stop(t+.25);
   }
 }
 $('horn').onclick=honk;
 let lesson=resume?.lesson??0;
 let warned=false;
 const snapshot=()=>checkpoint(sim,{lesson,lang,muted});
 const cloud=new Cloud(sim,snapshot,record=>{
   const next=new Simulation(net),prefs=restore(next,record);
   if(!prefs)throw Error('Invalid journey');
   Object.assign(sim,next);({lesson,lang,muted}=prefs);
   assisted=false;close();persist();view.beginDrive();update();toast('Cloud career restored');
 },job=>{
   sim.jobs.unshift(job);sim.choose(job.id);assisted=false;close();persist();update();
 },toast);
 function persist(){
   if(!running)return;
   cloud.backup();
   void save(snapshot()).then(ok=>{
     if(!ok&&!warned){warned=true;toast('Storage unavailable · progress may be lost')}
   });
 }
 const offers=bookingCard(sim,tr,()=>{
   if(muted)return;
   chime(880);chime(880,.16);
   navigator.vibrate?.(45);
 },acceptJob);
 function acceptJob(id:number){
   if(!sim.choose(id))return;
   assisted=false;
   offers.pause();
   if(opened)close();
   persist();update();
 }
 function availability(panel:HTMLElement){
   const toggle=document.createElement('button');
   toggle.id='availability';
   toggle.setAttribute('role','switch');
   toggle.setAttribute('aria-label',tr('Tempahan masuk','Incoming bookings'));
   function paint(){
     toggle.setAttribute('aria-checked',String(sim.bookings.online));
     toggle.textContent=tr('Tempahan masuk','Incoming bookings')+' · '+(sim.bookings.online?'Online':'Offline');
   }
   toggle.onclick=()=>{sim.bookings.setOnline(!sim.bookings.online);paint();persist()};
   paint();panel.prepend(toggle);
 }
 function locationLabel(){
   for(const stop of data.stops.slice(5)){
     if(distance(sim.p,data.nodes[stop.node])<65)return stop.name;
   }
   return net.nearestRoad(sim.p).name||(sim.p[1]<-740||sim.p[0]<-590?'Brunei-Muara':'Bandar Seri Begawan');
 }
 const lessons=['Maju · W / ↑ / right stick up','Steer · A or D / left stick','Undur · S / ↓ / right stick down','Brek · hold Space / BREK','Telefon · P / ▦ → Job → Terima'];
 function finishGuide(){
   sim.stats.guided=true;
   persist();
   update();
 }
 $('skip').onclick=finishGuide;
 function guide(){
   const show=running&&!sim.stats.guided;
   $('skip').hidden=!show;
   if(!show)return;
   if(sim.active){
     $('hint').textContent=$('action').hidden
       ? (assisted?'GPS → stop at green marker':'Follow map or tap GPS bantuan [G]')
       : (sim.phase==='pickup'?'Ambil [E] · collect here':'Hantar [E] · deliver for BND');
   }else{
     $('label').textContent='BAH, JALAN TAH · '+(lesson+1)+'/5';
     $('mission').textContent=lessons[lesson];
     $('hint').textContent='Complete a job to earn BND + XP';
   }
 }
 function doAction(){if(sim.interact()){
   cloud.visit(sim.active?'pickup':'drop');
   if(!sim.active){
     finishGuide();cloud.backup(true);
     if(enabled&&!cloud.connected&&sim.stats.completed===3)sim.events.push('Sayang progress kita ani! · Career → Back up my career');
   }assisted=false;update();persist();if(opened)panel()}}
 function setAssist(){
   if(sim.stranded)return;
   if(!assisted&&sim.target!==null){
     sim.refreshRoute();
     if(!sim.route.length||sim.offRoadTime>0){toast('Return to the road for GPS');return}
     if(sim.stats.fuel<=0){toast('Telefon → Garaj · Isi minyak');return}
   }
   if(sim.target===null){showMap();return}assisted=!assisted;update()}
 function open(){offers.pause();persist();opened=true;$('drawer').hidden=false;resetInput();panel()}
 function close(){offers.resetClock();opened=false;view.showroom=false;document.body.classList.remove('showroom');$('drawer').hidden=true;resetInput()}
 function toggle(){opened?close():open()}
 function welcome(show:boolean){
   $('welcome').hidden=!show;
   $('aboutGuide').hidden=show;
   $('start').textContent=show?'Start guided drive →':resume?'Continue Driving →':'MULA MEMANDU →';
   $('returning').hidden=show||!resume;
   $('roam').hidden=show||!resume||!sim.active;
   $('intro').scrollTop=0;
 }
 $('host').innerHTML=portrait('Amin');
 if(resume){
   const s=sim.stats,road=locationLabel();
   $('driverSummary').textContent=tiers[tierIndex(s.career.xp)]+' · '+s.career.xp+' XP · BND '+s.cash.toFixed(2);
   $('parked').textContent=cars[s.car].name+' · '+road;
   $('tripSummary').textContent=sim.active
     ?(sim.phase==='pickup'?'Pick up':'Deliver')+' · '+sim.active.person+' → '+data.stops[sim.phase==='pickup'?sim.active.from:sim.active.to].name
     :sim.stats.guided?'Free roam':'Driving guide · step '+(lesson+1)+' / 5';
 }
 welcome(!resume&&!sim.stats.guided);
 $('roam').onclick=()=>{
   if(!confirm('Leave this unfinished job and drive freely? No fare will be paid.'))return;
   sim.active=null;sim.target=null;sim.route=[];sim.chatAt=Infinity;sim.beeps=0;sim.phase='pickup';
   finishGuide();$('start').click();
 };
 $('aboutGuide').onclick=()=>welcome(true);
 const presence=new Presence(ping);
 const includeSession=$<HTMLInputElement>('countSession');
 $('countOption').hidden=!countEnabled;
 includeSession.checked=false;
 includeSession.onchange=()=>presence.consent(includeSession.checked);
 $('accountLink').hidden=!enabled;
 $('accountLink').onclick=()=>{
   $('start').click();tab='career';open();
   $('cloud').scrollIntoView({block:'start'});
 };
 $('freeDrive').onclick=()=>{finishGuide();welcome(false);$('start').click()};
 $('start').onclick=()=>{
   if(!$('welcome').hidden){lesson=0;sim.stats.guided=false;persist()}
   running=true;offers.resetClock();persist();view.beginDrive();$('intro').hidden=true;audioStart();toast('Assalamualaikum! Bah, jalan tah.');update()}
 $('phone').onclick=toggle;$('close').onclick=close;$('cam').onclick=()=>view.toggleCamera();$('action').onclick=doAction;$('assist').onclick=setAssist;
 $('recover').onclick=()=>{if(!sim.recover()){toast('Off road · return or call for a tow');return}persist();view.beginDrive();toast(tr('Kereta dipulihkan ke jalan.','Recovered to road.'));};
 document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab!;panel()});
 const mapping:Record<string,string>={w:'up',arrowup:'up',s:'down',arrowdown:'down',a:'left',arrowleft:'left',d:'right',arrowright:'right',' ':'brake'};
 addEventListener('keydown',e=>{if(!running||atlas.open||sim.stranded)return;if(e.key.toLowerCase()==='m'&&!(e.target as HTMLElement).matches('input,select'))showMap();if((e.target as HTMLElement)?.matches('input,select'))return;let k=e.key.toLowerCase();if(mapping[k]){e.preventDefault();keys.add(mapping[k]);mobileInput=false;if(assisted)assisted=false}if(e.repeat)return;if(k==='h')honk();if(k==='p')toggle();if(k==='c')view.toggleCamera();if(k==='e')doAction();if(k==='escape')close();if(k==='g')setAssist()});
 addEventListener('keyup',e=>keys.delete(mapping[e.key.toLowerCase()]));
 const stickSteer=bindJoystick($('steer-stick'),'x',()=>{if(running&&!opened){assisted=false;mobileInput=true}});
 const stickDrive=bindJoystick($('drive-stick'),'y',()=>{if(running&&!opened){assisted=false;mobileInput=true}});
 function resetInput(){keys.clear();stickSteer.reset();stickDrive.reset()}
 addEventListener('blur',resetInput);document.addEventListener('visibilitychange',()=>{if(document.hidden){resetInput();persist()}});document.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b=>{b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys.add(b.dataset.k!);assisted=false};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys.delete(b.dataset.k!)});
 function panel(){
   view.showroom=tab==='garage';
   document.body.classList.toggle('showroom',view.showroom);
   document.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab));const p=$('panel');if(tab==='career'){
   p.innerHTML=profile(sim.stats)+'<section class="job paneltext" id="cloud"></section>';
   cloud.mount($('cloud'));
   $('replay').onclick=()=>{lesson=0;sim.stats.guided=false;tab='jobs';close();update();persist()};
 }else if(tab==='jobs'){
 if(!sim.active)sim.jobs.forEach(j=>sim.quote(j));
 p.innerHTML=sim.active?'<div class="job">'+portrait(sim.active.person)+'<span class="eyebrow">JOB AKTIF</span><h3>BRU '+sim.active.service+'</h3><p>'+sim.active.person+' · '+customers[sim.active.person].trait+'</p><p>'+safe(data.stops[sim.active.from].name)+' → '+safe(data.stops[sim.active.to].name)+'</p><p>'+tr('Memandu ke penanda hijau, berhenti, kemudian tekan E.','Drive to the green marker, stop, then press E.')+'</p><button class="primary" id="resume">'+tr('Sambung memandu','Resume driving')+'</button></div>':sim.jobs.map(j=>'<div class="job offer" data-pickup="'+j.from+'">'+portrait(j.person)+'<div class="head"><span>BRU '+j.service+'</span><span>BND '+j.pay.toFixed(2)+(j.bonus?' (+'+j.bonus+'%)':'')+'</span></div><h3>'+safe(j.person)+' · '+safe(j.detail)+'</h3><p class="voice">'+customers[j.person].trait+' · “'+safe(customers[j.person].request)+'”</p><p>'+safe(data.stops[j.from].name)+' → '+safe(data.stops[j.to].name)+'</p><div class="row"><button class="primary" data-accept="'+j.id+'">'+tr('Terima','Accept')+'</button><button data-decline="'+j.id+'">'+tr('Tolak','Decline')+'</button></div></div>').join('');if(!sim.stats.guided&&!sim.active)p.insertAdjacentHTML('afterbegin','<p>Tap Terima to accept a job. Use GPS to reach the green marker.</p>');
 if(!sim.active){
   const regional=document.createElement('div');
   regional.className='pickup-links';
   for(const offer of p.querySelectorAll<HTMLElement>('[data-pickup]')){
     const index=Number(offer.dataset.pickup);
     if(index<5)continue;
     const link=document.createElement('button');
     link.textContent=index===5?'✈ Airport':'Pasar Gadong';
     link.onclick=()=>offer.scrollIntoView({block:'center'});
     regional.append(link);
   }
   if(regional.childElementCount)p.prepend(regional);
 }
 availability(p);
 p.querySelectorAll<HTMLButtonElement>('[data-accept]').forEach(b=>b.onclick=()=>acceptJob(Number(b.dataset.accept)));p.querySelectorAll<HTMLButtonElement>('[data-decline]').forEach(b=>b.onclick=()=>{sim.decline(Number(b.dataset.decline));panel()});p.querySelector<HTMLButtonElement>('#resume')?.addEventListener('click',close)}
 else if(tab==='garage'){
   const s=sim.stats;
   const names=['Factory','Honey','Cherry','Jade','Sky','Plum','Pearl','Ink'];
   p.innerHTML=`<section class="customise"><b>${cars[s.car].name}</b> · ${names[s.paint]}
     <div class="swatches">${paints.map((color,i)=>`<button data-paint="${i}"
       style="background:#${(color||cars[s.car].color).toString(16).padStart(6,'0')}"
       aria-label="${names[i]}" aria-pressed="${i===s.paint}">${i===0?'↺':''}</button>`).join('')}</div>
     <div class="ducks"><small>Free paint · BND ${s.cash.toFixed(2)}</small>
      <button id="duck" aria-pressed="${s.duck}">🦆 Roof duck · ${s.duck?'ON':'OFF'}</button></div></section>
     <div class="service"><button id="refuel">Isi minyak · ${Math.ceil((100-s.fuel)*.22)}</button>
     <button id="repair">Baik pulih · ${Math.ceil((100-s.condition)*.4)}</button></div>`
     +cars.map((c,i)=>{
       const owned=s.owned.includes(i),active=s.car===i;
       return `<div class="job vehicle"><div><b>${c.name}</b>
        <p>${c.top} km/j · ${c.style}</p></div>
        <button data-car="${i}" ${active||!owned&&c.price>s.cash?'disabled':''}>
          ${active?'AKTIF':owned?'Drive':'Buy · BND '+c.price}</button></div>`;
     }).join('');
   $('duck').onclick=()=>{s.duck=!s.duck;persist();panel();chime()};
   p.querySelectorAll<HTMLButtonElement>('[data-car]').forEach(b=>b.onclick=()=>{
     const i=Number(b.dataset.car);
     if(s.owned.includes(i)?sim.selectCar(i):sim.buy(i)){
       persist();panel();update();chime();
     }
   });
   p.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach(b=>b.onclick=()=>{
     s.paint=Number(b.dataset.paint);persist();panel();
   });
   p.querySelector('#refuel')?.addEventListener('click',()=>{toast(sim.service('fuel')?'Minyak penuh!':'Minyak penuh atau duit inda cukup.');persist();panel()});p.querySelector('#repair')?.addEventListener('click',()=>{toast(sim.service('repair')?'Kereta sudah baik.':'Tiada kerosakan atau duit inda cukup.');persist();panel()})}
 else if(tab==='company'){p.innerHTML='<div class="job"><span class="eyebrow">SYARIKAT</span><div class="paneltext"><label>Nama syarikat <input id="company" maxlength="32" value="'+safe(sim.stats.company)+'"></label><p><b>BND '+sim.stats.cash.toFixed(2)+'</b> · ★ '+sim.stats.rating+' · '+sim.stats.completed+' job</p></div></div><h3>Transaksi</h3>'+sim.stats.history.slice(0,15).map(h=>'<div class="job"><div class="head"><span>'+safe(h.label)+'</span><span>'+ (h.delta>0?'+':'')+h.delta.toFixed(2)+'</span></div></div>').join('')+'<p class="paneltext">Fleet dan pekerja NPC: dirancang untuk versi seterusnya.</p>';p.querySelector<HTMLInputElement>('#company')!.onchange=e=>{sim.stats.company=(e.target as HTMLInputElement).value||'BRU Transport';persist()}}
 else {p.innerHTML='<div class="settings-row"><label>Bahasa UI</label><select id="lang"><option value="bn">Bahasa Brunei</option><option value="ms">Bahasa Melayu</option><option value="en">English</option></select></div><div class="settings-row"><label>Bunyi enjin</label><button id="mute">'+(muted?'OFF':'ON')+'</button></div><div class="settings-row"><label>Cuaca</label><button id="rain">'+(sim.weather==='rain'?'Hujan':'Cerah')+'</button></div><div class="settings-row"><label>Waktu</label><button id="night">'+(nightLevel(sim.stats.time)>=.5?'Malam':'Siang')+'</button></div><div class="settings-row"><label>Pixel ratio</label><button id="quality">Prestasi</button></div><p class="paneltext">Mobile: joystick kiri stereng; joystick kanan maju/undur; brek di tengah. Desktop: P telefon · G bantuan GPS · C kamera · E ambil/hantar · Space brek. Bahasa NPC Brunei (teks). Peta OSM 70% skala; bangunan bergaya. Tiada pembelian sebenar.</p><button id="wipe">Reset kemajuan</button>';
 if(countEnabled){
   const opt=document.createElement('label');
   opt.className='settings-row';
   opt.append('Live count · Supabase · '+tr('Pilihan','Optional'),includeSession);
   p.prepend(opt);
 }
 const sl=p.querySelector<HTMLSelectElement>('#lang')!;sl.value=lang;sl.onchange=()=>{lang=sl.value;persist();update();panel()};p.querySelector('#mute')?.addEventListener('click',()=>{muted=!muted;persist();panel()});p.querySelector('#rain')?.addEventListener('click',()=>{sim.weather=sim.weather==='rain'?'clear':'rain';panel()});p.querySelector('#night')?.addEventListener('click',()=>{sim.stats.time=nightLevel(sim.stats.time)>=.5?480:1200;persist();panel()});p.querySelector('#quality')?.addEventListener('click',()=>{view.renderer.setPixelRatio(view.renderer.getPixelRatio()===1?Math.min(devicePixelRatio,1.5):1);view.resize()});p.querySelector('#wipe')?.addEventListener('click',()=>{if(confirm('Reset semua kemajuan?')){cloud.cancel();Object.assign(sim,new Simulation(net));lesson=0;assisted=false;persist();view.beginDrive();panel()}})}
 }
 const drawMap=createMap(sim),map=$<HTMLCanvasElement>('map');
 const atlas=$<HTMLDialogElement>('atlas');
 const waypoint=$<HTMLSelectElement>('waypoint');
 for(const [i,stop] of data.stops.entries())waypoint.add(new Option(stop.name,String(i)));
 waypoint.onchange=()=>{
   if(sim.navigate(waypoint.value===''?null:Number(waypoint.value))){
     assisted=false;persist();update();atlas.close();
   }
 };
 let regional=false;
 function drawAtlas(){
   drawMap($<HTMLCanvasElement>('overview'),true,regional);
   $('mapZoom').textContent=regional?tr('＋ Peta dekat','＋ Local view'):tr('− Semua laluan','− All routes');
 }
 $('mapZoom').onclick=()=>{regional=!regional;drawAtlas()};
 function showMap(){
   if(!running||opened)return;
   offers.pause();opened=true;resetInput();
   const outside=([x,z]:[number,number])=>Math.abs(x)>590||Math.abs(z)>740;
   regional=outside(sim.p)||sim.route.some(i=>outside(data.nodes[i]));
   drawAtlas();
   waypoint.hidden=!!sim.active;
   waypoint.value=sim.destination===null?'':String(sim.destination);
   $('trip').textContent=sim.destination!==null?data.stops[sim.destination].name+' · '+routeMetres(sim)+' m':sim.active?data.stops[sim.phase==='pickup'?sim.active.from:sim.active.to].name+' · '+routeMetres(sim)+' m':locationLabel();
   atlas.showModal();
 }
 $('expand').onclick=showMap;
 $('dismiss').onclick=()=>atlas.close();
 atlas.onclose=()=>{offers.resetClock();opened=false;resetInput()};
 const roadside=$<HTMLDialogElement>('roadside');
 const call=$<HTMLButtonElement>('rescueAction');
 let dispatching=false;
 roadside.oncancel=e=>e.preventDefault();
 function rescuePanel(){
   if(!running||!sim.stranded){
     if(roadside.open)roadside.close();
     return;
   }
   const water=sim.incident==='water',tow=!!sim.incident;
   if(!roadside.open){
     assisted=false;resetInput();cloud.endChallenge();
     if(opened)close();
     roadside.showModal();
     persist();
   }
   roadside.dataset.cause=sim.incident??'repair';
   $('incidentTitle').textContent=water?'TENGGELAM!':tow?'STUCK!':'BREAKDOWN';
   $('quip').textContent=water?'Adui, kereta ani bukan perahu!':tow?'Bah, tayar sudah sangkut!':'Inda dapat jalan lagi, bos.';
   $('rescueTitle').textContent=water?'Water recovery':tow?'Stuck in the grass':'Repairs required';
   const price=tow?sim.towPrice:sim.emergency?0:sim.repairPrice;
   $('rescueInfo').textContent='Kondisi '+Math.ceil(sim.stats.condition)+'% · BND '+sim.stats.cash.toFixed(2)+
     (water?' · Water damage −35%':'')+(sim.active?' · Job kept':'')+
     (tow?'':sim.emergency?' · Emergency patch to 35%':' · Repair to 100%');
   const waiting=water&&sim.incidentAge<1.6;
   call.disabled=waiting||dispatching;
   call.textContent=dispatching?(tow?'Tow truck on the way…':'Repairing…'):waiting?'Locating vehicle…':
     (tow?'Call tow truck':sim.emergency?'Emergency repair':'Repair vehicle')+' · '+(price?'BND '+price:'Free');
   $('dispatchProgress').hidden=!dispatching;
 }
 call.onclick=()=>{
   if(!sim.stranded||dispatching)return;
   const tow=!!sim.incident;
   dispatching=true;rescuePanel();
   setTimeout(()=>{
     if(tow)sim.callTow();else sim.roadsideRepair();
     dispatching=false;resetInput();view.beginDrive();persist();update();
     if(!sim.stranded)toast(tow?'Back on the road · GPS updated':'Bisai sudah · ready to drive');
   },1800);
 };
 function guidance(){
   const cue=$('turnCue');
   cue.hidden=true;
   $('mapTurn').hidden=true;
   if(sim.target===null||sim.stranded||!$('action').hidden)return;
   if(sim.destination!==null){
     $('label').textContent='FREE ROAM · GPS';
     $('mission').textContent=data.stops[sim.destination].name;
     $('hint').textContent=routeMetres(sim)+' m · '+tr('Buka peta untuk tukar','Change on map');
   }
   const turn=nextTurn(sim);
   cue.hidden=false;
   if(!turn){cue.textContent='Return to road · GPS';return}
   const label=turn.direction==='uturn'?tr('Pusing balik','U-turn'):
     turn.direction==='left'?tr('Belok kiri','Turn left'):
     turn.direction==='right'?tr('Belok kanan','Turn right'):tr('Terus','Straight');
   cue.textContent=label+' · '+(turn.metres<5?tr('sekarang','now'):turn.metres+' m');
   $('mapTurn').textContent=cue.textContent;
   $('mapTurn').hidden=false;
 }
 function update(){let h=Math.floor(sim.stats.time/60),m=Math.floor(sim.stats.time%60);$('time').textContent=String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');$('weather').textContent=sim.weather==='rain'?tr('☂ HUJAN','☂ RAIN'):tr('☀ CERAH','☀ CLEAR');$('cash').textContent='$'+sim.stats.cash.toFixed(2);$('speed').textContent=String(Math.round(Math.abs(sim.speed)*3.6));$('gear-label').textContent=(sim.speed<-.25?'R · ':'')+'KM/J';$('fuel').style.width=sim.stats.fuel+'%';$('condition').style.width=sim.stats.condition+'%';$('fuelval').textContent=Math.round(sim.stats.fuel)+'%';$('condval').textContent=Math.round(sim.stats.condition)+'%';$('road').textContent=locationLabel();$('assist').classList.toggle('on',assisted);$('assist').textContent='GPS bantuan: '+(assisted?'ON':'OFF');$('phone').innerHTML='▦ <span>'+tr('Telefon','Phone')+'</span>';if(sim.active&&sim.target!==null){const d=distance(sim.p,data.nodes[sim.target]);$('label').textContent='BRU '+sim.active.service.toUpperCase()+' · BND '+sim.active.pay+cloud.badge;$('mission').textContent=(sim.phase==='pickup'?tr('Ambil · ','Pick up · ','Ambil · '):tr('Hantar · ','Drop off · '))+data.stops[sim.phase==='pickup'?sim.active.from:sim.active.to].name;$('hint').textContent=tr('Penanda GPS','GPS marker')+' · '+(sim.route.length?routeMetres(sim):Math.round(d/data.metadata.scale))+' m';$('action').hidden=d>12||Math.abs(sim.speed)>4;$('action').textContent=sim.phase==='pickup'?tr('Ambil [E]','Pick up [E]'):tr('Hantar [E]','Drop off [E]')}else{$('label').textContent='FREE ROAM · BSB';$('mission').textContent=tr('Selamat datang ke Bandar!','Welcome to Bandar!');$('hint').textContent=(sim.bookings.online?tr('Online · Menunggu tempahan','Online · Waiting for bookings'):tr('Offline · Telefon → Job','Offline · Phone → Jobs'));$('action').hidden=true}guide();
   $('horn').classList.toggle('bonus',!!sim.atPickup&&!sim.tipReady);
   if(sim.active&&sim.atPickup){
     const total=greetings[sim.active.person][0];
     $('hint').textContent=sim.tipReady?'✓ +BND 3 on delivery · Ambil [E]':`Optional · Hon [H] ${sim.beeps}/${total} → +BND 3`;
   }
   $('condition').style.background=sim.stats.condition<=35?'#ff7057':'';
   guidance();
   if(sim.offRoadTime>0&&!sim.stranded)$('hint').textContent='Grass · steer back onto the road!';
   if(sim.target===null)$('assist').textContent=tr('Pilih destinasi','Choose destination');
   rescuePanel();drawMap(map)}
 function frame(t:number){const dt=Math.min(.30,(t-last)/1000);last=t;if(running&&!opened){const health=sim.stats.condition,disabled=sim.stranded;let throttle=stickDrive.value!==0?stickDrive.value*(stickDrive.value<0?.8:1):(keys.has('up')?1:0)-(keys.has('down')?.7:0),steer=stickSteer.value!==0?stickSteer.value:(keys.has('right')?1:0)-(keys.has('left')?1:0);for(let remain=dt;remain>0;){const step=Math.min(.035,remain);sim.tick(step,{throttle,steer,brake:keys.has('brake')||(mobileInput&&!assisted&&Math.abs(throttle)<.04),assist:assisted});remain-=step;}if(!sim.stats.guided&&!sim.active){
   if(lesson===0&&sim.speed>.25)lesson++;
   else if(lesson===1&&Math.abs(steer)>.15)lesson++;
   else if(lesson===2&&sim.speed<-.25)lesson++;
   else if(lesson===3&&keys.has('brake')&&Math.abs(sim.speed)<.2)lesson++;
 }
 if(sim.target===null&&assisted){assisted=false;persist()}
 if(sim.stats.condition!==health||sim.stranded!==disabled){update();persist()}
 if(!sim.stranded)cloud.visit('drive');
 if(sim.events.length)toast(sim.events.shift()!);if(t>saveAt+4000){persist();saveAt=t}}else if(opened)sim.speed*=Math.exp(-dt*4);
 const warning=!sim.stranded&&(sim.offRoadTime>0||sim.now-sim.lastImpact<3.6);
 if(countEnabled&&presence.optedIn&&t>lastUI+120)
   void presence.tick(t,running&&!opened&&!document.hidden&&!sim.stranded);
 offers.tick(!running||opened||warning);
 view.draw(sim,dt);if(gain&&osc&&audio){gain.gain.setTargetAtTime(running&&!muted&&!opened?.016+Math.abs(sim.speed)*.0018:0,audio.currentTime,.1);osc.frequency.setTargetAtTime([42,36,29,53][sim.stats.car]+Math.abs(sim.speed)*4,audio.currentTime,.08)}if(t>lastUI+120){update();lastUI=t}if(t>toastUntil)$('dialog').classList.remove('visible');frames++;if(t-fpsAt>=1000){fps=frames*1000/(t-fpsAt);frames=0;fpsAt=t;if(t>4000&&fps<24&&view.renderer.getPixelRatio()>.72){view.renderer.setPixelRatio(.7);view.resize()}}requestAnimationFrame(frame)}
 addEventListener('pagehide',()=>persist());update();requestAnimationFrame(frame);
 // Read-only diagnostic surface used by QA; no save or state mutation functions.
 Object.defineProperty(window,'bruDiagnostics',{get:()=>({fps,condition:sim.stats.condition,incident:sim.incident,assisted,car:sim.stats.car,paint:sim.stats.paint,duck:sim.stats.duck,beeps:sim.beeps,tips:sim.stats.tips,calls:view.drawCalls,triangles:view.triangles,position:sim.p.slice(),speed:sim.speed,completed:sim.stats.completed,cash:sim.stats.cash,phase:sim.phase,active:sim.active?.service,target:sim.target!==null?data.nodes[sim.target]:null,roadCount:data.roads.length,buildings:data.buildings.length,steering:stickSteer.value,throttle:stickDrive.value,heading:sim.heading,cameraYaw:view.cameraYaw,worldReady:true})});
}
boot().catch(e=>{$('error').hidden=false;$('error').textContent='BRU: Open Roads gagal dibuka. Cuba browser WebGL yang menyokong grafik 3D. '+e.message;console.error(e)});

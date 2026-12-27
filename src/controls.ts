/** Independent pointer-captured, self-centering analog controls for two thumbs. */
export const clampAxis=(v:number)=>Math.max(-1,Math.min(1,v));
export function analogAxis(delta:number,radius:number,deadZone=.10){const v=clampAxis(delta/Math.max(1,radius)),a=Math.abs(v);return a<=deadZone?0:Math.sign(v)*((a-deadZone)/(1-deadZone))**1.18}
export interface Joystick {value:number;reset():void}
export function bindJoystick(root:HTMLElement,axis:'x'|'y',onInput:()=>void):Joystick{
 const thumb=root.querySelector<HTMLElement>('.stick-thumb')!;
 let pointer:number|null=null,cx=0,cy=0,radius=1,value=0;
 const set=(n:number)=>{value=n;const travel=n*radius*(axis==='y'?-1:1);thumb.style.transform=axis==='x'?`translate(calc(-50% + ${travel}px),-50%)`:`translate(-50%,calc(-50% + ${travel}px))`;root.setAttribute('aria-valuenow',String(Math.round(n*100)));root.classList.toggle('tilted',Math.abs(n)>.02)};
 const reset=()=>{const old=pointer;pointer=null;set(0);root.classList.remove('held');if(old!==null&&root.hasPointerCapture(old))try{root.releasePointerCapture(old)}catch{}};
 const move=(e:PointerEvent)=>{if(e.pointerId!==pointer)return;e.preventDefault();const d=axis==='x'?e.clientX-cx:cy-e.clientY;set(analogAxis(d,radius));onInput()};
 root.addEventListener('pointerdown',e=>{if(pointer!==null)return;e.preventDefault();pointer=e.pointerId;const b=root.getBoundingClientRect();cx=b.left+b.width/2;cy=b.top+b.height/2;radius=Math.max(20,Math.min(b.width,b.height)*.34);root.setPointerCapture(e.pointerId);root.classList.add('held');move(e)});
 root.addEventListener('pointermove',move);for(const evt of ['pointerup','pointercancel','lostpointercapture'])root.addEventListener(evt,e=>{if((e as PointerEvent).pointerId===pointer)reset()});
 root.addEventListener('keydown',e=>{const neg=axis==='x'?'ArrowLeft':'ArrowDown',pos=axis==='x'?'ArrowRight':'ArrowUp';if(e.key===neg||e.key===pos){e.preventDefault();e.stopPropagation();set(e.key===neg?-1:1);onInput()}});
 root.addEventListener('keyup',e=>{if(e.key.startsWith('Arrow')){e.stopPropagation();reset()}});
 root.addEventListener('blur',reset);
 return{get value(){return value},reset};
}

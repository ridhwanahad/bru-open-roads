import * as T from 'three';
import {frontages} from './frontage.ts';
import {nearestSegment,type Network,type Point} from './world.ts';

// Fit original stylised shop bays and terminal glazing to the real kerbside
// face. All structural posts stay next to the wall, outside the traffic lane.
export function pickupSites(scene:T.Scene,net:Network){
  const waiting=new Map<number,Point>();
  for(const b of net.data.buildings){
    if(b.landmark!=='market'&&b.landmark!=='terminal')continue;
    const terminal=b.landmark==='terminal';
    const stop=net.data.nodes[net.data.stops[terminal?5:6].node];
    const face=frontages(b.p,net).map(f=>({...f,...nearestSegment(stop,f.a,f.b)}))
      .sort((a,b)=>a.d-b.d)[0];
    const root=new T.Group();
    scene.add(root);
    const [nx,nz]=face.normal;
    const along=terminal?4.2:-4.1;
    waiting.set(terminal?5:6,[face.q[0]+nx*1.02+nz*along,face.q[1]+nz*1.02-nx*along]);
    root.position.set(face.q[0],0,face.q[1]);root.rotation.y=Math.atan2(nx,nz);
    const color=(c:number)=>new T.MeshStandardMaterial({color:c});
    const trim=color(terminal?0xe4ebe9:0xffdc92),roof=color(terminal?0x456b85:0x237569);
    const glass=new T.MeshStandardMaterial({color:0x28566a,roughness:.22,emissive:0x0b2634});
    const stallColors=[0xde7845,0x398375,0xe8af37].map(color);
    const panel=(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>{
      const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),m);
      mesh.position.set(x,y,z);root.add(mesh);return mesh;
    };
    const count=terminal?8:4;
    for(let i=-count;i<=count;i++){
      const x=i*3.6;
      if(terminal){
        panel(x,6,.29,3.6,12,.12,glass);
        panel(x,6,.37,.13,12,.12,trim);
        for(const y of [3,6,9,12])panel(x,y,.37,3.6,.12,.12,trim);
      }else{
        panel(x,2.98,.78,3.56,.15,1.4,stallColors[(i+count)%3]).rotation.x=.26;
        panel(x,.52,.49,3.3,1,.38,roof);
        panel(x-1.71,1.55,.4,.14,3.1,.14,trim);
      }
    }
    const span=(2*count+1)*3.6;
    panel(0,terminal?4.2:3.36,1,span,.28,2,roof);
    panel(0,terminal?4.38:3.52,1.96,span,.1,.12,trim);
    if(terminal)for(let i=-3;i<=3;i++)panel(i*8,2,.47,.34,4,.3,trim);
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128;
    const c=canvas.getContext('2d')!;
    c.fillStyle=terminal?'#113956':'#134438';c.fillRect(0,0,1024,128);
    c.fillStyle='#f9cd60';c.fillRect(0,0,1024,6);c.fillRect(0,122,1024,6);
    c.textAlign='center';c.fillStyle='white';c.font='bold 78px sans-serif';
    c.fillText(terminal?'BWN   |   KETIBAAN   ·   ARRIVALS':'PASAR GADONG',512,91,958);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const sign=new T.Mesh(new T.PlaneGeometry(14,1.75),new T.MeshBasicMaterial({map}));
    sign.position.set(0,terminal?5.28:4.43,1.97);root.add(sign);
    // Smaller side-facing blades are readable on the approach.
    for(const x of [-7,7]){
      const blade=sign.clone();blade.scale.setScalar(.27);blade.rotation.y=x<0?-Math.PI/2:Math.PI/2;
      blade.position.set(x,terminal?3.7:2.54,2.1);root.add(blade);
    }
  }
  return waiting;
}

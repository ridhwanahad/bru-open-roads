import * as T from 'three';
import {mapFrame,distance,nearestSegment,type Network,type Point} from './world.ts';
import {cars,type Simulation} from './simulation.ts';

// All night effects share this ramp, including the early hours after midnight.
export function nightLevel(minutes:number){
  const t=Math.min(1,Math.max(0,(Math.abs(minutes-720)-315)/45));
  return t*t*(3-2*t);
}

export type StreetLamp={base:Point,head:Point,yaw:number};
export function streetLamps(net:Network){
  const lamps:StreetLamp[]=[];
  const cells=new Map<string,Point[]>();
  const key=(x:number,z:number)=>Math.floor(x/20)+':'+Math.floor(z/20);
  // Give through roads priority over closely spaced service lanes.
  for(const [a,b,width] of [...net.data.roads].sort((u,v)=>v[2]-u[2])){
    const length=distance(a,b);
    if(length<4)continue;
    const tangent=Math.atan2(b[0]-a[0],b[1]-a[1]);
    const steps=Math.ceil(length/26);
    for(let i=0;i<steps;i++){
      const t=(i+.5)/steps,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;
      const mid:Point=[x,z];
      let occupied=false;
      for(const dx of [-20,0,20])for(const dz of [-20,0,20]){
        if(cells.get(key(x+dx,z+dz))?.some(other=>distance(mid,other)<19))occupied=true;
      }
      if(occupied)continue;
      for(const sign of [1,-1]){
        const nx=Math.cos(tangent)*sign,nz=-Math.sin(tangent)*sign;
        const base:Point=[x+nx*(width/2+1),z+nz*(width/2+1)];
        if(net.blocked(base)||net.onWater(base))continue;
        let clear=true;
        for(const id of net.nearby(net.grid,base)){
          const [u,v,w]=net.data.roads[id];
          if(nearestSegment(base,u,v).d<w/2+.75){clear=false;break}
        }
        if(!clear)continue;
        const head:Point=[base[0]-nx*2.4,base[1]-nz*2.4];
        lamps.push({base,head,yaw:tangent});
        const k=key(x,z),list=cells.get(k)??[];
        list.push(mid);cells.set(k,list);
        break;
      }
    }
  }
  return lamps;
}

function glowTexture(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,0,32,32,32);
  for(const [t,a] of [[0,1],[.1,.64],[.26,.23],[.55,.065],[1,0]])
    g.addColorStop(t,'rgba(255,255,255,'+a+')');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(c);
}

export class NightLighting{
  private readonly frame:ReturnType<typeof mapFrame>;
  readonly lamps:StreetLamp[];
  readonly bulbs=new T.MeshStandardMaterial({color:0xf7f2db,emissive:0xffd391});
  readonly trafficFront=new T.MeshStandardMaterial({color:0xfff8df,emissive:0xfff5d4});
  readonly trafficRear=new T.MeshStandardMaterial({color:0xa42220,emissive:0xff1005});
  private readonly beams=new T.Group();
  private readonly rearSpill=new T.Mesh(new T.PlaneGeometry(3.5,3.6),
    new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
  private readonly nearby=new Map<string,Point[]>();
  private readonly map:T.CanvasTexture;
  private readonly surfaces=new Set<T.MeshStandardMaterial>();
  private readonly glow=glowTexture();
  private readonly halos:T.Points<T.BufferGeometry,T.PointsMaterial>;
  private readonly rear=new T.SpriteMaterial({map:this.glow,color:0xff200a,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false});
  private readonly front=new T.SpriteMaterial({map:this.glow,color:0xfff4da,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false});
  private readonly pairs=[-1,1].map(side=>{
    const light=new T.SpotLight(0xfff6de,0,37,.46,.88,.55);
    const tail=new T.Sprite(this.rear),lens=new T.Sprite(this.front);
    return {side,light,tail,lens};
  });
  constructor(scene:T.Scene,net:Network){
    this.lamps=streetLamps(net);
    // Each ground material samples the same world-space
    // irradiance field. No per-pole point lights or shadow passes.
    const canvas=document.createElement('canvas');
    const f=this.frame=mapFrame(net.data);
    canvas.width=f.pixelsX;canvas.height=f.pixelsZ;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#000';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(canvas.width/f.width,canvas.height/f.height);ctx.translate(-f.x,-f.z);ctx.globalCompositeOperation='lighter';
    const points:number[]=[];
    for(const {head:[x,z]} of this.lamps){
      const g=ctx.createRadialGradient(x,z,0,x,z,15);
      g.addColorStop(0,'#ffad53');g.addColorStop(.35,'#904e21');
      g.addColorStop(.7,'#2d1f10');g.addColorStop(1,'#000');
      ctx.fillStyle=g;ctx.fillRect(x-15,z-15,30,30);
      points.push(x,6.61,z);
      // Store once for each grid cell reached by this pool of light.
      for(let u=Math.floor((x-15)/30);u<=Math.floor((x+15)/30);u++){
        for(let v=Math.floor((z-15)/30);v<=Math.floor((z+15)/30);v++){
          const cell=u+':'+v,spots=this.nearby.get(cell)??[];
          spots.push([x,z]);this.nearby.set(cell,spots);
        }
      }
    }
    this.map=new T.CanvasTexture(canvas);
    this.map.flipY=false;this.map.channel=1;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    this.halos=new T.Points(geo,new T.PointsMaterial({color:0xffcf80,map:this.glow,
      size:5.8,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    this.rearSpill.material.map=this.glow;
    this.rearSpill.rotation.x=-Math.PI/2;
    this.beams.add(this.rearSpill);
    scene.add(this.halos,this.beams);
    // The beam rig belongs to the scene, so hiding the car in cockpit mode
    // does not also hide the lights.
    for(const {light,tail,lens} of this.pairs)this.beams.add(light,light.target,tail,lens);
  }
  pave(geometries:T.BufferGeometry[],material:T.MeshStandardMaterial,ground=false){
    for(const geo of geometries){
      const p=geo.getAttribute('position'),uv=new Float32Array(2*p.count);
      for(let i=0;i<p.count;i++){
        uv[i*2]=(p.getX(i)-this.frame.x)/this.frame.width;
        uv[i*2+1]=((ground?-p.getY(i):p.getZ(i))-this.frame.z)/this.frame.height;
      }
      geo.setAttribute('uv1',new T.BufferAttribute(uv,2));
    }
    material.lightMap=this.map;this.surfaces.add(material);
    return material;
  }
  illumination([x,z]:Point){
    let intensity=0;
    const spots=this.nearby.get(Math.floor(x/30)+':'+Math.floor(z/30));
    if(spots)for(const [u,v] of spots){
      intensity=Math.max(intensity,1-Math.hypot(u-x,v-z)/15);
    }
    return intensity*intensity;
  }
  update(sim:Simulation,night:number,bodyVisible:boolean){
    const power=Math.max(night,sim.weather==='rain'?.54:0);
    this.beams.visible=sim.incident!=='water';
    this.bulbs.emissiveIntensity=night*4;
    this.trafficFront.emissiveIntensity=power*3;
    this.trafficRear.emissiveIntensity=power*1.35;
    this.halos.visible=night>0;this.halos.material.opacity=night*.88;
    for(const m of this.surfaces)m.lightMapIntensity=night*5.4;
    this.beams.position.set(sim.p[0],0,sim.p[1]);this.beams.rotation.y=sim.heading;
    this.rear.opacity=sim.braking?.92:power*.52;
    this.front.opacity=power*.8;
    const half=cars[sim.stats.car].length/2;
    const reversing=sim.speed<-.1;
    this.rearSpill.visible=bodyVisible&&power>0;
    this.rearSpill.position.set(0,.079,-half-.65);
    this.rearSpill.material.color.setHex(reversing?0xfff7db:0xff2006);
    this.rearSpill.material.opacity=power*(reversing?.72:sim.braking?.65:.24);
    for(const {side,light,lens,tail} of this.pairs){
      light.intensity=power*62;
      light.position.set(side*.6,.78,half+.1);
      light.target.position.set(side*1.72,-.6,half+15);
      lens.visible=bodyVisible&&power>0;tail.visible=bodyVisible&&this.rear.opacity>0;
      lens.position.copy(light.position);lens.scale.setScalar(1.8);
      tail.position.set(side*(sim.stats.car===2?.76:.61),.77,-half-.09);
      tail.scale.setScalar(sim.braking?1.9:1.34);
    }
  }
}

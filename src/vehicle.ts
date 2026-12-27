import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {cars,paints,type Simulation} from './simulation.ts';

// Cross sections run from the rear to the nose. Each tuple gives depth,
// half-width at the sill, half-width at the roof, and roof height.
type Section=[number,number,number,number];
function cabin(rows:Section[]){
  const points:number[]=[];
  const rings=rows.map(([z,w,r,h])=>[[-w,.86,z],[-r,h,z],[r,h,z],[w,.86,z]]);
  for(let i=1;i<rings.length;i++){
    const a=rings[i-1],b=rings[i];
    for(let j=0;j<3;j++)points.push(...a[j],...a[j+1],...b[j],...b[j],...a[j+1],...b[j+1]);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geo.computeVertexNormals();
  return geo;
}

const litLens=new T.Color(0xfff5dc);
const finish=(color:number,roughness=.45)=>new T.MeshStandardMaterial({color,roughness});
export class DriverCar extends T.Group{
  shell=new T.Group();
  paint=finish(0xffffff,.24);
  tail=new T.MeshBasicMaterial({color:0xb31a1e});
  lamps=new T.MeshBasicMaterial({color:0xfff3dc});
  reverse=new T.MeshBasicMaterial({color:0x643f30});
  wheels:T.Group[]=[];
  duck=new T.Group();
  constructor(readonly index:number,contact:T.Texture){
    super();
    const truck=index===2,gt=index===3,hatch=index===0;
    const half=cars[index].length/2,axle=half-.62;
    const black=finish(0x16212b),chrome=finish(0xb6c5cf,.25);
    const glass=finish(0x24465a,.14);
    glass.side=T.DoubleSide;
    // Soft sky bands on the tinted glass without an extra reflection render.
    glass.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 reflected = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float sheen = smoothstep(.02,.42,reflected.y)*(1.-.55*smoothstep(.5,.8,reflected.y));
        float streak = .045 * smoothstep(.86,.97,sin(16.*reflected.y + reflected.x*5.));
        outgoingLight+=vec3(.28,.62,.83)*(sheen*.25+streak)*min(1.,outgoingLight.b*12.);
        #include <opaque_fragment>
      `);
    };
    const roof=truck?1.73:gt?1.29:hatch?1.52:1.46;
    const rear=truck?-.1:hatch?-half+.18:-half+.58;
    const front=half-.72,start=rear+(truck?.07:hatch?.32:gt?1.06:.75),end=front-(gt?.87:.67);
    const groups=new Map<T.Material,T.BufferGeometry[]>();
    const part=(material:T.Material,geo:T.BufferGeometry)=>{
      const group=groups.get(material)??[];
      group.push(geo.index?geo.toNonIndexed():geo);
      groups.set(material,group);
    };
    const panel=(m:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,r=.02,rx=0)=>{
      const geo=new RoundedBoxGeometry(w,h,d,1,r);
      geo.rotateX(rx).translate(x,y,z);part(m,geo);
    };
    this.paint.metalness=.16;
    panel(this.paint,1.87,.65,2*half,0,.66,0,.17);
    panel(black,1.81,.17,2*half+.025,0,.38,0,.07);
    panel(this.paint,1.73,.13,half-front+.15,0,.97,(half+front)/2-.08,.06);
    part(glass,cabin([[rear,.805,.795,.94],[start,.824,.695,roof],[end,.824,.695,roof],[front,.808,.79,.94]]));
    panel(gt?black:this.paint,1.47,.11,end-start+.15,0,roof, (start+end)/2,.055);
    // Hatch glass and windshield borders, window trim and door handles.
    for(const side of [-1,1]){
      for(const [a,b] of [[rear,start],[front,end]]){
        const pillar=new T.CylinderGeometry(.045,.055,1,7);
        const v=new T.Vector3(side*.8,.94,a),u=new T.Vector3(side*.69,roof,b);
        const direction=u.clone().sub(v);
        pillar.scale(1,direction.length(),1);
        pillar.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.normalize()));
        v.lerp(u,.5);part(this.paint,pillar.translate(v.x,v.y,v.z));
      }
      const divider=new T.BoxGeometry(.06,roof-.91,.11);
      divider.rotateZ(side*.23).translate(.755*side,(roof+.94)/2,start+(end-start)*.55);
      part(black,divider);
      panel(chrome,.05,.045,front-rear,side*.83,.986,(front+rear)/2);
      panel(black,.27,.14,.18,side*.956,1.08,front-.36,.06);
      panel(this.paint,.265,.085,.175,side*.956,1.124,front-.36,.045);
      panel(chrome,.04,.04,.2,side*.935,.82,end-.34);
      panel(black,.07,.12,axle*2,side*.924,.4,0);
      panel(this.lamps,.50,.14,.08,side*.6,.77,half-.012,.04);
      panel(this.tail,truck?.17:.48,truck?.38:.136,.085,side*(truck?.76:.61),.77,-half+.005,.04);
      panel(this.reverse,.14,.06,.09,side*.55,.635,-half);
      panel(chrome,.18,.078,.14,side*.6,.34,-half);
      if(gt)panel(black,.07,.19,.1,side*.56,1.05,-half+.13);
    }
    panel(black,.82,.21,.07,0,.62,-half);
    const plate=document.createElement('canvas');
    plate.width=256;plate.height=64;
    const ctx=plate.getContext('2d')!;
    ctx.fillStyle='#090d13';ctx.fillRect(0,0,256,64);ctx.fillStyle='white';
    ctx.font='bold 51px sans-serif';ctx.textAlign='center';ctx.fillText('BRU 673',128,50);
    const id=new T.Mesh(new T.PlaneGeometry(.65,.164),new T.MeshBasicMaterial({map:new T.CanvasTexture(plate)}));
    id.position.set(0,.62,-half-.04);id.rotation.y=Math.PI;this.shell.add(id);
    panel(chrome,.13,.045,.07,0,.838,-half);
    panel(black,1.1,.19,.07,0,.64,half);
    if(truck){
      panel(black,1.67,.14,half-.2,0,.94,-half/2-.05);
      for(const x of [-.86,.86])panel(this.paint,.135,.29,half,x,1,-half/2);
      panel(this.paint,1.78,.26,.13,0,1,-half+.05);
      for(const x of [-.38,.38]){
        panel(finish(0xc08a50),.69,.52,.85,x,1.27,-1.05,.02);
        panel(black,.09,.53,.86,x,1.27,-1.05);
      }
    }else{
      const spoiler=gt?-half+.12:start;
      panel(black,1.54,.067,.225,0,gt?1.16:roof+.03,spoiler);
      panel(this.tail,.55,.043,.075,0,gt?1.155:roof-.02,spoiler-.11);
    }
    for(const [m,pieces] of groups){
      const geo=mergeGeometries(pieces)!;
      this.shell.add(new T.Mesh(geo,m));
      pieces.forEach(g=>g.dispose());
    }
    this.add(this.shell);
    const shadow=new T.Mesh(new T.PlaneGeometry(3.6,half*2+1.8),new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.081;this.add(shadow);
    const tire=new T.CylinderGeometry(.346,.346,.235,20).rotateZ(Math.PI/2);
    const rim=new T.CylinderGeometry(.222,.222,.25,18).rotateZ(Math.PI/2);
    const spokes=mergeGeometries(Array.from({length:4},(_,j)=>
      new T.BoxGeometry(.266,.38,.046).rotateX(j*Math.PI/4)))!;
    const alloy=finish(0xd0d7df,.23);
    for(const x of [-.86,.86])for(const z of [-axle,axle]){
      const wheel=new T.Group();
      wheel.position.set(x,.35,z);
      wheel.add(new T.Mesh(tire,black),new T.Mesh(rim,black),new T.Mesh(spokes,alloy));
      wheel.rotation.order='YXZ';
      this.add(wheel);this.wheels.push(wheel);
    }
    this.duck.position.set(0,roof+.08,(start+end)/2);
    this.shell.add(this.duck);
    const yellow=finish(0xffc32b);
    function bulb(material:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
      const mesh=new T.Mesh(new T.SphereGeometry(1,14,10).scale(w,h,d),material);
      mesh.position.set(x,y,z);
      return mesh;
    }
    this.duck.add(bulb(yellow,0,.16,0,.25,.19,.29),
      bulb(yellow,0,.37,-.13,.195,.194,.195),
      bulb(finish(0xf46920),0,.32,-.31,.132,.046,.10));
    for(const x of [-1,1]){
      this.duck.add(bulb(black,x*.087,.405,-.302,.024,.03,.02),
        bulb(yellow,x*.225,.165,.006,.072,.095,.14));
    }
  }

  update(sim:Simulation,dt:number,night:number){
    this.duck.visible=sim.stats.duck;
    if(this.duck.visible){
      this.duck.rotation.z=sim.steerInput*.39+Math.sin(sim.now*6)*.1;
      this.duck.rotation.x=Math.sin(sim.now*17)*Math.min(.12,Math.abs(sim.speed)*.009);
      this.duck.scale.setScalar(1+.24*Math.max(0,1-(sim.now-sim.lastHonk)*3));
    }
    this.paint.color.set(paints[sim.stats.paint]||cars[this.index].color);
    this.lamps.color.set(0xc2d1d6).lerp(litLens,night).multiplyScalar(1+night*2);
    this.tail.color.set(sim.braking?0xff4331:0x981920).multiplyScalar(sim.braking?3.2:1+night*1.65);
    this.reverse.color.set(sim.speed<-.1?0xfffdd7:0x763c32);
    const speed=sim.speed;
    for(const w of this.wheels){
      w.rotation.x+=speed*dt/.346;
      if(w.position.z>0)w.rotation.y=-sim.steerInput*.42;
    }
    const ease=1-Math.exp(-dt*9);
    this.shell.rotation.z+=(-sim.steerInput*Math.min(1,Math.abs(speed)/10)*.045-this.shell.rotation.z)*ease;
    this.shell.rotation.x+=((sim.braking?T.MathUtils.clamp(speed*.006,-.033,.033):0)-this.shell.rotation.x)*ease;
  }
}

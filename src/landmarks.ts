import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {nearestSegment,type Point,type WorldData} from './world.ts';
const cream=new THREE.MeshStandardMaterial({color:0xf3ebd9,roughness:.47});
const pale=new THREE.MeshStandardMaterial({color:0xfff9e9,roughness:.55});
const gold=new THREE.MeshStandardMaterial({color:0xdca82c,roughness:.21,metalness:.32,emissive:0x7a4e0c,emissiveIntensity:.14});
const dark=new THREE.MeshStandardMaterial({color:0x244c4c,roughness:.45});
const green=new THREE.MeshStandardMaterial({color:0x1c755a,roughness:.68});
const stone=new THREE.MeshStandardMaterial({color:0xa9977d,roughness:.9});
const mat=(c:number)=>new THREE.MeshStandardMaterial({color:c,roughness:.7});
const add=(g:THREE.Group,geo:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number)=>{const mesh=new THREE.Mesh(geo,m);mesh.position.set(x,y,z);g.add(mesh);return mesh};
const box=(g:THREE.Group,m:THREE.Material,w:number,h:number,d:number,x:number,y:number,z:number)=>add(g,new THREE.BoxGeometry(w,h,d),m,x,y,z);
const cyl=(g:THREE.Group,m:THREE.Material,top:number,bot:number,h:number,x:number,y:number,z:number,n=12)=>add(g,new THREE.CylinderGeometry(top,bot,h,n),m,x,y,z);
const sphere=(g:THREE.Group,m:THREE.Material,r:number,x:number,y:number,z:number,sx=1,sy=1,sz=1)=>{let o=add(g,new THREE.SphereGeometry(r,20,12),m,x,y,z);o.scale.set(sx,sy,sz);return o};
function lathe(g:THREE.Group,m:THREE.Material,profile:number[][],x:number,y:number,z:number,segments=40){
 return add(g,new THREE.LatheGeometry(profile.map(v=>new THREE.Vector2(v[0],v[1])),segments),m,x,y,z)
}
function pointedWindow(g:THREE.Group,x:number,y:number,z:number,rotation:number,w:number,h:number){
 const s=new THREE.Shape();s.moveTo(-w/2,0);s.lineTo(w/2,0);s.lineTo(w/2,h*.68);s.quadraticCurveTo(w*.4,h*.88,0,h);s.quadraticCurveTo(-w*.4,h*.88,-w/2,h*.68);s.closePath();
 const win=add(g,new THREE.ShapeGeometry(s),dark,x,y,z);win.rotation.y=rotation;
 const s2=new THREE.Shape();const a=w/2+.14;s2.moveTo(-a,-.13);s2.lineTo(a,-.13);s2.lineTo(a,h*.68);s2.quadraticCurveTo(w*.49,h*.95,0,h+.22);s2.quadraticCurveTo(-w*.49,h*.95,-a,h*.68);s2.closePath();
 const border=add(g,new THREE.ShapeGeometry(s2),pale,x-Math.sin(rotation)*.035,y,z-Math.cos(rotation)*.035);border.rotation.y=rotation;
}
function smallTower(g:THREE.Group,x:number,z:number,height:number,starting=0){
 cyl(g,cream,1.02,1.22,height,x,starting+height/2,z,8);cyl(g,pale,1.36,1.36,.55,x,starting+height-.2,z,8);
 for(let q=0;q<8;q++){const a=q*Math.PI/4; cyl(g,pale,.11,.11,1.15,x+Math.cos(a)*.91,starting+height+.4,z+Math.sin(a)*.91,7);}
 cyl(g,pale,1.25,1.25,.40,x,starting+height+1.12,z,8);
 lathe(g,gold,[[0,0],[1.24,0],[1.32,.23],[1.16,.67],[.73,1.03],[.25,1.24],[0,1.55]],x,starting+height+1.3,z,20);
 cyl(g,gold,.025,.09,.65,x,starting+height+3.0,z,8);
}
const lantern=new THREE.MeshStandardMaterial({color:0xffe9aa,emissive:0xeed491,roughness:.32});
export function lightLandmarks(night:number){
  gold.emissiveIntensity=.14+night*2.8;
  lantern.emissiveIntensity=night*3;
  dark.emissive.setHex(0xffb45a);dark.emissiveIntensity=.62*night;
  for(const m of [cream,pale]){
    m.emissive.setHex(0xffdfa0);
    m.emissiveIntensity=night*.17;
  }
}
function lamp(g:THREE.Group,x:number,z:number){
 cyl(g,mat(0x243c32),.09,.13,3.6,x,1.8,z,7);
 sphere(g,lantern,.24,x,3.73,z,1,1.18,1);
 cyl(g,green,.05,.26,.27,x,4.02,z,8)
}
function palm(g:THREE.Group,x:number,z:number,h:number){
 const bark=mat(0x8a7562),leaves=mat(0x397c37);cyl(g,bark,.19,.29,h,x,h/2,z,7);
 for(let i=0;i<7;i++){const a=i*2*Math.PI/7;const points:THREE.Vector3[]=[];for(let j=0;j<=7;j++){const t=j/7;points.push(new THREE.Vector3(Math.cos(a)*t*3,Math.sin(Math.PI*t)*.65-t*.75,Math.sin(a)*t*3))}
  const shape=new THREE.BufferGeometry();const verts=[];for(let j=0;j<7;j++){let p=points[j],q=points[j+1],width=.52*Math.sin(Math.PI*j/7)+.06,ww=.52*Math.sin(Math.PI*(j+1)/7)+.06;const nx=-Math.sin(a),nz=Math.cos(a);verts.push(p.x+nx*width,p.y,p.z+nz*width,p.x-nx*width,p.y,p.z-nz*width,q.x+nx*ww,q.y,q.z+nz*ww,p.x-nx*width,p.y,p.z-nz*width,q.x-nx*ww,q.y,q.z-nz*ww,q.x+nx*ww,q.y,q.z+nz*ww)}
  shape.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));shape.computeVertexNormals();const m=leaves.clone();m.side=THREE.DoubleSide;add(g,shape,m,x,h,z)
 }
}
function mosque(position:Point){const g=new THREE.Group();g.position.set(position[0],0,position[1]);g.rotation.y=-.245;
 // White marble terraces and central drum. Main OSM footprint extruded by world renderer.
 box(g,stone,54,.48,36,0,.24,0);box(g,pale,49,.47,31,0,.72,0);
 box(g,cream,46,1.2,29,0,12.2,0);box(g,pale,47,.3,30,0,12.9,0);
 box(g,pale,20,2.3,20,0,13.95,0);cyl(g,cream,10.1,10.1,3.7,0,17,0,48);
 for(let i=0;i<36;i++){let a=i*2*Math.PI/36;let w=box(g,dark,.58,1.85,.14,Math.sin(a)*10.07,16.95,Math.cos(a)*10.07);w.rotation.y=a;let pillar=box(g,pale,.18,3,.28,Math.sin(a+.035)*10.2,17.05,Math.cos(a+.035)*10.2);pillar.rotation.y=a+.035}
 cyl(g,pale,10.6,10.6,.42,0,18.85,0,48);
 lathe(g,gold,[[0,0],[10.1,0],[10.5,1.15],[10.3,3.6],[9.2,5.9],[7.3,7.65],[5.0,8.9],[2.35,9.75],[.6,10.15],[0,10.8]],0,19.0,0,64);
 lathe(g,pale,[[0,0],[.65,0],[.62,.9],[.22,2.4],[0,3.5]],0,29.5,0,16);cyl(g,gold,.02,.08,1.3,0,33.2,0,8);
 // Close the gap between the mapped core and the hand-built arcades.
 // Upper clerestory and deep reveals follow the long sides of the prayer hall.
 for(const sign of [-1,1]){
   box(g,cream,46.3,10.6,.38,0,6.22,sign*14.4);
   box(g,pale,47,.44,.9,0,8.47,sign*14.42);
   box(g,stone,45.9,.18,.64,0,8.18,sign*14.43);
   box(g,dark,32,1.28,.10,0,10.1,sign*14.64);
   for(let k=-20;k<=20;k++)box(g,pale,.11,1.36,.18,k*.8,10.1,sign*14.71);
   box(g,pale,32.6,.2,.36,0,10.79,sign*14.7);
   box(g,pale,32.6,.2,.36,0,9.41,sign*14.7);
   box(g,cream,.36,10.6,28.9,sign*23.1,6.22,0);
   box(g,pale,.88,.45,29.6,sign*23.15,8.47,0);
   box(g,pale,46,.28,.75,0,1.88,sign*14.38);
 }
 for(let i=0;i<4;i++){
   const r=10.42-i*.09;
   cyl(g,i===0?gold:pale,r,r,.15,0,18.91-i*.18,0,48);
 }
 // Repeated pointed arches and classical pilasters along the exterior.
 for(const z of [-14.7,14.7])for(let i=0;i<9;i++){let x=(i-4)*4.6;pointedWindow(g,x,2.0,z,z>0?0:Math.PI,1.93,4.75);box(g,pale,.36,8,.5,x+2.1,5.6,z)}
 for(const x of [-23.4,23.4])for(let i=0;i<5;i++){let z=(i-2)*5.0;pointedWindow(g,x,2.0,z,x>0?Math.PI/2:-Math.PI/2,1.95,4.85);box(g,pale,.50,8,.35,x,5.6,z+2.25)}
 for(const x of [-22.0,22.0])for(const z of [-12.2,12.2])smallTower(g,x,z,14.9);
 // Tall minaret, octagonal balcony and gilded crown.
 const mx=-20.5,mz=12.0;cyl(g,cream,1.46,1.87,27,mx,13.5,mz,8);cyl(g,pale,2.42,2.42,.55,mx,26.8,mz,12);
 for(let i=0;i<12;i++){let a=i*2*Math.PI/12;cyl(g,pale,.11,.11,2.5,mx+Math.cos(a)*1.76,28.1,mz+Math.sin(a)*1.76,6)}
 cyl(g,pale,2.25,2.25,.48,mx,29.6,mz,12);lathe(g,gold,[[0,0],[2.13,0],[2.24,.55],[1.68,1.75],[.6,2.6],[0,3.35]],mx,30,mz,32);cyl(g,pale,.025,.10,2,mx,34.3,mz,8);
 for(const y of [17,24.8,25.4,26.3])cyl(g,pale,1.89,1.89,.21,mx,y,mz,8);
 for(let i=0;i<8;i++){
   const angle=(i+.5)*Math.PI/4;
   const strip=box(g,stone,.14,6,.12,mx+Math.sin(angle)*1.48,21,mz+Math.cos(angle)*1.48);
   strip.rotation.y=angle;
 }
 // Lagoon-facing arched entrance (east-facing); exterior only.
 const entrance=new THREE.Group();entrance.position.set(24,0,0);entrance.rotation.y=Math.PI/2;box(entrance,cream,8,6,4,0,3,0);pointedWindow(entrance,0,.6,2.03,0,4.3,4.8);lathe(entrance,gold,[[0,0],[3,0],[3,.3],[2.6,1.15],[1.6,1.9],[0,2.1]],0,6,0,24);g.add(entrance);
 for(let i=0;i<7;i++){palm(g,-21+i*7,16.3,5.0);palm(g,-21+i*7,-16.3,4.6)}
 return g;
}
function museum(position:Point){const g=new THREE.Group();g.position.set(position[0],2.35,position[1]);
 // Raise the glazed drum above the mapped roof of the surrounding wings.
 cyl(g,pale,16,16,2.4,0,-1.16,0,48);const glass=mat(0x46858d),red=mat(0xb33635);cyl(g,pale,16,16,8,0,4,0,48);cyl(g,glass,16.1,16.1,2.8,0,5.5,0,48);cyl(g,pale,16.4,16.4,.66,0,7.4,0,48);cyl(g,red,16.1,16.1,1.6,0,8.35,0,48);
 // White scallops on the red band and a recessed ribbon of glazing.
 for(let i=0;i<64;i++){
   const a=i*Math.PI/32;
   const motif=new THREE.Shape();
   motif.moveTo(-.80,0);motif.lineTo(.80,0);
   motif.bezierCurveTo(.37,0,.45,1.25,0,1.25);
   motif.bezierCurveTo(-.45,1.25,-.37,0,-.80,0);
   const petal=add(g,new THREE.ShapeGeometry(motif,5),pale,Math.sin(a)*16.15,7.58,Math.cos(a)*16.15);
   petal.rotation.y=a;
   const mullion=box(g,pale,.095,2.86,.14,Math.sin(a)*16.14,5.5,Math.cos(a)*16.14);
   mullion.rotation.y=a;
 }
 for(const y of [4.68,5.45,6.14])cyl(g,pale,16.17,16.17,.065,0,y,0,64);
 cyl(g,pale,16.36,16.36,.25,0,9.15,0,64);
 cyl(g,stone,17.32,17.32,.22,0,3.68,0,64);
 cyl(g,pale,17.42,17.42,.56,0,3.98,0,64);
 const dome:number[][]=[[0,0],[16,0],[15.5,2.3],[13.7,4.7],[10.2,7.1],[5.1,8.9],[0,9.7]];
 lathe(g,pale,dome,0,9.2,0,64);
 // Fit both diagonals to the actual lathe profile. An ellipsoid left gaps.
 const wire=new THREE.LineBasicMaterial({color:0xb88b45,transparent:true,opacity:.86});
 for(let j=0;j<24;j++)for(const direction of [-1,1]){
   const points:THREE.Vector3[]=[];
   for(let k=0;k<=40;k++){
     const segment=Math.min(4,Math.floor(k/8)),t=k/8-segment;
     const [r0,h0]=dome[segment+1],[r1,h1]=dome[segment+2];
     const r=r0+(r1-r0)*t+.036;
     const theta=j*Math.PI/12+direction*k*.027;
     points.push(new THREE.Vector3(Math.sin(theta)*r,9.23+h0+(h1-h0)*t,Math.cos(theta)*r));
   }
   g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),wire));
 }
 lathe(g,pale,[[0,0],[.7,0],[.9,1.1],[.42,3],[0,5]],0,18.7,0,20);
 for(let i=0;i<12;i++){
   const a=i*Math.PI/6,x=Math.cos(a),z=Math.sin(a);
   cyl(g,cream,.38,.45,3.7,x*16.72,1.85,z*16.72,12);
   cyl(g,pale,.22,.27,2.96,x*16.24,5.7,z*16.24,12);
   cyl(g,gold,.29,.29,.18,x*16.24,7.07,z*16.24,12);
 }
 return g;
}
function clock(position:Point){const g=new THREE.Group();g.position.set(position[0],0,position[1]);const teal=mat(0x3a849a),white=mat(0xf7f4e5),black=mat(0x203536);cyl(g,stone,1.62,1.62,.16,0,.08,0,32);
 // Distinctive tapering turquoise monument with exposed circular faces, not a box tower.
 lathe(g,teal,[[0,0],[.38,0],[.55,2.1],[.95,4.65],[.55,5.5],[.1,7.15],[0,7.6]],0,.12,0,4);
 for(let i=0;i<3;i++){const f=new THREE.Group();f.rotation.y=i*Math.PI*2/3+.5;cyl(f,teal,.6,.30,1.6,0,4.5,.7,12).rotation.x=Math.PI/2;
 const back=cyl(f,teal,.84,.84,.27,0,4.5,1.52,40);back.rotation.x=Math.PI/2;const rim=add(f,new THREE.RingGeometry(.78,.83,40),white,0,4.5,1.668);const face=add(f,new THREE.CircleGeometry(.78,40),white,0,4.5,1.667);for(let k=0;k<12;k++){let a=k*Math.PI/6;const t=box(f,black,.035,.10,.018,Math.sin(a)*.67,4.5+Math.cos(a)*.67,1.69);t.rotation.z=-a}
 for(const[len,ang]of [[.57,-.7],[.38,1.27]]){const hand=box(f,black,.042,len,.02,-Math.sin(ang)*len*.42,4.5+Math.cos(ang)*len*.42,1.70);hand.rotation.z=ang}add(f,new THREE.CircleGeometry(.065,12),black,0,4.5,1.72);g.add(f)}return g;
}
function bake(g:THREE.Group){
 g.updateMatrixWorld(true);const buckets=new Map<string,{material:THREE.Material,geos:THREE.BufferGeometry[]}>(),lines:THREE.Line[]=[];
 g.traverse(o=>{if(o instanceof THREE.Mesh){const m=o.material as THREE.MeshStandardMaterial;const key=[m.type,m.color?.getHex(),m.roughness,m.metalness,m.emissive?.getHex(),m.emissiveIntensity,m.side].join(':');let b=buckets.get(key);if(!b){b={material:m,geos:[]};buckets.set(key,b)}let geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrixWorld);for(const k of Object.keys(geo.attributes))if(!['position','normal','uv'].includes(k))geo.deleteAttribute(k);if(!geo.getAttribute('uv'))geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count*2),2));if(!geo.getAttribute('normal'))geo.computeVertexNormals();b.geos.push(geo)}else if(o instanceof THREE.Line){const line=o.clone();line.geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);line.position.set(0,0,0);line.rotation.set(0,0,0);line.scale.set(1,1,1);lines.push(line)}});
 const out=new THREE.Group();for(const b of buckets.values()){let geo=mergeGeometries(b.geos);if(geo)out.add(new THREE.Mesh(geo,b.material));b.geos.forEach(g=>g.dispose())}lines.forEach(l=>out.add(l));return out;
}
// Check the full promenade section, including its posts and palm trunks.
// Samples are 0.9 units apart, so allow half a step beyond the 3-unit verges.
export function promenadeClear(data:WorldData,x:number,z:number){
 for(let k=-6;k<=6;k++){
   const point:Point=[x,z+k*.9];
   if(data.roads.some(([a,b,width])=>nearestSegment(point,a,b).d<=width/2+3.45))return false;
 }
 return true;
}
export function addBruneiLandmarks(scene:THREE.Scene,data:WorldData){
 if(data.landmarks.mosque){scene.add(bake(mosque(data.landmarks.mosque)));const g=new THREE.Group();let p=data.landmarks.mosque;
 // Landscaped eastern lagoon promenade with green/gold railing and old-style lamps.
 for(let i=0;i<14;i++){let z=20+i*10.8,x=102+Math.sin(i*.22)*3;
   if(!promenadeClear(data,x,z))continue;
   box(g,stone,3.1,.22,10.6,x,.12,z);box(g,green,.13,.12,10.5,x-1.45,.8,z);box(g,green,.13,.12,10.5,x-1.45,.42,z);for(let j=0;j<5;j++)box(g,gold,.12,.86,.13,x-1.45,.47,z-4+j*2);if(i%2===0)lamp(g,x+.9,z);if(i%3===0)palm(g,x+2.5,z,5.6)}
 // Small ceremonial barge motif on the lagoon, no interaction or religious interior.
 const b=new THREE.Group();b.position.set(p[0]-34,.2,p[1]+14);b.rotation.y=-.25;const hull=add(b,new THREE.CylinderGeometry(1,1,.55,12),cream,0,.25,0);hull.scale.set(4,1,12);box(b,pale,5,.6,13,0,.72,0);for(const z of [-5,-1.7,1.7,5]){box(b,cream,.35,3.3,.35,-2.2,2.5,z);box(b,cream,.35,3.3,.35,2.2,2.5,z)}box(b,gold,5.6,.34,13.2,0,4.1,0);for(const z of [-5,0,5])lathe(b,gold,[[0,0],[2,0],[1.7,.65],[.5,1.2],[0,1.65]],0,4.25,z,24);g.add(b);scene.add(bake(g))
 }
 if(data.landmarks.museum)scene.add(bake(museum(data.landmarks.museum)));
 if(data.landmarks['Brunei Clock Tower'])scene.add(bake(clock(data.landmarks['Brunei Clock Tower'])));
}

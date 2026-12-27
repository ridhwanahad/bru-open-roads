import {riverWidth} from './map.ts';
import {streetSigns} from "./signs.ts";
import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {type WorldData,type Point,Network,distance,inPolygon} from './world.ts';
import {type Simulation,cars} from './simulation.ts';
import {addBruneiLandmarks} from './landmarks.ts';
const mat=(color:number,roughness=.85)=>new THREE.MeshStandardMaterial({color,roughness});
const rand=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
const box=(w:number,h:number,d:number)=>new THREE.BoxGeometry(w,h,d);
const dummy=new THREE.Object3D();
function flat(poly:Point[],y:number){const s=new THREE.Shape();poly.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();const g=new THREE.ShapeGeometry(s);g.rotateX(-Math.PI/2);g.translate(0,y,0);return g}
function extrusion(poly:Point[],h:number){const s=new THREE.Shape();poly.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false});g.rotateX(-Math.PI/2);return g}
function segment(a:Point,b:Point,width:number,y:number){const len=distance(a,b);let g=new THREE.PlaneGeometry(width,len+.45);g.rotateX(-Math.PI/2);g.rotateY(Math.atan2(b[0]-a[0],b[1]-a[1]));g.translate((a[0]+b[0])/2,y,(a[1]+b[1])/2);return g}
function noiseTexture(base:string,kind:'asphalt'|'ground'|'stucco'){
 const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d')!;ctx.fillStyle=base;ctx.fillRect(0,0,128,128);
 for(let i=0;i<4800;i++){const x=rand(i*4+12)*128,y=rand(i*5+17)*128;ctx.fillStyle=i%3===0?'rgba(255,255,255,.045)':'rgba(0,0,0,.06)';let size=kind==='ground'?1+rand(i)*3:.5+rand(i)*1.2;ctx.fillRect(x,y,size,size)}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;return t;
}
function shadowTexture(){const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,2,32,32,32);g.addColorStop(0,'rgba(0,0,0,.55)');g.addColorStop(.65,'rgba(0,0,0,.32)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)}
function cityCar(color:number){const car=new THREE.Group();const paint=mat(color,.33),glass=mat(0x1e3b49,.26),tire=mat(0x161b20),rim=mat(0xa8acb0,.33),white=mat(0xffffdf,.3),red=mat(0xa52222,.45);let add=(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number)=>{let o=new THREE.Mesh(g,m);o.position.set(x,y,z);car.add(o);return o};
 add(new RoundedBoxGeometry(1.82,.65,3.65,1,.17),paint,0,.66,0);add(new RoundedBoxGeometry(1.59,.56,1.87,1,.18),glass,0,1.12,-.12);add(new RoundedBoxGeometry(1.47,.14,1.49,1,.065),paint,0,1.40,-.20);add(new RoundedBoxGeometry(1.7,.18,1.1,1,.065),paint,0,.94,1.12);add(new RoundedBoxGeometry(1.75,.18,.78,1,.06),paint,0,.87,-1.44); const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.8,5.5),new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.085;car.add(shadow);for(let x of [-.83,.83])for(let z of [-1.16,1.17]){let w=add(new THREE.CylinderGeometry(.35,.35,.25,12),tire,x,.35,z);w.rotation.z=Math.PI/2;let r=add(new THREE.CylinderGeometry(.20,.2,.265,10),rim,x,.35,z);r.rotation.z=Math.PI/2}
 for(let x of [-.61,.61]){add(box(.39,.18,.08),white,x,.73,1.83);add(box(.39,.17,.08),red,x,.73,-1.83)}add(box(.73,.17,.08),mat(0x161616),0,.59,-1.86);add(box(.48,.09,.09),mat(0xe5e5d8),0,.59,-1.91);return car}
// Batch the extra trim on the player's car so traffic keeps its low-cost model.
function playerCar(color:number){
 const car=cityCar(color);
 const trim:THREE.BufferGeometry[]=[];
 function panel(w:number,h:number,d:number,x:number,y:number,z:number){
   trim.push(new RoundedBoxGeometry(w,h,d,1,.025).translate(x,y,z));
 }
 for(const side of [-1,1]){
   panel(.25,.12,.17,side*.94,1.08,.50); // mirrors
   panel(.06,.43,.08,side*.79,1.16,-.13);
   panel(.06,.43,.11,side*.74,1.16,-.97);
   panel(.05,.16,2.75,side*.9,.44,0);
 }
 panel(1.56,.065,.23,0,1.44,-1.02);
 panel(1.69,.14,.15,0,.405,-1.77);
 panel(.72,.055,.07,0,.9,-1.83);
 const pieces=mergeGeometries(trim)!;
 car.add(new THREE.Mesh(pieces,mat(0x15202a,.38)));
 trim.forEach(g=>g.dispose());
 const rear=new THREE.Mesh(box(1.43,.055,.025),new THREE.MeshBasicMaterial({color:0xff4237}));
 rear.position.set(0,.79,-1.885);
 car.add(rear);
 return car;
}

// Reuse the same chevrons as the driver moves through the graph.
function directions(){
 const geo=new THREE.BufferGeometry();
 geo.setAttribute('position',new THREE.Float32BufferAttribute([
   -.88,0,-.55, 0,0,.35, 0,0,1, -.88,0,-.55, 0,0,1, -.88,0,.1,
    .88,0,-.55, 0,0,.35, 0,0,1, .88,0,-.55, 0,0,1, .88,0,.1
 ],3));
 const arrows=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({
   color:0x43ffc0,side:THREE.DoubleSide,transparent:true,opacity:.86,depthWrite:false
 }),18);
 arrows.frustumCulled=false;
 arrows.count=0;
 return arrows;
}

export class View{
 arrows=directions();
 updateDirections(sim:Simulation){
   let a=sim.p,remaining=6,count=0;
   for(const id of sim.route){
     const b=this.net.data.nodes[id],length=distance(a,b);
     while(remaining<length&&count<18){
       const t=remaining/length;
       dummy.position.set(a[0]+(b[0]-a[0])*t,.135,a[1]+(b[1]-a[1])*t);
       dummy.scale.setScalar(1);
       dummy.rotation.set(0,Math.atan2(b[0]-a[0],b[1]-a[1]),0);
       dummy.updateMatrix();
       this.arrows.setMatrixAt(count++,dummy.matrix);
       remaining+=9;
     }
     if(count===18)break;
     remaining-=length;
     a=b;
   }
   this.arrows.count=count;
   if(count)this.arrows.instanceMatrix.needsUpdate=true;
 }
 skyDome=new THREE.Mesh(new THREE.SphereGeometry(560,32,16),new THREE.ShaderMaterial({
   side:THREE.BackSide,depthWrite:false,
   uniforms:{horizon:{value:new THREE.Color()},zenith:{value:new THREE.Color()}},
   vertexShader:`varying float height;
    void main(){height=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`uniform vec3 horizon,zenith;
    varying float height;
    void main(){
      gl_FragColor=vec4(mix(horizon,zenith,smoothstep(-.05,.31,height)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
 }));
 updateSigns:(p:Point)=>void;
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(65,1,.2,650);renderer:THREE.WebGLRenderer; sun=new THREE.DirectionalLight(0xffdfaa,2.4);ambient=new THREE.HemisphereLight(0xbadfff,0x4c6342,2.0); car=playerCar(cars[0].color);roadMat=mat(0x424c50,.91);waterMat=new THREE.MeshStandardMaterial({color:0x47878d,roughness:.31,metalness:.18});lightMat=new THREE.MeshStandardMaterial({color:0xf8e5a1,emissive:0xffcd78,emissiveIntensity:0}); rain:THREE.Points;routeLine=new THREE.Line();marker=new THREE.Group();pedestrians:THREE.Group[]=[];traffic:{path:number[],p:Point,idx:number,t:number,m:THREE.Group,speed:number}[]=[];landmarks=new Map<string,THREE.Group>();mode=0;carIndex=0;time=0; lagoon:Reflector|null=null; scenic=true;cameraYaw=0;cameraReset=true; frame=0;drawCalls=0;triangles=0; chunks:{mesh:THREE.Object3D,x:number,z:number}[]=[];
 constructor(readonly net:Network,readonly canvas:HTMLCanvasElement){const data=net.data;this.renderer=new THREE.WebGLRenderer({canvas,antialias:!matchMedia("(pointer: coarse)").matches,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia("(pointer: coarse)").matches?1:1.25));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;this.scene.background=new THREE.Color(0xa6d8e5);this.scene.fog=new THREE.FogExp2(0xa6d8e5,.0018);this.scene.add(this.sun,this.ambient,this.skyDome);this.sun.position.set(-180,340,120);const g=new THREE.Mesh(new THREE.PlaneGeometry(1800,2200,90,110),new THREE.MeshStandardMaterial({color:0xabb495,map:noiseTexture('#829d68','ground'),roughness:1}));(g.material as THREE.MeshStandardMaterial).map!.repeat.set(125,150);g.rotation.x=-Math.PI/2;g.position.y=-.04;this.scene.add(g);
 const batch=(gs:THREE.BufferGeometry[],m:THREE.Material)=>{const tiles=new Map<string,THREE.BufferGeometry[]>();for(const g of gs){g.computeBoundingBox();const center=g.boundingBox!.getCenter(new THREE.Vector3()),cx=Math.floor(center.x/135),cz=Math.floor(center.z/135),k=cx+':'+cz;const q=tiles.get(k)??[];q.push(g);tiles.set(k,q)}for(const [k,list] of tiles){const geo=mergeGeometries(list);if(geo){let mesh=new THREE.Mesh(geo,m);this.scene.add(mesh);const [x,z]=k.split(':').map(Number);this.chunks.push({mesh,x:(x+.5)*135,z:(z+.5)*135})}list.forEach(g=>g.dispose())}};
 let streets:THREE.BufferGeometry[]=[],edges:THREE.BufferGeometry[]=[],stripes:THREE.BufferGeometry[]=[],curbWhite:THREE.BufferGeometry[]=[],curbBlack:THREE.BufferGeometry[]=[];
 data.roads.forEach(([a,b,w],i)=>{streets.push(segment(a,b,w,.034));edges.push(segment(a,b,w+1.1,.015));if(w>=8&&distance(a,b)>8&&i%2===0){const len=distance(a,b),yaw=Math.atan2(b[0]-a[0],b[1]-a[1]),nx=Math.cos(yaw),nz=-Math.sin(yaw);for(let side of [-1,1]){let count=Math.floor(len/2.3);for(let j=0;j<count;j++){let t=j/count,u=Math.min(1,(j+1)/count),off=side*(w/2+.40);let pa:Point=[a[0]+(b[0]-a[0])*t+nx*off,a[1]+(b[1]-a[1])*t+nz*off],pb:Point=[a[0]+(b[0]-a[0])*u+nx*off,a[1]+(b[1]-a[1])*u+nz*off];(j%2?curbBlack:curbWhite).push(segment(pa,pb,.40,.067))}}}if(w>=7&&distance(a,b)>5){const n=Math.floor(distance(a,b)/8);for(let j=0;j<n;j++){const t=(j+.3)/n,u=Math.min(1,t+2.5/distance(a,b));stripes.push(segment([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],.16,.062))}}});
 this.roadMat.map=noiseTexture('#6b7174','asphalt');this.roadMat.color.set(0xbbc2c4);for(const g of streets){const p=g.getAttribute('position'),u=g.getAttribute('uv');for(let j=0;j<p.count;j++)u.setXY(j,p.getX(j)/6,p.getZ(j)/6)}batch(edges,mat(0xc0b5a3));batch(streets,this.roadMat);batch(stripes,mat(0xe6e3cd));batch(curbWhite,mat(0xe8e6dc));batch(curbBlack,mat(0x30383a));
 // River channels when polygon rings are incomplete are approximate widths, not exact shorelines.
 let rivers:THREE.BufferGeometry[]=[];for(const r of data.river){const w=riverWidth(r.n);if(w){for(let j=1;j<r.p.length;j++){if(distance(r.p[j],r.p[j-1])<180)rivers.push(segment(r.p[j],r.p[j-1],w,-.015))}}}
 const wt=noiseTexture('#9ec8c9','asphalt');
 wt.repeat.set(.48,3.6);
 this.waterMat.bumpMap=wt;
 this.waterMat.bumpScale=.16;
 this.waterMat.map=wt;const wgs=data.water.map(p=>flat(p,-.008));for(const geo of wgs){const p=geo.getAttribute('position'),uv=geo.getAttribute('uv');for(let j=0;j<p.count;j++)uv.setXY(j,p.getX(j)/9,p.getZ(j)/9)}batch(rivers,this.waterMat);batch(wgs,this.waterMat);
 // Static Copernicus terrain backdrop, flattened inside street/building and river corridors.
 const terrain=data.terrain;function terrainHeight(x:number,z:number){if(!terrain)return 0;const k=terrain.step*111000*.7,u=x/k+(terrain.n-1)/2,v=-z/k+(terrain.n-1)/2;if(u<0||v<0||u>=terrain.n-1||v>=terrain.n-1)return 0;const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;const h=terrain.elevation;return ((1-a)*(1-b)*h[j*terrain.n+i]+a*(1-b)*h[j*terrain.n+i+1]+(1-a)*b*h[(j+1)*terrain.n+i]+a*b*h[(j+1)*terrain.n+i+1])*.70}
 const groundH=(x:number,z:number)=>{const p:Point=[x,z],r=net.nearestRoad(p);if(r.d<40||data.water.some(w=>inPolygon(p,w))||net.blocked(p))return 0;return terrainHeight(x,z)*Math.min(1,Math.max(0,(r.d-40)/45))};
 if(terrain){const positions:number[]=[],colors:number[]=[],N=68,min=-680,max=680,step=(max-min)/N;const col=new THREE.Color();const cells:{x:number,z:number,h:number}[][]=[];for(let z=0;z<=N;z++){cells[z]=[];for(let x=0;x<=N;x++){const xx=min+x*step,zz=min+z*step;cells[z][x]={x:xx,z:zz,h:groundH(xx,zz)}}}
 const emit=(a:any,b:any,c:any)=>{if(Math.min(a.h,b.h,c.h)<.3)return;for(const v of[a,b,c]){positions.push(v.x,v.h-.03,v.z);col.set(0x779a58).lerp(new THREE.Color(0x426c42),Math.min(1,v.h/34));colors.push(col.r,col.g,col.b)}};
 for(let z=0;z<N;z++)for(let x=0;x<N;x++){let a=cells[z][x],b=cells[z+1][x],c=cells[z+1][x+1],d=cells[z][x+1];emit(a,b,c);emit(a,c,d)}
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();this.scene.add(new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})));
 }
 // Planar real-time reflection only for the mapped lagoon and only nearby.
 const landmark=data.landmarks.mosque;const lagoonPoly=landmark?data.water.find(poly=>Math.min(...poly.map(p=>p[0]))<landmark[0]&&Math.max(...poly.map(p=>p[0]))>landmark[0]&&Math.min(...poly.map(p=>p[1]))<landmark[1]&&Math.max(...poly.map(p=>p[1]))>landmark[1]):undefined;
 if(lagoonPoly){const shape=new THREE.Shape();lagoonPoly.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
 const mirror=new Reflector(new THREE.ShapeGeometry(shape),{clipBias:.003,textureWidth:320,textureHeight:320,color:0x7ea5ac,multisample:0});mirror.rotation.x=-Math.PI/2;mirror.position.y=.009;this.lagoon=mirror;this.scene.add(mirror);const renderReflection=mirror.onBeforeRender.bind(mirror);let last=-1;mirror.onBeforeRender=(...args)=>{if(this.frame-last>=4||last<0){last=this.frame;renderReflection(...args)}};
 }

 batch(data.green.map(p=>flat(p,.002)),mat(0x527953));
 // True OSM footprint meshes styled with original architecture, roof caps and facade details.
 const colors=[0xe5d1ae,0xf5edda,0xa8c4cc,0xcba083,0xb7c3b0,0xd9b09b,0x92b1ae];const bgs=colors.map(()=>[] as THREE.BufferGeometry[]),roofs:THREE.BufferGeometry[]=[],houseRoofs:THREE.BufferGeometry[]=[],stiltPiles:THREE.BufferGeometry[]=[];const windowTransforms:THREE.Matrix4[]=[];const awnings:THREE.Matrix4[]=[];const bands:THREE.Matrix4[]=[];const doors:THREE.Matrix4[]=[];
 const addInstance=(arr:THREE.Matrix4[],x:number,y:number,z:number,sx:number,sy:number,sz:number,rot:number)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,rot,0);dummy.updateMatrix();arr.push(dummy.matrix.clone())}
 data.buildings.forEach((b,i)=>{if(b.p.length<3)return;let h=b.h;if(b.landmark==='mosque')h=11.9;let idx=b.landmark?1:Math.floor(rand(i+21)*colors.length);const cen:Point=[b.p.reduce((n,p)=>n+p[0],0)/b.p.length,b.p.reduce((n,p)=>n+p[1],0)/b.p.length],waterHouse=b.kind==='house'&&data.water.some(poly=>inPolygon(cen,poly));const base=waterHouse?1.3:0;const wall=extrusion(b.p,h);wall.translate(0,base,0);bgs[idx].push(wall);
 if(b.kind==='house'){let verts:number[]=[];for(let k=0;k<b.p.length;k++){const a=b.p[k],c=b.p[(k+1)%b.p.length];verts.push(a[0],h+base,a[1],c[0],h+base,c[1],cen[0],h+base+1.8,cen[1])}let geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.computeVertexNormals();houseRoofs.push(geo);if(waterHouse)for(const p of b.p){let pole=new THREE.CylinderGeometry(.12,.15,1.5,6);pole.translate(p[0],.70,p[1]);stiltPiles.push(pole)}}
 else roofs.push(flat(b.p,h+.04));if(b.kind==='commercial'&&!b.landmark){for(let j=0;j<b.p.length;j++){let a=b.p[j],c=b.p[(j+1)%b.p.length],l=distance(a,c),n=Math.min(16,Math.floor(l/3));if(n<1)continue;let yaw=Math.atan2(c[0]-a[0],c[1]-a[1]),nx=Math.cos(yaw),nz=-Math.sin(yaw);for(let k=0;k<n;k++){const t=(k+.5)/n,x=a[0]+(c[0]-a[0])*t,z=a[1]+(c[1]-a[1])*t;for(let level=1;level<h/2.5;level++)addInstance(windowTransforms,x,level*2.2,z,.12,.95,1.2,yaw);if(j===0||l>12&&this.net.nearestRoad([(a[0]+c[0])/2,(a[1]+c[1])/2]).d<14){addInstance(awnings,x,2.05,z,1.8,.17,Math.min(3,l/n),yaw);addInstance(doors,x,.9,z,.16,1.75,Math.min(2,l/n*.8),yaw)};if(k===0)for(let f=2.5;f<h;f+=2.5)addInstance(bands,(a[0]+c[0])/2,f,(a[1]+c[1])/2,.20,.10,l,yaw)}}}
 else if(!b.landmark){const a=b.p[0],c=b.p[1],p:[number,number]=[(a[0]+c[0])/2,(a[1]+c[1])/2];addInstance(windowTransforms,p[0],1.7,p[1],.1,.9,1.2,Math.atan2(c[0]-a[0],c[1]-a[1]))}});
 const wallTex=noiseTexture('#e6ded0','stucco');wallTex.repeat.set(.25,.25);bgs.forEach((gs,i)=>batch(gs,new THREE.MeshStandardMaterial({color:colors[i],map:wallTex,roughness:.94})));batch(roofs,mat(0x777b74));batch(houseRoofs,new THREE.MeshStandardMaterial({color:0x8c5340,side:THREE.DoubleSide,roughness:.94}));batch(stiltPiles,mat(0x594d38));
 const inst=(geo:THREE.BufferGeometry,m:THREE.Material,mats:THREE.Matrix4[])=>{const tiles=new Map<string,THREE.Matrix4[]>();for(const x of mats){const [a,b]=[Math.floor(x.elements[12]/135),Math.floor(x.elements[14]/135)],k=a+':'+b;const v=tiles.get(k)??[];v.push(x);tiles.set(k,v)}for(const [k,list] of tiles){const o=new THREE.InstancedMesh(geo,m,list.length);list.forEach((x,i)=>o.setMatrixAt(i,x));o.computeBoundingSphere();this.scene.add(o);const [x,z]=k.split(':').map(Number);this.chunks.push({mesh:o,x:(x+.5)*135,z:(z+.5)*135})}};inst(box(1,1,1),mat(0x334e54,.35),windowTransforms);inst(box(1,1,1),mat(0xa96543),awnings);inst(box(1,1,1),mat(0xd7d6cb),bands);inst(box(1,1,1),mat(0x29434b,.45),doors);
 // Hand-authored landmark silhouettes from official and visual references.
 addBruneiLandmarks(this.scene,data);this.updateSigns=streetSigns(net,this.scene);
 const trunks:THREE.Matrix4[]=[],crowns:THREE.Matrix4[]=[],palms:THREE.Matrix4[]=[],poles:THREE.Matrix4[]=[],lamps:THREE.Matrix4[]=[];
 for(let i=0;i<650;i++){let x=(rand(i*13+100)-.5)*1130,z=(rand(i*17+10)-.5)*1400,p:Point=[x,z];const r=net.nearestRoad(p);if(r.d<r.w*.6+3||net.blocked(p)||data.water.some(w=>inPolygon(p,w)))continue;const h=3+rand(i+90)*5,base=groundH(x,z);addInstance(trunks,x,base+h*.5,z,.23,h,.23,0);if(i%4===0){for(let j=0;j<6;j++)addInstance(palms,x,base+h+.2,z,1.2,.35,3,j*Math.PI/3)}else addInstance(crowns,x,base+h,z,1.8+rand(i)*2.3,2,1.8+rand(i)*2,0)}
 for(let i=0;i<data.roads.length;i+=9){const [a,b,w]=data.roads[i];if(w<8||distance(a,b)<5)continue;const yaw=Math.atan2(b[0]-a[0],b[1]-a[1]),sign=i%3?1:-1,p:Point=[(a[0]+b[0])/2+Math.cos(yaw)*(w/2+3)*sign,(a[1]+b[1])/2-Math.sin(yaw)*(w/2+3)*sign];if(net.blocked(p)||net.nearestRoad(p).d<4||data.water.some(w=>inPolygon(p,w)))continue;let h=3+rand(i)*3;addInstance(trunks,p[0],h*.5,p[1],.24,h,.24,0);addInstance(crowns,p[0],h,p[1],2.2,1.8,2.2,0);addInstance(crowns,p[0]+.85,h-.65,p[1],1.8,1.2,1.6,yaw)}
 for(let i=0;i<650;i++){const x=(rand(i*5+360)-.5)*1320,z=(rand(i*7+960)-.5)*1320,p:Point=[x,z],base=groundH(x,z);if(base<2)continue;const h=4+rand(i+6)*4;addInstance(trunks,x,base+h*.5,z,.27,h,.27,0);addInstance(crowns,x,base+h,z,3+rand(i)*2,2.5,3+rand(i)*2,rand(i)*6.28)}
 const shade=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),
   new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,depthWrite:false,opacity:.8}),trunks.length);
 trunks.forEach((m,i)=>{
   const [x,y,z]=m.elements.slice(12,15),h=m.elements[5];
   dummy.position.set(x+h*.32,y-h/2+.065,z-h*.21);
   dummy.rotation.set(0,.6,0);dummy.scale.set(7,1,6);
   dummy.updateMatrix();shade.setMatrixAt(i,dummy.matrix);
 });
 this.scene.add(shade);
 inst(new THREE.CylinderGeometry(.55,1,1,6),mat(0x705942),trunks);inst(new THREE.IcosahedronGeometry(1,0),mat(0x3b7954),crowns);inst(new THREE.SphereGeometry(1,8,5),mat(0x477f42),palms);
 for(let i=0;i<data.roads.length;i+=18){const[a,b,w]=data.roads[i];if(w<7||distance(a,b)<7)continue;let yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);let x=(a[0]+b[0])/2+Math.cos(yaw)*(w/2+1),z=(a[1]+b[1])/2-Math.sin(yaw)*(w/2+1);addInstance(poles,x,3.4,z,.13,6.8,.13,0);addInstance(lamps,x,6.85,z,.66,.17,.34,yaw)}
 inst(box(1,1,1),mat(0x5c6265),poles);inst(box(1,1,1),this.lightMat,lamps);
 // Soft procedural cloud puffs, atmospheric scenic layer.
 const cloudCanvas=document.createElement('canvas');cloudCanvas.width=256;cloudCanvas.height=128;let cc=cloudCanvas.getContext('2d')!;for(let i=0;i<14;i++){let x=30+rand(i+400)*196,y=45+rand(i+550)*35,r=25+rand(i+800)*23;let gg=cc.createRadialGradient(x,y,r*.16,x,y,r);gg.addColorStop(0,'rgba(255,255,248,.60)');gg.addColorStop(1,'rgba(255,255,248,0)');cc.fillStyle=gg;cc.fillRect(x-r,y-r,r*2,r*2)}const cloudTex=new THREE.CanvasTexture(cloudCanvas);for(let i=0;i<13;i++){const c=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:.7,depthWrite:false,fog:true}));c.position.set((rand(i+200)-.5)*1300,80+rand(i+70)*45,(rand(i+50)-.5)*1350);c.scale.set(155+rand(i)*100,58+rand(i+45)*27,1);this.scene.add(c)}
 this.scene.add(this.car);
 const m=new THREE.Mesh(new THREE.TorusGeometry(4,.3,8,40),new THREE.MeshBasicMaterial({color:0x56ffc1}));m.rotation.x=Math.PI/2;m.position.y=.25;this.marker.add(m);const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.05,1.5,7,10,1,true),new THREE.MeshBasicMaterial({color:0x6effbf,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide}));pillar.position.y=3.6;this.marker.add(pillar);this.marker.visible=false;this.scene.add(this.marker);
 this.routeLine.material=new THREE.LineBasicMaterial({color:0x54f6bb,depthTest:true,transparent:true,opacity:.8});this.routeLine.renderOrder=9;this.scene.add(this.routeLine,this.arrows);
 const pts=new Float32Array(750*3);for(let i=0;i<pts.length;i+=3){pts[i]=(rand(i)-.5)*90;pts[i+1]=rand(i+1)*35;pts[i+2]=(rand(i+2)-.5)*90}const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(pts,3));this.rain=new THREE.Points(rg,new THREE.PointsMaterial({color:0xbedde9,size:.12,transparent:true,opacity:.68}));this.rain.visible=false;this.scene.add(this.rain);
 // Small original pedestrian silhouettes, driven by fictional resident locations.
 for(let i=0;i<12;i++){const human=new THREE.Group(),shirt=mat([0x2c627b,0x997c4a,0x78ada0,0xc28c80][i%4]),skin=mat([0xc68d62,0x9a6444,0xd2a078][i%3]),pants=mat(0x343d43);const body=new THREE.Mesh(new THREE.CapsuleGeometry(.19,.45,3,6),shirt);body.position.y=.99;human.add(body);const head=new THREE.Mesh(new THREE.SphereGeometry(.135,8,6),skin);head.position.y=1.48;human.add(head);for(const x of [-.11,.11]){const leg=new THREE.Mesh(box(.14,.6,.15),pants);leg.position.set(x,.35,0);human.add(leg)}this.scene.add(human);this.pedestrians.push(human)}
 let stops=data.stops;for(let i=0;i<11;i++){let a=stops[i%stops.length].node,b=stops[(i+2)%stops.length].node,path=net.route(a,b);if(path.length<2)continue;const car=cityCar([0xe1e1e1,0x94bac2,0xc3443d,0x33424b][i%4]);this.scene.add(car);let idx=Math.floor(rand(i+20)*(path.length-1));this.traffic.push({path,p:[...data.nodes[path[idx]]],idx,t:rand(i+15),m:car,speed:5+rand(i)*6})}
 this.resize();window.addEventListener('resize',()=>this.resize());this.camera.position.set(0,15,-25);
 }
 beginDrive(){this.scenic=false;this.cameraReset=true;}
 toggleCamera(){this.mode=1-this.mode;this.scenic=false;this.cameraReset=true;}
 resize(){let w=innerWidth,h=innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()}
 draw(sim:Simulation,dt:number){this.time+=dt;this.waterMat.map!.offset.set(this.time*.012,this.time*.039);const p=sim.p;this.car.position.set(p[0],0,p[1]);this.car.rotation.y=sim.heading;if(sim.stats.car!==this.carIndex){this.scene.remove(this.car);this.car=playerCar(cars[sim.stats.car]?.color??cars[0].color);this.scene.add(this.car);this.carIndex=sim.stats.car;this.car.position.set(p[0],0,p[1])}
 const fx=Math.sin(sim.heading),fz=Math.cos(sim.heading),mp=this.net.data.landmarks.mosque;
 let sx=fx,sz=fz;
 if(this.scenic&&mp){const d=distance(p,mp);sx=(mp[0]-p[0])/Math.max(.01,d);sz=(mp[1]-p[1])/Math.max(.01,d);this.cameraYaw=Math.atan2(sx,sz)}
 else {if(this.cameraReset||this.mode===1)this.cameraYaw=sim.heading;
  else {const delta=Math.atan2(Math.sin(sim.heading-this.cameraYaw),Math.cos(sim.heading-this.cameraYaw));this.cameraYaw+=delta*(1-Math.exp(-dt*13));}
  sx=Math.sin(this.cameraYaw);sz=Math.cos(this.cameraYaw)}
 const distanceBack=this.scenic?13:8.25+Math.min(2,Math.abs(sim.speed)*.12),elevation=this.scenic?6.8:4.9+Math.min(.75,Math.abs(sim.speed)*.045);
 const cp=this.mode===1?new THREE.Vector3(p[0]+fx*.73,1.43,p[1]+fz*.73):new THREE.Vector3(p[0]-sx*distanceBack,elevation,p[1]-sz*distanceBack);
 // Position and look direction are derived from the same filtered heading, so right stays screen-right during curves.
 if(this.frame===0||this.mode===1||this.cameraReset)this.camera.position.copy(cp);else this.camera.position.lerp(cp,1-Math.exp(-dt*11));
 if(!this.scenic&&this.mode===0&&this.net.blocked([cp.x,cp.z]))this.camera.position.lerp(new THREE.Vector3(p[0],6,p[1]),.55);this.camera.lookAt(p[0]+sx*(this.scenic?35:this.mode===1?18:5.8),this.mode===1?1.52:this.scenic?7.2:1.35,p[1]+sz*(this.scenic?35:this.mode===1?18:5.8));this.cameraReset=false;this.car.visible=this.mode!==1;
 for(const t of this.traffic){let a=this.net.data.nodes[t.path[t.idx]],b=this.net.data.nodes[t.path[t.idx+1]];if(!b){const next=this.net.route(t.path[t.path.length-1],t.path[0]);if(next.length>1)t.path=next;else t.path.reverse();t.idx=0;t.t=0;a=this.net.data.nodes[t.path[0]];b=this.net.data.nodes[t.path[1]]}let len=distance(a,b);t.t+=t.speed*dt/Math.max(.2,len);while(t.t>=1&&t.idx<t.path.length-2){t.t-=1;t.idx++;a=this.net.data.nodes[t.path[t.idx]];b=this.net.data.nodes[t.path[t.idx+1]];len=distance(a,b)}if(t.t>1)t.t=1; if(t.t===1&&t.idx===t.path.length-2){const next=this.net.route(t.path[t.path.length-1],t.path[0]);if(next.length>1)t.path=next;else t.path.reverse();t.idx=0;t.t=0;a=this.net.data.nodes[t.path[0]];b=this.net.data.nodes[t.path[1]];}
 let yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);const side=1.45;t.m.position.set(a[0]+(b[0]-a[0])*t.t+Math.cos(yaw)*side,0,a[1]+(b[1]-a[1])*t.t-Math.sin(yaw)*side);t.m.rotation.y+=Math.atan2(Math.sin(yaw-t.m.rotation.y),Math.cos(yaw-t.m.rotation.y))*(1-Math.exp(-dt*10));t.m.visible=distance([t.m.position.x,t.m.position.z],p)<180;}
 for(let i=0;i<this.pedestrians.length;i++){const o=this.pedestrians[i],n=sim.npcs[i],loc=this.net.data.nodes[this.net.data.stops[n.location].node];let a=(i*2.4),x=loc[0],z=loc[1],found=false;for(let j=0;j<12;j++){const angle=a+j*.52,r=6.5+(i%3)*1.2;x=loc[0]+Math.cos(angle)*r;z=loc[1]+Math.sin(angle)*r;const road=this.net.nearestRoad([x,z]);if(road.d>road.w*.5+.8&&!this.net.blocked([x,z])&&!this.net.data.water.some(poly=>inPolygon([x,z],poly))){found=true;break}}o.position.set(x,0,z);o.rotation.y=a+Math.sin(sim.now*.65+i)*.2;o.visible=found&&distance([x,z],p)<100;}
 let hour=sim.stats.time/60;let sunlight=Math.max(.04,Math.sin((hour-6)/12*Math.PI));let rain=sim.weather==='rain';this.ambient.intensity=(.32+1.9*sunlight)*(rain?.67:1);this.sun.intensity=2.6*sunlight*(rain?.42:1);this.lightMat.emissiveIntensity=(1-sunlight)*1.6;let sky=new THREE.Color(0x102b42).lerp(new THREE.Color(rain?0x899ba1:0x57b7ed),sunlight);this.skyDome.position.copy(this.camera.position);
 const tones=this.skyDome.material.uniforms;
 tones.horizon.value.copy(sky).lerp(new THREE.Color(0xffefcc),sunlight*(rain?.12:.45));
 tones.zenith.value.copy(sky).multiplyScalar(.48);
 this.scene.background=sky;(this.scene.fog as THREE.FogExp2).color.copy(tones.horizon.value);(this.scene.fog as THREE.FogExp2).density=rain?.006:.0032;this.roadMat.roughness=rain?.25:.85;this.rain.visible=rain;if(rain){this.rain.position.set(p[0],0,p[1]);const a=this.rain.geometry.attributes.position.array as Float32Array;for(let i=1;i<a.length;i+=3){a[i]-=dt*20;if(a[i]<0)a[i]+=35}this.rain.geometry.attributes.position.needsUpdate=true}
 if(this.lagoon)this.lagoon.visible=!!mp&&distance(p,mp)<190&&(this.scenic||this.renderer.getPixelRatio()>=.8);this.marker.visible=sim.target!==null;if(sim.target!==null){let v=this.net.data.nodes[sim.target];this.marker.position.set(v[0],.1,v[1])}
 this.updateDirections(sim);
 if(this.frame%15===0){this.routeLine.geometry.dispose();this.routeLine.geometry=new THREE.BufferGeometry().setFromPoints(sim.route.map(i=>new THREE.Vector3(this.net.data.nodes[i][0],.16,this.net.data.nodes[i][1])))}
 if(this.frame%10===0)this.updateSigns(p);if(this.frame%10===0)for(const c of this.chunks)c.mesh.visible=Math.hypot(c.x-p[0],c.z-p[1])<(this.renderer.getPixelRatio()<.8?235:345);
 this.renderer.render(this.scene,this.camera);this.drawCalls=this.renderer.info.render.calls;this.triangles=this.renderer.info.render.triangles;this.frame++;
 }
}

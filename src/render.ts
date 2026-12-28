import {pickupSites} from './pickupSites.ts';
import {NightLighting,nightLevel} from './lighting.ts';
import {Architecture} from './architecture.ts';
import {hip} from './frontage.ts';
import {buildingShade,frond} from './streetscape.ts';
import {DriverCar} from './vehicle.ts';
import {resident} from './residents.ts';
import {riverWidth} from './world.ts';
import {streetSigns} from "./signs.ts";
import * as THREE from 'three';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {type WorldData,type Point,Network,distance,inPolygon} from './world.ts';
import {type Simulation,cars} from './simulation.ts';
import {addBruneiLandmarks,lightLandmarks} from './landmarks.ts';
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
function cityCar(color:number,lighting:NightLighting){const car=new THREE.Group();const paint=mat(color,.33),glass=mat(0x1e3b49,.26),tire=mat(0x161b20),rim=mat(0xa8acb0,.33),white=lighting.trafficFront,red=lighting.trafficRear;let add=(g:THREE.BufferGeometry,m:THREE.Material,x:number,y:number,z:number)=>{let o=new THREE.Mesh(g,m);o.position.set(x,y,z);car.add(o);return o};
 add(new RoundedBoxGeometry(1.82,.65,3.65,1,.17),paint,0,.66,0);add(new RoundedBoxGeometry(1.59,.56,1.87,1,.18),glass,0,1.12,-.12);add(new RoundedBoxGeometry(1.47,.14,1.49,1,.065),paint,0,1.40,-.20);add(new RoundedBoxGeometry(1.7,.18,1.1,1,.065),paint,0,.94,1.12);add(new RoundedBoxGeometry(1.75,.18,.78,1,.06),paint,0,.87,-1.44); const shadow=new THREE.Mesh(new THREE.PlaneGeometry(3.8,5.5),new THREE.MeshBasicMaterial({map:shadowTexture(),transparent:true,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.085;car.add(shadow);for(let x of [-.83,.83])for(let z of [-1.16,1.17]){let w=add(new THREE.CylinderGeometry(.35,.35,.25,12),tire,x,.35,z);w.rotation.z=Math.PI/2;let r=add(new THREE.CylinderGeometry(.20,.2,.265,10),rim,x,.35,z);r.rotation.z=Math.PI/2}
 for(let x of [-.61,.61]){add(box(.39,.18,.08),white,x,.73,1.83);add(box(.39,.17,.08),red,x,.73,-1.83)}add(box(.73,.17,.08),mat(0x161616),0,.59,-1.86);add(box(.48,.09,.09),mat(0xe5e5d8),0,.59,-1.91);return car}
export class View{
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
 waiting:Map<number,Point>;
 updateSigns:(p:Point)=>void;
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(65,1,.2,650);renderer:THREE.WebGLRenderer; sun=new THREE.DirectionalLight(0xffdfaa,2.4);ambient=new THREE.HemisphereLight(0xbadfff,0x4c6342,2.0); contact=shadowTexture();
 clouds:THREE.Sprite[]=[];
 // x/z of impact and time since submersion. Render on water faces only.
 splash={value:new THREE.Vector3(0,0,-1)};
 fleet=new Map<number,DriverCar>();
 car=new DriverCar(0,this.contact);
 showroom=false;
 shade:ReturnType<typeof buildingShade>;
 roadMat=mat(0x424c50,.91);waterMat=new THREE.MeshStandardMaterial({color:0x47878d,roughness:.31,metalness:.18});lighting:NightLighting;windows:THREE.MeshStandardMaterial; rain:THREE.Points;marker=new THREE.Group();pedestrians:ReturnType<typeof resident>[]=[];traffic:THREE.Group[]=[];landmarks=new Map<string,THREE.Group>();mode=0;carIndex=0;time=0; lagoon:Reflector|null=null; scenic=true;cameraYaw=0;cameraReset=true; frame=0;drawCalls=0;triangles=0; chunks:{mesh:THREE.Object3D,x:number,z:number}[]=[];
 constructor(readonly net:Network,readonly canvas:HTMLCanvasElement){const data=net.data;this.renderer=new THREE.WebGLRenderer({canvas,antialias:!matchMedia("(pointer: coarse)").matches,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia("(pointer: coarse)").matches?1:1.25));this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.05;this.scene.background=new THREE.Color(0xa6d8e5);this.scene.fog=new THREE.FogExp2(0xa6d8e5,.0018);this.shade=buildingShade(data);
 this.lighting=new NightLighting(this.scene,net);
 this.scene.add(this.sun,this.ambient,this.skyDome,this.shade);this.sun.position.set(-180,340,120);const g=new THREE.Mesh(new THREE.PlaneGeometry(5400,10100,90,110),new THREE.MeshStandardMaterial({color:0xabb495,map:noiseTexture('#829d68','ground'),roughness:1}));(g.material as THREE.MeshStandardMaterial).map!.repeat.set(375,690);g.rotation.x=-Math.PI/2;g.position.y=-.04;this.lighting.pave([g.geometry],g.material,true);this.scene.add(g);
 const batch=(gs:THREE.BufferGeometry[],m:THREE.Material)=>{const tiles=new Map<string,THREE.BufferGeometry[]>();for(const g of gs){g.computeBoundingBox();const center=g.boundingBox!.getCenter(new THREE.Vector3()),cx=Math.floor(center.x/135),cz=Math.floor(center.z/135),k=cx+':'+cz;const q=tiles.get(k)??[];q.push(g);tiles.set(k,q)}for(const [k,list] of tiles){const geo=mergeGeometries(list);if(geo){let mesh=new THREE.Mesh(geo,m);this.scene.add(mesh);const [x,z]=k.split(':').map(Number);this.chunks.push({mesh,x:(x+.5)*135,z:(z+.5)*135})}list.forEach(g=>g.dispose())}};
 let streets:THREE.BufferGeometry[]=[],edges:THREE.BufferGeometry[]=[],stripes:THREE.BufferGeometry[]=[],curbWhite:THREE.BufferGeometry[]=[],curbBlack:THREE.BufferGeometry[]=[];
 data.roads.forEach(([a,b,w],i)=>{streets.push(segment(a,b,w,.034));edges.push(segment(a,b,w+1.1,.015));if(w>=8&&distance(a,b)>8&&i%2===0){const len=distance(a,b),yaw=Math.atan2(b[0]-a[0],b[1]-a[1]),nx=Math.cos(yaw),nz=-Math.sin(yaw);for(let side of [-1,1]){let count=Math.floor(len/2.3);for(let j=0;j<count;j++){let t=j/count,u=Math.min(1,(j+1)/count),off=side*(w/2+.40);let pa:Point=[a[0]+(b[0]-a[0])*t+nx*off,a[1]+(b[1]-a[1])*t+nz*off],pb:Point=[a[0]+(b[0]-a[0])*u+nx*off,a[1]+(b[1]-a[1])*u+nz*off];(j%2?curbBlack:curbWhite).push(segment(pa,pb,.40,.067))}}}if(w>=7&&distance(a,b)>5){const n=Math.floor(distance(a,b)/8);for(let j=0;j<n;j++){const t=(j+.3)/n,u=Math.min(1,t+2.5/distance(a,b));stripes.push(segment([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],.16,.062))}}});
 this.roadMat.map=noiseTexture('#6b7174','asphalt');this.roadMat.color.set(0xbbc2c4);for(const g of streets){const p=g.getAttribute('position'),u=g.getAttribute('uv');for(let j=0;j<p.count;j++)u.setXY(j,p.getX(j)/6,p.getZ(j)/6)}
 const pave=(gs:THREE.BufferGeometry[],m:THREE.MeshStandardMaterial)=>batch(gs,this.lighting.pave(gs,m));
 pave(edges,mat(0xc0b5a3));pave(streets,this.roadMat);pave(stripes,mat(0xe6e3cd));pave(curbWhite,mat(0xe8e6dc));pave(curbBlack,mat(0x30383a));
 // River channels when polygon rings are incomplete are approximate widths, not exact shorelines.
 let rivers:THREE.BufferGeometry[]=[];for(const r of data.river){const w=riverWidth(r.n);if(w){for(let j=1;j<r.p.length;j++){if(distance(r.p[j],r.p[j-1])<180)rivers.push(segment(r.p[j],r.p[j-1],w,-.015))}}}
 const wt=noiseTexture('#9ec8c9','asphalt');
 wt.repeat.set(.48,3.6);
 this.waterMat.onBeforeCompile=shader=>{
   shader.uniforms.uSplash=this.splash;
   shader.vertexShader='varying vec2 riverPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
     '#include <begin_vertex>\n riverPoint=(modelMatrix*vec4(position,1.)).xz;');
   shader.fragmentShader='varying vec2 riverPoint; uniform vec3 uSplash;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     if(uSplash.z>=0.){
       float radius=distance(riverPoint,uSplash.xy);
       float wave=abs(fract(radius/1.4-uSplash.z*1.68)-.5);
       float crest=(1.-smoothstep(.015,.065,wave))*(1.-smoothstep(.2,4.6,radius));
       outgoingLight+=vec3(.26,.55,.62)*crest;
     }
     #include <opaque_fragment>
   `);
 };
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

 pave(data.green.map(p=>flat(p,.002)),mat(0x527953));
 // True OSM footprint meshes styled with original architecture, roof caps and facade details.
 const colors=[0xf5e4ca,0xf8efda,0xbccecf,0xe9c7ac,0xc6d6bf,0xeec5b1,0xb8c1bd];const bgs=colors.map(()=>[] as THREE.BufferGeometry[]),roofs:THREE.BufferGeometry[]=[],houseRoofs:THREE.BufferGeometry[]=[],stiltPiles:THREE.BufferGeometry[]=[];const architecture=new Architecture(net);
 const addInstance=(arr:THREE.Matrix4[],x:number,y:number,z:number,sx:number,sy:number,sz:number,rot:number)=>{dummy.position.set(x,y,z);dummy.scale.set(sx,sy,sz);dummy.rotation.set(0,rot,0);dummy.updateMatrix();arr.push(dummy.matrix.clone())}
 data.buildings.forEach((b,i)=>{if(b.p.length<3)return;let h=b.h;if(b.landmark==='mosque')h=11.9;let idx=b.landmark?1:Math.floor(rand(i+21)*colors.length);const cen:Point=[b.p.reduce((n,p)=>n+p[0],0)/b.p.length,b.p.reduce((n,p)=>n+p[1],0)/b.p.length],waterHouse=!b.landmark&&net.onWater(cen);const base=waterHouse?1.3:0;const wall=extrusion(b.p,h);wall.translate(0,base,0);
 const heights=wall.getAttribute('position'),shading=[];
 for(let v=0;v<heights.count;v++){
   const f=.61+.39*Math.min(1,heights.getY(v)/4);
   shading.push(f,f,f);
 }
 wall.setAttribute('color',new THREE.Float32BufferAttribute(shading,3));
 bgs[idx].push(wall);
 architecture.add(b,i,base);
 if(waterHouse||b.kind==='house'){
   const verts:number[]=[],ridge=hip(b.p);
   const eave=h+base;
   if(ridge){
     const rise=Math.max(.8,Math.min(2.4,distance(ridge[0],ridge[1])*.27));
     for(const pt of ridge)verts.push(pt[0],eave+(b.p.includes(pt)?0:rise),pt[1]);
   }else{
     for(let k=0;k<b.p.length;k++){
       const a=b.p[k],c=b.p[(k+1)%b.p.length];
       verts.push(a[0],eave,a[1],c[0],eave,c[1],cen[0],eave+1.8,cen[1]);
     }
   }
   const geo=new THREE.BufferGeometry();
   geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
   geo.computeVertexNormals();
   const tint=new THREE.Color([0xa3503e,0x537d80,0x9b6149,0x516c76,0xb74936,0x8f896b][i%6]);
   const shades:number[]=[];
   for(let j=0;j<verts.length;j+=3)shades.push(tint.r,tint.g,tint.b);
   geo.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
   houseRoofs.push(geo);
   if(waterHouse)for(const p of b.p){
     const pole=new THREE.CylinderGeometry(.12,.15,1.5,6);
     pole.translate(p[0],.70,p[1]);stiltPiles.push(pole);
   }
 }else roofs.push(flat(b.p,h+.04));
 });
 this.windows=architecture.finish(this.scene,this.chunks);
 const wallTex=noiseTexture('#e6ded0','stucco');wallTex.repeat.set(.25,.25);bgs.forEach((gs,i)=>batch(gs,new THREE.MeshStandardMaterial({color:colors[i],vertexColors:true,map:wallTex,roughness:.94})));batch(roofs,mat(0x777b74));batch(houseRoofs,new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.94}));batch(stiltPiles,mat(0x594d38));
 const inst=(geo:THREE.BufferGeometry,m:THREE.Material,mats:THREE.Matrix4[])=>{const tiles=new Map<string,THREE.Matrix4[]>();for(const x of mats){const [a,b]=[Math.floor(x.elements[12]/135),Math.floor(x.elements[14]/135)],k=a+':'+b;const v=tiles.get(k)??[];v.push(x);tiles.set(k,v)}for(const [k,list] of tiles){const o=new THREE.InstancedMesh(geo,m,list.length);list.forEach((x,i)=>o.setMatrixAt(i,x));o.computeBoundingSphere();this.scene.add(o);const [x,z]=k.split(':').map(Number);this.chunks.push({mesh:o,x:(x+.5)*135,z:(z+.5)*135})}};
 // Hand-authored landmark silhouettes from official and visual references.
 addBruneiLandmarks(this.scene,data);this.waiting=pickupSites(this.scene,net);this.updateSigns=streetSigns(net,this.scene);
 const trunks:THREE.Matrix4[]=[],crowns:THREE.Matrix4[]=[],palms:THREE.Matrix4[]=[],poles:THREE.Matrix4[]=[],lamps:THREE.Matrix4[]=[];
 for(let i=0;i<650;i++){let x=(rand(i*13+100)-.5)*1130,z=(rand(i*17+10)-.5)*1400,p:Point=[x,z];const r=net.nearestRoad(p);if(r.d<r.w*.6+3||net.blocked(p)||data.water.some(w=>inPolygon(p,w)))continue;const h=3+rand(i+90)*5,base=groundH(x,z);addInstance(trunks,x,base+h*.5,z,.23,h,.23,0);if(i%4===0){for(let j=0;j<9;j++)addInstance(palms,x,base+h,z,2,.42+rand(i+j)*.35,2.6+rand(i*j),j*Math.PI*2/9+i)}else addInstance(crowns,x,base+h,z,1.8+rand(i)*2.3,2,1.8+rand(i)*2,0)}
 // Scatter distant tree cover along the two mapped road corridors.
 for(const [i,[a,b]] of data.roads.entries()){
   if(a[0]>-590&&a[1]>-740)continue;
   const yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
   for(const side of [-1,1]){
     const lateral=side*(12+rand(i+51*side)*56);
     const x=a[0]+Math.cos(yaw)*lateral,z=a[1]-Math.sin(yaw)*lateral;
     const p:Point=[x,z],r=net.nearestRoad(p);
     if(r.d<r.w/2+6||net.blocked(p)||net.onWater(p))continue;
     const h=4+rand(i)*5;
     addInstance(trunks,x,h*.5,z,.38,h,.38,0);
     addInstance(crowns,x,h,z,3.7,3,3.5,yaw);
   }
 }
 for(let i=0;i<data.roads.length;i+=9){const [a,b,w]=data.roads[i];if(w<8||distance(a,b)<5)continue;const yaw=Math.atan2(b[0]-a[0],b[1]-a[1]),sign=i%2?1:-1,p:Point=[(a[0]+b[0])/2+Math.cos(yaw)*(w/2+3)*sign,(a[1]+b[1])/2-Math.sin(yaw)*(w/2+3)*sign];if(net.blocked(p)||net.nearestRoad(p).d<4||data.water.some(w=>inPolygon(p,w)))continue;let h=4+rand(i)*3;addInstance(trunks,p[0],h*.5,p[1],.24,h,.24,0);if(i%2===0){
   for(let j=0;j<10;j++)addInstance(palms,p[0],h,p[1],2.1,.5+rand(i+j)*.45,2.4+rand(i*j),j*Math.PI/5+i);
   continue;
 }
 addInstance(crowns,p[0],h,p[1],2.2,1.8,2.2,0);addInstance(crowns,p[0]+.85,h-.65,p[1],1.8,1.2,1.6,yaw)}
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
 inst(new THREE.CylinderGeometry(.55,1,1,6),mat(0x705942),trunks);inst(new THREE.IcosahedronGeometry(1,0),mat(0x3b7954),crowns);const leaf=mat(0x418045);
 leaf.side=THREE.DoubleSide;
 inst(frond(),leaf,palms);
 for(const {base:[x,z],head:[hx,hz],yaw} of this.lighting.lamps){
   addInstance(poles,x,3.45,z,.13,6.9,.13,0);
   addInstance(poles,(x+hx)/2,6.87,(z+hz)/2,2.5,.11,.12,yaw);
   addInstance(poles,hx,6.85,hz,.95,.16,.44,yaw);
   addInstance(lamps,hx,6.74,hz,.87,.11,.36,yaw);
 }
 inst(box(1,1,1),mat(0x5c6265),poles);inst(box(1,1,1),this.lighting.bulbs,lamps);
 // Soft procedural cloud puffs, atmospheric scenic layer.
 const cloudCanvas=document.createElement('canvas');cloudCanvas.width=256;cloudCanvas.height=128;let cc=cloudCanvas.getContext('2d')!;for(let i=0;i<14;i++){let x=30+rand(i+400)*196,y=45+rand(i+550)*35,r=25+rand(i+800)*23;let gg=cc.createRadialGradient(x,y,r*.16,x,y,r);gg.addColorStop(0,'rgba(255,255,248,.60)');gg.addColorStop(1,'rgba(255,255,248,0)');cc.fillStyle=gg;cc.fillRect(x-r,y-r,r*2,r*2)}const cloudTex=new THREE.CanvasTexture(cloudCanvas);for(let i=0;i<13;i++){const c=new THREE.Sprite(new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:.7,depthWrite:false,fog:true}));c.position.set((rand(i+200)-.5)*1300,80+rand(i+70)*45,(rand(i+50)-.5)*1350);c.scale.set(155+rand(i)*100,58+rand(i+45)*27,1);this.clouds.push(c);this.scene.add(c)}
 this.scene.add(this.car);
 const m=new THREE.Mesh(new THREE.TorusGeometry(4,.3,8,40),new THREE.MeshBasicMaterial({color:0x56ffc1}));m.rotation.x=Math.PI/2;m.position.y=.25;this.marker.add(m);const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.05,1.5,7,10,1,true),new THREE.MeshBasicMaterial({color:0x6effbf,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide}));pillar.position.y=3.6;this.marker.add(pillar);this.marker.visible=false;this.scene.add(this.marker);
 const pts=new Float32Array(750*3);for(let i=0;i<pts.length;i+=3){pts[i]=(rand(i)-.5)*90;pts[i+1]=rand(i+1)*35;pts[i+2]=(rand(i+2)-.5)*90}const rg=new THREE.BufferGeometry();rg.setAttribute('position',new THREE.BufferAttribute(pts,3));this.rain=new THREE.Points(rg,new THREE.PointsMaterial({color:0xbedde9,size:.12,transparent:true,opacity:.68}));this.rain.visible=false;this.scene.add(this.rain);
 this.fleet.set(0,this.car);
 for(let i=0;i<12;i++){
   const character=resident(i);
   this.scene.add(character.root);
   this.pedestrians.push(character);
 }
 for(let i=0;i<13;i++){
   const car=cityCar([0xe1e1e1,0x94bac2,0xc3443d,0x33424b][i%4],this.lighting);
   this.scene.add(car);this.traffic.push(car);
 }
 this.resize();window.addEventListener('resize',()=>this.resize());this.camera.position.set(0,15,-25);
 }
 beginDrive(){this.scenic=false;this.cameraReset=true;}
 toggleCamera(){this.mode=1-this.mode;this.scenic=false;this.cameraReset=true;}
 resize(){let w=innerWidth,h=innerHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;this.camera.updateProjectionMatrix()}
 draw(sim:Simulation,dt:number){this.time+=dt;this.waterMat.map!.offset.set(this.time*.012,this.time*.039);const p=sim.p;if(sim.stats.car!==this.carIndex){
   this.scene.remove(this.car);
   this.carIndex=sim.stats.car;
   this.car=this.fleet.get(this.carIndex)??new DriverCar(this.carIndex,this.contact);
   this.fleet.set(this.carIndex,this.car);
   this.scene.add(this.car);
 }
 const submerged=sim.incident==='water';
 const sink=submerged?Math.min(1,sim.incidentAge/1.85):0;
 const cockpit=this.mode===1&&!submerged;
 this.car.position.set(p[0],-sink*(1.36+1.15*sink),p[1]);
 this.car.rotation.order='YXZ';
 this.car.rotation.set(sink*.39,sim.heading,-sink*.16);
 this.splash.value.set(p[0],p[1],submerged?sim.incidentAge:-1);
 const night=nightLevel(sim.stats.time);
 this.car.update(sim,dt,night);
 this.car.paint.emissive.copy(this.car.paint.color);
 this.car.paint.emissiveIntensity=night*(.055+.43*this.lighting.illumination(p));
 for(const cloud of this.clouds)cloud.material.opacity=.7-.55*night;
 const fx=Math.sin(sim.heading),fz=Math.cos(sim.heading),mp=this.net.data.landmarks.mosque;
 let sx=fx,sz=fz;
 if(this.scenic&&mp){const d=distance(p,mp);sx=(mp[0]-p[0])/Math.max(.01,d);sz=(mp[1]-p[1])/Math.max(.01,d);this.cameraYaw=Math.atan2(sx,sz)}
 else {if(this.cameraReset||cockpit)this.cameraYaw=sim.heading;
  else {const delta=Math.atan2(Math.sin(sim.heading-this.cameraYaw),Math.cos(sim.heading-this.cameraYaw));this.cameraYaw+=delta*(1-Math.exp(-dt*13));}
  sx=Math.sin(this.cameraYaw);sz=Math.cos(this.cameraYaw)}
 const distanceBack=this.scenic?13:(this.camera.aspect<.8?9.4:7.25)+Math.min(2,Math.abs(sim.speed)*.12),elevation=this.scenic?6.8:3.62+Math.min(.75,Math.abs(sim.speed)*.045);
 const cp=cockpit?new THREE.Vector3(p[0]+fx*.73,1.43,p[1]+fz*.73):new THREE.Vector3(p[0]-sx*distanceBack,elevation,p[1]-sz*distanceBack);
 // Position and look direction are derived from the same filtered heading, so right stays screen-right during curves.
 if(this.frame===0||cockpit||this.cameraReset)this.camera.position.copy(cp);else this.camera.position.lerp(cp,1-Math.exp(-dt*11));
 if(!this.scenic&&this.mode===0&&this.net.blocked([cp.x,cp.z]))this.camera.position.lerp(new THREE.Vector3(p[0],6,p[1]),.55);this.camera.lookAt(p[0]+sx*(this.scenic?35:cockpit?18:this.camera.aspect<.8?4:5.8),cockpit?1.52:this.scenic?7.2:1.04,p[1]+sz*(this.scenic?35:cockpit?18:this.camera.aspect<.8?4:5.8));this.cameraReset=false;this.car.visible=!cockpit&&sink<1;
 if(submerged){
   this.camera.position.set(p[0]-fx*6+fz*3,4.3,p[1]-fz*6-fx*3);
   this.camera.lookAt(p[0],.15,p[1]);
 }
 if(this.showroom){
   const yaw=sim.heading+2.33+Math.sin(this.time*.48)*.55;
   const portrait=this.camera.aspect<1;
   const radius=portrait?Math.max(10.6,4.85/this.camera.aspect):5.45;
   this.car.visible=true;
   this.camera.position.set(p[0]+radius*Math.sin(yaw),2.25,p[1]+radius*Math.cos(yaw));
   this.camera.lookAt(p[0],portrait?.8-radius*.328:.8,p[1]);
   if(!portrait)this.camera.translateX(Math.min(2.3,185*this.camera.aspect*7/this.canvas.clientWidth));
   this.cameraReset=true;
 }
 this.traffic.forEach((mesh,i)=>{
   const t=sim.traffic[i];
   mesh.visible=!!t&&distance(t.p,p)<180;
   if(mesh.visible){mesh.position.set(t.p[0],0,t.p[1]);mesh.rotation.y=t.yaw}
 });
 for(let i=0;i<this.pedestrians.length;i++){const {root:o,arm}=this.pedestrians[i],n=sim.npcs[i];
 const client=n.name===sim.active?.person;
 const waiting=client&&sim.phase==='pickup';
 const loc=this.net.data.nodes[this.net.data.stops[waiting?sim.active!.from:n.location].node];
 if(distance(loc,p)>110||(client&&!waiting&&sim.active?.service==='Ride')){o.visible=false;continue}
 let a=(i*2.4),x=loc[0],z=loc[1],found=false;for(let j=0;j<12;j++){const angle=a+j*.52,r=6.5+(i%3)*1.2;x=loc[0]+Math.cos(angle)*r;z=loc[1]+Math.sin(angle)*r;const road=this.net.nearestRoad([x,z]);if(road.d>road.w*.5+.8&&!this.net.blocked([x,z])&&!this.net.data.water.some(poly=>inPolygon([x,z],poly))){found=true;break}}const kerb=waiting?this.waiting.get(sim.active!.from):null;
 if(kerb){[x,z]=kerb;found=true}
 o.position.set(x,0,z);const wave=waiting||sim.lastHonk>=0&&sim.now-sim.lastHonk<1.6&&distance(loc,p)<28;
 o.rotation.y=wave?Math.atan2(p[0]-x,p[1]-z):a+Math.sin(sim.now*.65+i)*.2;
 arm.rotation.z=wave?2.52+Math.sin(sim.now*9)*.38:.17;
 o.visible=found&&distance([x,z],p)<100;}
 let hour=sim.stats.time/60;let sunlight=Math.max(.04,Math.sin((hour-6)/12*Math.PI));let rain=sim.weather==='rain';this.ambient.intensity=(.32+1.9*sunlight)*(rain?.67:1);this.shade.material.opacity=sunlight*(rain?.11:.43);this.sun.intensity=2.95*sunlight*(rain?.42:1);
 this.lighting.update(sim,night,this.car.visible);
 this.windows.emissiveIntensity=night*.88;
 lightLandmarks(night);
 let sky=new THREE.Color(0x102b42).lerp(new THREE.Color(rain?0x899ba1:0x57b7ed),sunlight);this.skyDome.position.copy(this.camera.position);
 const tones=this.skyDome.material.uniforms;
 const twilight=rain?0:Math.max(0,1-Math.abs(.25-sunlight)*4)*(1-night);
 tones.horizon.value.copy(sky).lerp(new THREE.Color(0xffefcc),sunlight*(rain?.12:.45))
   .lerp(new THREE.Color(0xff9862),twilight*.78);
 this.sun.color.set(0xffedc8).lerp(new THREE.Color(0xff8f52),twilight);

 tones.zenith.value.copy(sky).multiplyScalar(.48);
 this.scene.background=sky;(this.scene.fog as THREE.FogExp2).color.copy(tones.horizon.value);(this.scene.fog as THREE.FogExp2).density=rain?.006:.0032;this.roadMat.roughness=rain?.25:.85;this.rain.visible=rain;if(rain){this.rain.position.set(p[0],0,p[1]);const a=this.rain.geometry.attributes.position.array as Float32Array;for(let i=1;i<a.length;i+=3){a[i]-=dt*20;if(a[i]<0)a[i]+=35}this.rain.geometry.attributes.position.needsUpdate=true}
 if(this.lagoon)this.lagoon.visible=!!mp&&distance(p,mp)<190&&(this.scenic||this.renderer.getPixelRatio()>=.8);this.marker.visible=!this.showroom&&sim.target!==null&&distance(p,this.net.data.nodes[sim.target])>6;if(sim.target!==null){let v=this.net.data.nodes[sim.target];this.marker.position.set(v[0],.1,v[1])}
 if(this.frame%10===0)this.updateSigns(p);if(this.frame%10===0)for(const c of this.chunks)c.mesh.visible=Math.hypot(c.x-p[0],c.z-p[1])<(this.renderer.getPixelRatio()<.8?235:345);
 this.renderer.render(this.scene,this.camera);this.drawCalls=this.renderer.info.render.calls;this.triangles=this.renderer.info.render.triangles;this.frame++;
 }
}

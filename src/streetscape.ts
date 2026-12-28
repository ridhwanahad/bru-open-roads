import * as T from 'three';
import {mapFrame,type Point,type WorldData} from './world.ts';

// A static projection keeps the building shadows to one draw call and
// avoids rendering the entire city into a second camera on mobile.
export function buildingShade(data:WorldData){
  const canvas=document.createElement('canvas');
  const f=mapFrame(data);canvas.width=f.pixelsX;canvas.height=f.pixelsZ;
  const c=canvas.getContext('2d')!;
  c.scale(canvas.width/f.width,canvas.height/f.height);c.translate(-f.x,-f.z);
  c.fillStyle='#0a1832';
  for(const b of data.buildings){
    const dx=.53*b.h,dz=-.35*b.h;
    const point=(p:Point,offset:boolean)=>c.lineTo(p[0]+(offset?dx:0),p[1]+(offset?dz:0));
    c.beginPath();for(const p of b.p)point(p,true);c.fill();
    b.p.forEach((p,i)=>{
      const q=b.p[(i+1)%b.p.length];
      c.beginPath();point(p,false);point(p,true);point(q,true);point(q,false);c.fill();
    });
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(f.width,f.height,64,64).rotateX(-Math.PI/2);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,opacity:.36,depthWrite:false}));
  mesh.position.set(f.x+f.width/2,.075,f.z+f.height/2);
  mesh.renderOrder=-2;
  return mesh;
}

// A folded blade with a raised midrib, arched stem and drooping tip.
export function frond(){
  const verts:number[]=[];
  function p(t:number,side:number){
    const w=Math.sin(Math.PI*t);
    return [side*w*.22,Math.sin(t*3.3)*1.7-t*2.2-Math.abs(side)*w*.37,t];
  }
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const a=i/7,b=(i+1)/7;
    verts.push(...p(a,0),...p(a,side),...p(b,side),...p(b,side),...p(b,0),...p(a,0));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  g.computeVertexNormals();
  return g;
}

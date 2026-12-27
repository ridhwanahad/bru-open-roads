import * as THREE from 'three';
import {distance,type Network,type Point} from './world.ts';

// Reuse a handful of roadside boards even on dense downtown streets.
export function streetSigns(net:Network,scene:THREE.Scene){
  const sites:{p:Point,name:string,yaw:number}[]=[];
  for(const [a,b,w,name] of net.data.roads){
    if(!name||distance(a,b)<15||sites.some(s=>s.name===name&&distance(a,s.p)<95))continue;
    const yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
    const p:Point=[(a[0]+b[0])/2+Math.cos(yaw)*(w/2+1),(a[1]+b[1])/2-Math.sin(yaw)*(w/2+1)];
    if(net.blocked(p)||net.onWater(p)||net.nearestRoad(p).d<w/2)continue;
    sites.push({p,name,yaw});
  }
  const boards=Array.from({length:6},()=>{
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=512;
    const ctx=canvas.getContext('2d')!,map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const board=new THREE.Mesh(new THREE.PlaneGeometry(3,3),new THREE.MeshBasicMaterial({map,alphaTest:.5}));
    scene.add(board);
    return {board,map,ctx};
  });
  return (pos:Point)=>{
    const near=sites.filter(s=>distance(pos,s.p)<85).sort((a,b)=>distance(pos,a.p)-distance(pos,b.p));
    boards.forEach(({board,map,ctx},i)=>{
      const s=near[i];
      board.visible=!!s;
      if(!s)return;
      board.position.set(s.p[0],1.5,s.p[1]);
      board.rotation.y=s.yaw+(Math.sin(s.yaw)*(pos[0]-s.p[0])+Math.cos(s.yaw)*(pos[1]-s.p[1])<0?Math.PI:0);
      if(board.name===s.name)return;
      board.name=s.name;
      ctx.clearRect(0,0,512,512);
      ctx.fillStyle='#adb9b9';ctx.fillRect(247,110,18,402);
      ctx.fillStyle='#075442';ctx.fillRect(0,0,512,116);
      ctx.strokeStyle='white';ctx.lineWidth=5;ctx.strokeRect(6,6,500,104);
      ctx.font='bold 54px sans-serif';ctx.textAlign='center';ctx.fillStyle='white';
      ctx.fillText(s.name,256,77,470);map.needsUpdate=true;
    });
  };
}

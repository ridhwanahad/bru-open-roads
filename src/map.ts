import {mapFrame,distance,riverWidth,type Point,type WorldData} from './world.ts';
import type {Simulation} from './simulation.ts';

export function routeMetres(sim:Simulation){
  let prev=sim.p,total=0;
  for(const id of sim.route){
    const next=sim.net.data.nodes[id];
    total+=distance(prev,next);
    prev=next;
  }
  return Math.round(total/sim.net.data.metadata.scale);
}

function baseMap(data:WorldData){
  const base=document.createElement('canvas');
  const frame=mapFrame(data);
  base.width=frame.pixelsX;base.height=frame.pixelsZ;
  const c=base.getContext('2d')!;
  c.fillStyle='#192f38';c.fillRect(0,0,base.width,base.height);
  c.scale(base.width/frame.width,base.height/frame.height);
  c.translate(-frame.x,-frame.z);
  function polygon(points:Point[],color:string){
    c.beginPath();
    for(const p of points)c.lineTo(...p);
    c.fillStyle=color;c.fill();
  }
  function line(a:Point,b:Point,w:number,color:string){
    c.strokeStyle=color;c.lineWidth=w;
    c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();
  }
  c.lineCap='round';
  for(const p of data.green)polygon(p,'#215846');
  for(const p of data.water)polygon(p,'#125475');
  for(const r of data.river){
    const width=riverWidth(r.n);
    if(width)r.p.slice(1).forEach((b,i)=>{
      if(distance(r.p[i],b)<180)line(r.p[i],b,width,'#125475');
    });
  }
  for(const b of data.buildings)polygon(b.p,b.landmark?'#b99960':'#3d535b');
  for(const [a,b,w] of data.roads)line(a,b,w+3,'#102733');
  for(const [a,b,w] of data.roads)line(a,b,w,w>=8?'#c1c8ba':'#71878a');
  return base;
}

export function createMap(sim:Simulation){
  const data=sim.net.data,base=baseMap(data),frame=mapFrame(data);
  return (canvas:HTMLCanvasElement,full=false,regional=false)=>{
    const c=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
    const downtown=Math.abs(sim.p[0])<=590&&Math.abs(sim.p[1])<=740;
    const [cx,cy]=regional?[frame.x+frame.width/2,frame.z+frame.height/2]:full&&downtown?[0,0]:sim.p;
    const scale=regional?Math.min(w/frame.width,h/frame.height):full?h/1600:1.45;
    const project=([x,z]:Point):Point=>[w/2+(x-cx)*scale,h/2+(z-cy)*scale];
    c.fillStyle='#192f38';c.fillRect(0,0,w,h);
    c.drawImage(base,...project([frame.x,frame.z]),frame.width*scale,frame.height*scale);
    c.lineJoin=c.lineCap='round';
    if(sim.route.length){
      c.beginPath();c.moveTo(...project(sim.p));
      for(const n of sim.route)c.lineTo(...project(data.nodes[n]));
      c.lineWidth=full?9:16;c.strokeStyle='#05372d';c.stroke();
      c.lineWidth=full?5:9;c.strokeStyle='#50ffb4';c.stroke();
    }
    function dot(x:number,y:number,r:number,color:string){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=color;c.fill();c.strokeStyle='#112631';c.lineWidth=4;c.stroke();
    }
    c.font='bold 28px system-ui';
    const labels=data.stops.map(s=>project(data.nodes[s.node])[1]);
    // Give tightly grouped downtown labels distinct rows with leader lines.
    if(full){
      let below=h-40;
      for(const [i,y] of [...labels.entries()].sort((a,b)=>b[1]-a[1])){
        if(y<0||y>h)continue;
        labels[i]=Math.min(below,Math.max(28,y));
        below=labels[i]-36;
      }
    }
    for(const [i,s] of data.stops.entries()){
      const [x,y]=project(data.nodes[s.node]);
      if(x<0||x>w||y<0||y>h)continue;
      const active=sim.target===s.node;
      dot(x,y,active?16:8,active?'#50ffb4':'#f6f4dc');
      if(full){
        const tx=x<295?x+35:x-36,ty=labels[i];
        c.beginPath();c.moveTo(x,y);c.lineTo(tx+(x<295?-9:9),ty);
        c.strokeStyle=c.fillStyle;c.lineWidth=2;c.stroke();
        c.textAlign=x<295?'left':'right';c.lineWidth=8;c.strokeStyle='#112631';
        c.strokeText(s.name,tx,ty+8);c.fillText(s.name,tx,ty+8);
      }
    }
    if(!full&&sim.target!==null){
      const [x,y]=project(data.nodes[sim.target]);
      const dx=x-w/2,dy=y-h/2;
      const factor=Math.max(Math.abs(dx)/(w/2-18),Math.abs(dy)/(h/2-18));
      if(factor>1)dot(w/2+dx/factor,h/2+dy/factor,13,'#50ffb4');
    }
    const [x,y]=project(sim.p);
    c.save();c.translate(x,y);c.rotate(-sim.heading);
    c.beginPath();c.moveTo(0,25);c.lineTo(-17,-17);c.lineTo(0,-10);c.lineTo(17,-17);c.closePath();
    c.lineWidth=6;c.strokeStyle='#131f27';c.stroke();c.fillStyle='#ffc94c';c.fill();c.restore();
    const metres=regional?1000:full?250:50;
    c.font='bold 27px system-ui';c.textAlign='left';
    c.strokeText(metres+' m',20,h-35);c.fillStyle='white';c.fillText(metres+' m',20,h-35);
    c.fillRect(20,h-24,metres*data.metadata.scale*scale,5);
  };
}

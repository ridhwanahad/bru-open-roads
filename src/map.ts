import {distance,type Point,type WorldData} from './world.ts';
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

export function riverWidth(name:string){
  return name==='Sungai Brunei'?65:name==='Sungai Kianggeh'?7:
    name==='Kedayan River'||name==='Sungai Kedayan'?25:0;
}

function baseMap(data:WorldData){
  const base=document.createElement('canvas');
  base.width=base.height=2048;
  const c=base.getContext('2d')!;
  c.translate(1024,1024);
  c.fillStyle='#192f38';c.fillRect(-1024,-1024,2048,2048);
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
  const data=sim.net.data,base=baseMap(data);
  return (canvas:HTMLCanvasElement,full=false)=>{
    const c=canvas.getContext('2d')!,w=canvas.width,h=canvas.height;
    const [cx,cy]=full?[0,0]:sim.p;
    const scale=full?h/1600:1.45;
    const project=([x,z]:Point):Point=>[w/2+(x-cx)*scale,h/2+(z-cy)*scale];
    c.fillStyle='#192f38';c.fillRect(0,0,w,h);
    c.drawImage(base,...project([-1024,-1024]),2048*scale,2048*scale);
    c.lineJoin=c.lineCap='round';
    if(sim.route.length){
      c.beginPath();c.moveTo(...project(sim.p));
      for(const n of sim.route)c.lineTo(...project(data.nodes[n]));
      c.lineWidth=16;c.strokeStyle='#05372d';c.stroke();
      c.lineWidth=9;c.strokeStyle='#50ffb4';c.stroke();
    }
    function dot(x:number,y:number,r:number,color:string){
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);
      c.fillStyle=color;c.fill();c.strokeStyle='#112631';c.lineWidth=4;c.stroke();
    }
    c.font='bold 28px system-ui';
    for(const s of data.stops){
      const [x,y]=project(data.nodes[s.node]);
      const active=sim.target===s.node;
      dot(x,y,active?16:8,active?'#50ffb4':'#f6f4dc');
      if(full){
        c.textAlign='right';c.lineWidth=8;
        c.strokeText(s.name,x-23,y+8);c.fillText(s.name,x-23,y+8);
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
    const metres=full?250:50;
    c.font='bold 27px system-ui';c.textAlign='left';
    c.strokeText(metres+' m',20,h-35);c.fillStyle='white';c.fillText(metres+' m',20,h-35);
    c.fillRect(20,h-24,metres*data.metadata.scale*scale,5);
  };
}

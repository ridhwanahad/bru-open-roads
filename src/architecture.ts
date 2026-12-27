import * as T from 'three';
import {frontages} from './frontage.ts';
import type {Network,WorldData} from './world.ts';

// Sixteen original painted panels, paired day and night textures and one draw per visible tile.
// Row 0 shops, 1 upper windows, 2 timber housing, 3 museum and trim.
function panels(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const c=canvas.getContext('2d')!;
  const mask=document.createElement('canvas');
  mask.width=mask.height=512;
  const glow=mask.getContext('2d')!;
  glow.scale(.5,.5);
  glow.fillStyle='#000';glow.fillRect(0,0,1024,1024);
  let panel=0;
  const rect=(color:string,x:number,y:number,w:number,h:number)=>{
    c.fillStyle=color;c.fillRect(x,y,w,h);
  };
  const accents=['#296b63','#b35637','#295674','#935438'];
  const plaster=['#fff1d7','#ebcab2','#e4eae7','#e7d3a4'];
  function glazing(x:number,y:number,w:number,h:number,n:number,levels:number){
    const tint=c.createLinearGradient(0,y,0,y+h);
    tint.addColorStop(0,'#182c38');tint.addColorStop(.34,'#618191');
    tint.addColorStop(.63,'#314d5b');tint.addColorStop(1,'#132831');
    c.fillStyle=tint;c.fillRect(x,y,w,h);
    for(let i=0;i<n;i++){
      const a=x+w*i/n;
      // Leave the mullions, sills and the occasional dark pane intact.
      for(let row=0;row<=levels;row++){
        if(panel>=4&&(panel*7+i+row*3)%6===0)continue;
        const top=y+h*row/(levels+1),height=h/(levels+1);
        const light=glow.createLinearGradient(0,top,0,top+height);
        const cool=(panel+i)%5===2;
        light.addColorStop(0,cool?'#bbdee8':'#ffe7b2');
        light.addColorStop(1,cool?'#4e738f':'#b46228');
        glow.fillStyle=light;glow.fillRect(a+8,top+5,w/n-12,height-9);
        if(panel<4){
          glow.fillStyle='#ffefca';glow.fillRect(a+10,top+12,w/n-19,5);
          glow.fillStyle='#462e28';glow.fillRect(a+8,top+133,w/n-12,8);
        }
      }
      rect('#f7d3a317',a+3,y+4,w/n*.43,h-6);
      rect('#0b1b28',a,y,6,h);rect('#e5e3ce',a+4,y,3,h);
    }
    for(let i=1;i<=levels;i++)rect('#d3d4c6',x,y+h*i/(levels+1),w,3);
  }
  for(let i=0;i<16;i++){
    const k=i%4;panel=i;
    glow.save();glow.translate(k*256,Math.floor(i/4)*256);
    c.save();c.translate(k*256,Math.floor(i/4)*256);
    rect(plaster[k],0,0,256,256);
    if(i<4){
      rect('#2c3134',0,0,256,256);
      glazing(9,60,238,176,4,0);
      for(let j=0;j<3;j++){
        const x=13+j*60;
        rect('#ffdea6',x,72,41,4);
        rect('#ffda8652',x,144,48,60);
        for(let u=0;u<4;u++)rect(accents[(k+u)%4],x+3+u*11,167+u%2*8,8,29);
        rect('#233439',x,199,49,8);
      }
      rect('#f9e3aa',202,151,4,26);
      rect(accents[k],0,0,256,58);
      for(let x=10;x<256;x+=18)rect('#ffffff30',x,4,2,49);
      rect('#f5ce86',0,50,256,4);
      rect('#b6b49e',0,237,256,19);
    }else if(i<8){
      const margin=k===2?0:20;
      glazing(margin,40,256-2*margin,144,k===3?5:3,1);
      rect('#14212d88',margin,40,256-2*margin,24);
      rect('#b9ad9d',margin,184,256-2*margin,9);
      if(k===1||k===3)for(let x=30;x<230;x+=15)rect('#625748',x,212,9,20);
    }else if(i<12){
      rect(['#f7d370','#90c8ca','#e1ac76','#f8e3be'][k],0,0,256,256);
      for(let y=0;y<256;y+=15)rect('#6d402435',0,y,256,2);
      rect('#fff6df',35,50,186,145);
      glazing(42,58,172,130,3,1);
      for(let y=0;y<60;y++)rect('#21160404',0,0,256,y);
    }else if(i===12)glazing(0,0,256,256,3,4);
    else rect(['#dae0e1','#ffefcf','#386a65','#a55a3b'][k],0,0,256,256);
    c.restore();glow.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const emissiveMap=new T.CanvasTexture(mask);
  emissiveMap.colorSpace=T.SRGBColorSpace;emissiveMap.channel=1;
  return new T.MeshStandardMaterial({map,emissiveMap,emissive:0xffffff,emissiveIntensity:0,roughness:.62,side:T.DoubleSide});
}

type Tile={positions:number[],uv:number[],nightUv:number[],index:number[]};
type Chunk={mesh:T.Object3D,x:number,z:number};
type Building=WorldData['buildings'][number];

export class Architecture{
  tiles=new Map<string,Tile>();
  constructor(private net:Network){}

  add(building:Building,id:number,base:number){
    const {p,h,kind,landmark}=building;
    if(landmark==='mosque')return;
    const house=base>0||kind==='house',museum=landmark==='museum';
    const levels=Math.max(1,Math.round((h-1.8)/2.24));
    const floor=h/levels;
    const faces=frontages(p,this.net);
    const porch=base>0&&house?faces.filter(f=>f.length>3&&!f.street&&f.length<16&&this.net.nearestRoad(f.a).d>14&&this.net.nearestRoad(f.b).d>14).sort((a,b)=>b.length-a.length)[0]:undefined;
    for(const face of faces){
      const {a,b,length,bays,normal,depth,street}=face;
      const tx=Math.floor((a[0]+b[0])/270),tz=Math.floor((a[1]+b[1])/270),key=tx+':'+tz;
      let tile=this.tiles.get(key);
      if(!tile){tile={positions:[],uv:[],nightUv:[],index:[]};this.tiles.set(key,tile)}
      const {positions,uv,nightUv,index}=tile;
      const vertex=(s:number,y:number,d:number)=>{
        positions.push(a[0]+normal[1]*s+normal[0]*d,base+y,a[1]-normal[0]*s+normal[1]*d);
      };
      // The vertical and horizontal faces share a local coordinate system.
      const quad=(panel:number,l:number,r:number,y0:number,y1:number,d0:number,d1=d0)=>{
        const n=positions.length/3;
        vertex(l,y0,d0);vertex(r,y0,d0);vertex(r,y1,d1);vertex(l,y1,d1);
        index.push(n,n+1,n+2,n,n+2,n+3);
        const u=(panel%4)*.25+.005,v=.755-Math.floor(panel/4)*.25;
        uv.push(u,v,u+.24,v,u+.24,v+.24,u,v+.24);
        // Deterministic occupancy per bay. Cell 15 is black in the light mask.
        const seed=Math.round(a[0]*11+a[1]*5+l*7+y0*17)+id*31;
        const lit=panel<=12&&(Math.sin(seed*47.13)*.5+.5)>(panel<4?.08:panel===12?.14:.44);
        const x=lit?u:.755,y=lit?v:.005;
        nightUv.push(x,y,x+.24,y,x+.24,y+.24,x,y+.24);
      };
      const trim=(panel:number,lo:number,hi:number,reach:number)=>{
        quad(panel,0,length,lo,hi,reach);
        quad(panel,0,length,hi,hi,reach,0);
        quad(panel,0,length,lo,lo,0,reach);
      };
      const style=id%4,bay=length/bays;
      for(let i=0;i<bays;i++){
        const l=bay*i,r=l+bay;
        if(museum){
          quad(12,l+.12,r-.12,.18,h-.62,.055);
          continue;
        }
        for(let f=0;f<levels;f++){
          const tileId=house?8+style:f===0&&street?(style+Math.floor(i/2))%4:4+style;
          quad(tileId,l+.025,r-.025,f*floor+.11,(f+1)*floor-.17,.042);
        }
        if(street&&!house&&depth>1.05){
          // Slim freestanding square piers support the covered footway.
          const s=l+.15,d=depth-.16;
          for(const offset of [d-.1,d+.1])quad(13,s-.1,s+.1,0,floor-.2,offset);
          for(const edge of [s-.1,s+.1]){
            const n=positions.length/3;
            vertex(edge,0,d-.1);vertex(edge,0,d+.1);
            vertex(edge,floor-.2,d+.1);vertex(edge,floor-.2,d-.1);
            index.push(n,n+1,n+2,n,n+2,n+3);
            uv.push(.3,.04,.4,.04,.4,.18,.3,.18);
            nightUv.push(.3,.04,.4,.04,.4,.18,.3,.18);
          }
        }
      }
      if(museum){
        trim(13,h-.64,h+.08,.23);
        trim(13,3.02,3.27,depth>1?depth:.32);
        trim(13,.06,.52,.22);
      }else if(house){
        trim(id%2?14:15,h-.17,h,.27);
        if(face===porch){
          trim(15,-.12,.04,1.08);
          quad(13,0,length,.79,.87,1.08);
          for(let s=.1;s<length;s+=.45)quad(15,s-.034,s+.034,0,.8,1.06);
          for(let s=.15;s<length;s+=2.3)quad(15,s-.085,s+.085,-base,.85,.98);
        }
      }else{
        trim(13,h-.11,h+.24,.21);
        if(street&&depth>0){
          trim(style%2?15:14,floor-.29,floor-.08,depth);
          // Paved five-foot way along the sheltered shop row.
          trim(13,.005,.11,depth);
        }
        if(street&&style!==1)for(let f=1;f<levels;f++)trim(13,f*floor-.07,f*floor+.08,.25);
      }
    }
  }

  finish(scene:T.Scene,chunks:Chunk[]){
    const material=panels();
    for(const [key,t] of this.tiles){
      const [x,z]=key.split(':').map(Number);
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(t.positions,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(t.uv,2));
      geo.setAttribute('uv1',new T.Float32BufferAttribute(t.nightUv,2));
      geo.setIndex(t.index);geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,material);
      scene.add(mesh);chunks.push({mesh,x:(x+.5)*135,z:(z+.5)*135});
    }
    this.tiles.clear();
    return material;
  }
}

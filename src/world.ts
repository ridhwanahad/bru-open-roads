export type Point=[number,number];
export type Edge=[number,number,number,string,number];
export type Road=[Point,Point,number,string];
export interface TerrainData {source:string;origin:number[];step:number;n:number;elevation:number[]}
export interface WorldData {terrain?:TerrainData;metadata:{scale:number,bounds:number[]}; nodes:Point[]; edges:Edge[]; roads:Road[]; buildings:{p:Point[],h:number,kind:string,landmark:string}[]; green:Point[][]; water:Point[][]; river:{p:Point[],n:string}[]; landmarks:Record<string,Point>; stops:{name:string,node:number}[]}
export const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function nearestSegment(p:Point,a:Point,b:Point){const dx=b[0]-a[0],dz=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));const q:Point=[a[0]+dx*t,a[1]+dz*t];return {q,t,d:distance(p,q)}}
export function inPolygon(p:Point,poly:Point[]){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside}
export function riverWidth(name:string){
  return name==='Sungai Brunei'?65:name==='Sungai Kianggeh'?7:
    name==='Kedayan River'||name==='Sungai Kedayan'?25:0;
}

// The atlas and baked lighting share the projected map extent, including a
// margin around the selected road corridors. Limit mobile texture dimensions.
export function mapFrame(data:WorldData){
  const [left,top,right,bottom]=data.metadata.bounds;
  const x=left-50,z=top-50,width=right-left+100,height=bottom-top+100;
  const density=Math.min(1,3072/Math.max(width,height));
  return {x,z,width,height,pixelsX:Math.ceil(width*density),pixelsZ:Math.ceil(height*density)};
}

// Projected map units with a two-unit safety margin at the edge.
export const downtownStops=5;
export class Network {
  inBounds([x,z]:Point){
    const [left,top,right,bottom]=this.data.metadata.bounds;
    return x>=left+2&&x<=right-2&&z>=top+2&&z<=bottom-2;
  }
  readonly adj:{to:number,w:number}[][];readonly grid=new Map<string,number[]>();readonly bgrid=new Map<string,number[]>(); readonly cell=28;
  constructor(readonly data:WorldData){this.adj=data.nodes.map(()=>[]);for(const[a,b,, ,one]of data.edges){let w=distance(data.nodes[a],data.nodes[b]);this.adj[a].push({to:b,w});if(!one)this.adj[b].push({to:a,w})}
  data.roads.forEach(([a,b,w],i)=>this.insert(this.grid,Math.min(a[0],b[0])-w,Math.min(a[1],b[1])-w,Math.max(a[0],b[0])+w,Math.max(a[1],b[1])+w,i));
  data.buildings.forEach((b,i)=>this.insert(this.bgrid,Math.min(...b.p.map(p=>p[0]))-2,Math.min(...b.p.map(p=>p[1]))-2,Math.max(...b.p.map(p=>p[0]))+2,Math.max(...b.p.map(p=>p[1]))+2,i));}
  insert(g:Map<string,number[]>,x1:number,z1:number,x2:number,z2:number,id:number){for(let x=Math.floor(x1/this.cell);x<=Math.floor(x2/this.cell);x++)for(let z=Math.floor(z1/this.cell);z<=Math.floor(z2/this.cell);z++){const k=x+':'+z;const a=g.get(k)??[];a.push(id);g.set(k,a)}}
  nearby(g:Map<string,number[]>,p:Point,r=1){const a=new Set<number>(),cx=Math.floor(p[0]/this.cell),cz=Math.floor(p[1]/this.cell);for(let x=cx-r;x<=cx+r;x++)for(let z=cz-r;z<=cz+r;z++)for(const i of g.get(x+':'+z)??[])a.add(i);return a}
  nearestRoad(p:Point){let best={d:Infinity,q:p,w:0,name:'',a:p,b:p};for(const i of this.nearby(this.grid,p,2)){const[a,b,w,name]=this.data.roads[i],v=nearestSegment(p,a,b);if(v.d<best.d)best={...v,w,name,a,b};}return best}
  // Use the same widths and segment cutoff as the rendered waterways.
  inOpenWater(p:Point,road=this.nearestRoad(p)){
    if(road.d<=road.w/2+.6)return false;
    if(this.onWater(p))return true;
    for(const r of this.data.river){
      const w=riverWidth(r.n);
      if(!w)continue;
      for(let i=1;i<r.p.length;i++){
        const a=r.p[i-1],b=r.p[i];
        if(distance(a,b)<180&&nearestSegment(p,a,b).d<w/2)return true;
      }
    }
    return false;
  }
  onWater(p:Point){return this.data.water.some(poly=>inPolygon(p,poly))}
  blocked(p:Point){for(const i of this.nearby(this.bgrid,p,0)){const poly=this.data.buildings[i].p;if(inPolygon(p,poly))return true;}return false}
  nearestNode(p:Point){let idx=0,d=Infinity;this.data.nodes.forEach((v,i)=>{const z=distance(v,p);if(z<d){idx=i;d=z}});return idx}
  route(start:number,end:number){if(start===end)return[start];const n=this.adj.length,dist=new Float64Array(n).fill(Infinity),prev=new Int32Array(n).fill(-1),open=new Set<number>([start]);dist[start]=0;
    while(open.size){let u=-1,b=Infinity;for(const i of open){let s=dist[i]+distance(this.data.nodes[i],this.data.nodes[end]);if(s<b){b=s;u=i}}if(u===end){const path=[end];while(path[0]!==start){const v=prev[path[0]];if(v<0)return [];path.unshift(v)}return path}open.delete(u);for(const{to,w}of this.adj[u]){const v=dist[u]+w;if(v<dist[to]){dist[to]=v;prev[to]=u;open.add(to)}}}return []}
}

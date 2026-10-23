/** Shared picking contract for SVG and Canvas: stable indices, clipping and a spatial grid. */
import type {HitResult, Rect, SceneFrame, SceneNode, Vec2} from '../core/types.js';
import {containsSector} from '../polar/geometry.js';

type Candidate = Readonly<{
  x: number; y: number; radius: number; layerId: string; dataId: string;
  datumIndex: number; clip?: Rect; rect?: Rect;
}>;
const CELL=32;
const key=(x:number,y:number)=>`${x},${y}`;
const inside=(p:Vec2,r:Rect)=>p.x>=r.x&&p.y>=r.y&&p.x<=r.x+r.width&&p.y<=r.y+r.height;
const intersection=(a:Rect|undefined,b:Rect|undefined):Rect|undefined=>{
  if(!a)return b;if(!b)return a;
  const x=Math.max(a.x,b.x),y=Math.max(a.y,b.y);
  return {x,y,width:Math.max(0,Math.min(a.x+a.width,b.x+b.width)-x),height:Math.max(0,Math.min(a.y+a.height,b.y+b.height)-y)};
};
export interface PickIndex {hitTest(point:Vec2):HitResult|null;readonly candidates:number}
/** Insertion O(N) for points and small rectangles, query O(nearby samples).
 * Giant rectangles go into a bounded overflow list, preserving hit semantics. */
export function createPickIndex(frame:SceneFrame):PickIndex {
  const grid=new Map<string,Candidate[]>(), overflow:Candidate[]=[];
  const sectors:Array<{node:Extract<SceneNode,{kind:'sector'}>;layerId:string;dataId:string;clip?:Rect}>=[];
  const layerIds=[...frame.pickMetadata.keys()].sort((a,b)=>b.length-a.length);
  let candidates=0;
  const add=(c:Candidate,bounds:Rect):void=>{
    candidates++;
    const minX=Math.floor(bounds.x/CELL),maxX=Math.floor((bounds.x+bounds.width)/CELL);
    const minY=Math.floor(bounds.y/CELL),maxY=Math.floor((bounds.y+bounds.height)/CELL);
    const count=(maxX-minX+1)*(maxY-minY+1);
    if(!Number.isFinite(count)||count>128){overflow.push(c);return;}
    for(let gx=minX;gx<=maxX;gx++)for(let gy=minY;gy<=maxY;gy++){
      const k=key(gx,gy),cells=grid.get(k)??[];cells.push(c);grid.set(k,cells);
    }
  };
  const visit=(nodes:readonly SceneNode[],clip?:Rect):void=>{
    for(const node of nodes){
      if(node.kind==='group'){visit(node.children,intersection(clip,node.clip));continue;}
      const layerId=layerIds.find(id=>node.id.startsWith(`${id}:`));
      if(!layerId)continue;
      const meta=frame.pickMetadata.get(layerId);
      if(!meta||typeof meta!=='object'||Array.isArray(meta))continue;
      const dataId=(meta as Record<string,unknown>).dataId;
      if(typeof dataId!=='string')continue;
      if(node.kind==='sector'){
        candidates++;
        sectors.push({node,layerId,dataId,...(clip?{clip}:{})});
      }else if(node.kind==='financial-batch'){
        for(let i=0;i<node.indices.length;i++){const j=i*6;const [cx,hi,lo,, ,half]=Array.from(node.coordinates.slice(j,j+6));
          const rect={x:cx!-Math.max(half!,5),y:Math.min(hi!,lo!),width:Math.max(half!*2,10),height:Math.max(Math.abs(lo!-hi!),4)};
          add({x:cx!,y:(hi!+lo!)/2,radius:0,layerId,dataId,datumIndex:node.indices[i]!,rect,...(clip?{clip}:{})},rect);
        }
      }else if(node.kind==='cell-batch'){
        for(let i=0;i<node.indices.length;i++){const j=i*4;const rect={x:node.rectangles[j]!,y:node.rectangles[j+1]!,width:node.rectangles[j+2]!,height:node.rectangles[j+3]!};
          if(rect.width<=0||rect.height<=0)continue;
          add({x:rect.x+rect.width/2,y:rect.y+rect.height/2,radius:0,layerId,dataId,datumIndex:node.indices[i]!,rect,...(clip?{clip}:{})},rect);
        }
      }else if(node.kind==='polyline'||node.kind==='point-batch'){
        for(let i=0;i<node.xy.length;i+=2){
          const radius=node.kind==='polyline'?11:Math.max(9,(node.radii?.[i/2]??node.radius)+5);
          const x=node.xy[i]!,y=node.xy[i+1]!;
          if(!Number.isFinite(x)||!Number.isFinite(y))continue;
          add({x,y,radius,layerId,dataId,datumIndex:node.indices?.[i/2]??i/2,...(clip?{clip}:{})},
            {x:x-radius,y:y-radius,width:radius*2,height:radius*2});
        }
      }else if(node.kind==='rect'&&(node.id.includes(':bar:')||node.id.includes(':box:')||node.id.includes(':node:')||node.id.includes(':item:')||node.id.includes(':link:'))){
        const index=Number(node.id.split(':').at(-1));
        if(!Number.isInteger(index)||index<0)continue;
        const rect=node.rect;
        add({x:rect.x+rect.width/2,y:rect.y+rect.height/2,radius:0,layerId,dataId,datumIndex:index,rect,...(clip?{clip}:{})},rect);
      }
    }
  };
  visit(frame.nodes);
  return {candidates,hitTest(point){
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y))return null;
    for(const s of sectors){
      if((!s.clip||inside(point,s.clip))&&containsSector(s.node,point))
        return {layerId:s.layerId,dataId:s.dataId,datumIndex:s.node.datumIndex,screen:point};
    }
    const relevant=grid.get(key(Math.floor(point.x/CELL),Math.floor(point.y/CELL)))??[];
    let best:{distance:number;area:number;hit:HitResult}|undefined;
    for(const c of [...relevant,...overflow]){
      if(c.clip&&!inside(point,c.clip))continue;
      const distance=c.rect?(inside(point,c.rect)?0:Infinity):Math.hypot(point.x-c.x,point.y-c.y);
      const area=c.rect?c.rect.width*c.rect.height:Infinity;
      if(distance>c.radius||(best&&(distance>best.distance||distance===best.distance&&area>=best.area)))continue;
      best={distance,area,hit:{layerId:c.layerId,dataId:c.dataId,datumIndex:c.datumIndex,screen:c.rect?point:{x:c.x,y:c.y}}};
    }
    return best?.hit??null;
  }};
}

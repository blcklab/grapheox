/** Headless request-frame animation primitives. No DOM or clock globals at import time. */
import type {SceneFrame,SceneNode} from '../core/types.js';

export type EasingName='linear'|'ease-out-cubic'|'ease-in-out-cubic';
export interface AnimationOptions {readonly duration?:number;readonly easing?:EasingName}
export interface FrameClock {
  now():number;
  request(callback:(timestamp:number)=>void):number;
  cancel(id:number):void;
}
export const easing=(name:EasingName,t:number):number=>{
  const x=Math.min(1,Math.max(0,t));
  return name==='linear'?x:name==='ease-in-out-cubic'?(x<0.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2):1-Math.pow(1-x,3);
};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const opacity=(n:SceneNode)=>n.opacity??1;
const matching=(a:SceneNode,b:SceneNode):boolean=>{
  if(a.kind!==b.kind)return false;
  if(a.kind==='financial-batch'&&b.kind==='financial-batch'){
    if(a.style!==b.style||a.indices.length!==b.indices.length)return false;
    for(let i=0;i<a.indices.length;i++)if(a.indices[i]!==b.indices[i])return false;
  }
  if(a.kind==='cell-batch'&&b.kind==='cell-batch'){
    if(a.indices.length!==b.indices.length)return false;
    for(let i=0;i<a.indices.length;i++)if(a.indices[i]!==b.indices[i])return false;
  }
  if((a.kind==='polyline'||a.kind==='point-batch')&&(b.kind==='polyline'||b.kind==='point-batch')){
    if(a.xy.length!==b.xy.length||a.indices?.length!==b.indices?.length)return false;
    if(a.kind==='point-batch'&&b.kind==='point-batch'&&a.radii?.length!==b.radii?.length)return false;
    for(let i=0;i<(a.indices?.length??0);i++)if(a.indices?.[i]!==b.indices?.[i])return false;
  }
  return true;
};
const blend=(from:SceneNode,to:SceneNode,t:number):SceneNode=>{
  if(!matching(from,to))return {...to,opacity:opacity(to)*t} as SceneNode;
  if(from.kind==='group'&&to.kind==='group'){
    // Interpolate children by stable IDs, not array positions; preserve new node ordering.
    return {...to,opacity:lerp(opacity(from),opacity(to),t),children:blendNodes(from.children,to.children,t)};
  }
  if(from.kind==='polyline'&&to.kind==='polyline' || from.kind==='point-batch'&&to.kind==='point-batch'){
    const xy=new Float32Array(to.xy.length);
    for(let i=0;i<xy.length;i++)xy[i]=lerp(from.xy[i]!,to.xy[i]!,t);
    if(from.kind==='point-batch'&&to.kind==='point-batch')return {...to,xy,radius:lerp(from.radius,to.radius,t),...(from.radii&&to.radii?{radii:new Float32Array(to.radii.map((r,i)=>lerp(from.radii![i]!,r,t)))}:{}),opacity:lerp(opacity(from),opacity(to),t)};
    return {...to,xy,opacity:lerp(opacity(from),opacity(to),t)};
  }
  if(from.kind==='financial-batch'&&to.kind==='financial-batch'){
    if(from.coordinates.length!==to.coordinates.length)return {...to,opacity:opacity(to)*t};
    const coordinates=new Float32Array(to.coordinates.length);
    for(let i=0;i<coordinates.length;i++)coordinates[i]=lerp(from.coordinates[i]!,to.coordinates[i]!,t);
    return {...to,coordinates,opacity:lerp(opacity(from),opacity(to),t)};
  }
  if(from.kind==='cell-batch'&&to.kind==='cell-batch'){
    const rects=new Float32Array(to.rectangles.length);
    for(let i=0;i<rects.length;i++)rects[i]=lerp(from.rectangles[i]??to.rectangles[i]!,to.rectangles[i]!,t);
    // Color transition uses crossfade of the complete batch when palettes change.
    if(from.colors.some((c,i)=>c!==to.colors[i]))return {...to,opacity:opacity(to)*t};
    return {...to,rectangles:rects,opacity:lerp(opacity(from),opacity(to),t)};
  }
  if(from.kind==='sector'&&to.kind==='sector'){
    return {...to,center:{x:lerp(from.center.x,to.center.x,t),y:lerp(from.center.y,to.center.y,t)},
      innerRadius:lerp(from.innerRadius,to.innerRadius,t),outerRadius:lerp(from.outerRadius,to.outerRadius,t),
      startAngle:lerp(from.startAngle,to.startAngle,t),endAngle:lerp(from.endAngle,to.endAngle,t),
      opacity:lerp(opacity(from),opacity(to),t)};
  }
  if(from.kind==='rect'&&to.kind==='rect'){
    return {...to,rect:{x:lerp(from.rect.x,to.rect.x,t),y:lerp(from.rect.y,to.rect.y,t),width:lerp(from.rect.width,to.rect.width,t),height:lerp(from.rect.height,to.rect.height,t)},opacity:lerp(opacity(from),opacity(to),t)};
  }
  if(from.kind==='text'&&to.kind==='text')return {...to,at:{x:lerp(from.at.x,to.at.x,t),y:lerp(from.at.y,to.at.y,t)},opacity:lerp(opacity(from),opacity(to),t)};
  return {...to,opacity:lerp(opacity(from),opacity(to),t)} as SceneNode;
};
function blendNodes(oldNodes:readonly SceneNode[],newNodes:readonly SceneNode[],t:number):SceneNode[]{
  const before=new Map(oldNodes.map(n=>[n.id,n]));
  const next=new Set(newNodes.map(n=>n.id));
  const nodes:SceneNode[]=newNodes.map(node=>{
    const previous=before.get(node.id);
    return previous?blend(previous,node,t):{...node,opacity:opacity(node)*t} as SceneNode;
  });
  for(const node of oldNodes)if(!next.has(node.id))nodes.push({...node,opacity:opacity(node)*(1-t)} as SceneNode);
  return nodes;
}
/** One renderer-neutral interpolated frame. Original source frames are never mutated. */
export function interpolateFrames(from:SceneFrame,to:SceneFrame,progress:number):SceneFrame{
  if(progress<=0)return from;
  if(progress>=1)return to;
  const t=Math.max(0,Math.min(1,progress));
  return {revision:to.revision,size:to.size,nodes:blendNodes(from.nodes,to.nodes,t),pickMetadata:to.pickMetadata};
}
export interface AnimationRunner {
  run(from:SceneFrame,to:SceneFrame,options:AnimationOptions,onFrame:(frame:SceneFrame)=>void,onDone?:()=>void):void;
  cancel():void;
  readonly active:boolean;
}
export function createAnimationRunner(clock:FrameClock):AnimationRunner{
  let active=false,token=0,frameId:number|undefined;
  const cancel=()=>{token++;active=false;if(frameId!==undefined){clock.cancel(frameId);frameId=undefined;}};
  return {
    get active(){return active;},cancel,
    run(from,to,options,onFrame,onDone){
      cancel();const duration=options.duration??280;
      if(!Number.isFinite(duration)||duration<0||duration>60_000)throw new RangeError('Animation duration must be finite and between 0 and 60000ms');
      if(duration===0){onFrame(to);onDone?.();return;}
      const id=token;let start:number|undefined;active=true;
      const tick=(time:number)=>{
        if(id!==token)return;
        if(start===undefined)start=time;
        const t=Math.max(0,Math.min(1,(time-start)/duration));
        if(t>=1){active=false;frameId=undefined;onFrame(to);onDone?.();return;}
        onFrame(interpolateFrames(from,to,easing(options.easing??'ease-out-cubic',t)));
        if(id===token)frameId=clock.request(tick);
      };
      frameId=clock.request(tick);
    }
  };
}

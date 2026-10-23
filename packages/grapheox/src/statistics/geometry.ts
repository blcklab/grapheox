import type {DataView,MarkSpec,Rect,ScaleMapping,SceneNode,ThemeTokens} from '../core/types.js';
import {kernelDensity,empiricalCDF,normalQQ,type DensityOptions} from './analysis.js';
export type StatisticalMark = Extract<MarkSpec,{type:'violin'|'beeswarm'|'ridgeline'|'density'|'ecdf'|'qq'}>;
export const statisticalTypes = new Set(['violin','beeswarm','ridgeline','density','ecdf','qq']);
export function isStatisticalMark(type:string):type is StatisticalMark['type']{return statisticalTypes.has(type);}
type Observation={value:number;index:number};
type Group={name:string;sample:Observation[]};
function observations(data:DataView,field:string):Observation[]{
  const out:Observation[]=[];
  for(let i=0;i<data.length;i++){const v=data.getNumeric(i,field);if(v!==null)out.push({value:v,index:i});}
  return out;
}
function grouped(data:DataView,category:string,value:string):Group[]{
  const groups=new Map<string,Observation[]>();
  for(let i=0;i<data.length;i++){
    const key=data.get(i,category),v=data.getNumeric(i,value);
    if((typeof key!=='string'&&typeof key!=='number')||!Number.isFinite(Number(key))&&typeof key==='number'||v===null)continue;
    const label=String(key),sample=groups.get(label)??[];sample.push({value:v,index:i});groups.set(label,sample);
  }
  return [...groups].map(([name,sample])=>({name,sample}));
}
const values=(sample:readonly Observation[])=>sample.map(o=>o.value);
function densityOf(sample:readonly Observation[],mark:StatisticalMark):readonly {x:number;density:number}[]{
  const options:DensityOptions={...(mark.bandwidth!==undefined?{bandwidth:mark.bandwidth}:{}),...(mark.resolution!==undefined?{points:mark.resolution}:{})};
  return kernelDensity(values(sample),options);
}
function sortedSample(sample:readonly Observation[]):Observation[]{return [...sample].sort((a,b)=>a.value-b.value||a.index-b.index);}
function closestIndex(sample:readonly Observation[],v:number):number{
  let best=sample[0]?.index??0,dist=Infinity;
  for(const s of sample){const d=Math.abs(s.value-v);if(d<dist){dist=d;best=s.index;}}
  return best;
}
export function validateStatisticalMark(mark:StatisticalMark):void{
  const spec=mark as unknown as Record<string,unknown>;
  const fields=mark.type==='violin'||mark.type==='beeswarm'?['x','y']:mark.type==='ridgeline'?['group','value']:['value'];
  for(const key of fields)if(typeof spec[key]!=='string'||!(spec[key] as string).trim())throw new TypeError(`${mark.type} requires ${key} field`);
  if(mark.bandwidth!==undefined&&(!Number.isFinite(mark.bandwidth)||mark.bandwidth<=0))throw new RangeError('Statistical bandwidth must be positive');
  if(mark.resolution!==undefined&&(!Number.isSafeInteger(mark.resolution)||mark.resolution<16||mark.resolution>512))throw new RangeError('Statistical resolution must be in [16,512]');
  if(mark.type==='beeswarm'&&mark.radius!==undefined&&(!Number.isFinite(mark.radius)||mark.radius<1||mark.radius>12))throw new RangeError('Beeswarm radius must be in [1,12]');
  if(mark.type==='ridgeline'&&mark.overlap!==undefined&&(!Number.isFinite(mark.overlap)||mark.overlap<=0||mark.overlap>3))throw new RangeError('Ridgeline overlap must be in (0,3]');
}
/** Domains are computed from the underlying observations and the derived numerical curves. */
export function statisticalDomains(mark:StatisticalMark,data:DataView):Readonly<{x:(number|string)[];y:(number|string)[]}>{
  const x:(number|string)[]=[],y:(number|string)[]=[];
  if(mark.type==='violin'||mark.type==='beeswarm'){
    for(const group of grouped(data,mark.x,mark.y)){
      x.push(group.name);
      if(mark.type==='violin'){const d=densityOf(group.sample,mark);y.push(d[0]!.x,d[d.length-1]!.x);}
      else y.push(...values(group.sample));
    }
  }else if(mark.type==='ridgeline'){
    for(const group of grouped(data,mark.group,mark.value)){
      y.push(group.name);const d=densityOf(group.sample,mark);x.push(d[0]!.x,d[d.length-1]!.x);
    }
  }else{
    const sample=observations(data,(mark as Extract<StatisticalMark,{type:'density'|'ecdf'|'qq'}>).value);
    if(!sample.length)return {x,y};
    if(mark.type==='density'){
      const d=densityOf(sample,mark);x.push(d[0]!.x,d[d.length-1]!.x);y.push(0,...d.map(p=>p.density));
    }else if(mark.type==='ecdf'){
      const d=empiricalCDF(values(sample));x.push(d[0]!.x,d[d.length-1]!.x);y.push(0,1);
    }else{
      const d=normalQQ(values(sample));x.push(d[0]!.theoretical,d[d.length-1]!.theoretical);y.push(...values(sample));
    }
  }
  return {x,y};
}
const inside=(a:number)=>Number.isFinite(a);
function polyPoints(id:string,points:readonly [number,number][],stroke:string,indices?:readonly number[]):SceneNode{
  return {kind:'polyline',id,xy:new Float32Array(points.flat()),...(indices?{indices:new Uint32Array(indices)}:{}),stroke,lineWidth:2.2};
}
/** All marks render using preexisting renderer-neutral paths, polylines and point batches. */
export function statisticalNodes(mark:StatisticalMark,data:DataView,plot:Rect,x:ScaleMapping,y:ScaleMapping,theme:ThemeTokens,layer:number):readonly SceneNode[]{
  const color=mark.color??theme.palette[layer%theme.palette.length]!;
  const nodes:SceneNode[]=[];
  if(mark.type==='violin'||mark.type==='beeswarm'){
    const groups=grouped(data,mark.x,mark.y),width=Math.min(65,plot.width/Math.max(groups.length,1)*.36);
    for(let g=0;g<groups.length;g++){
      const {name,sample}=groups[g]!,cx=x.map(name);if(!inside(cx))continue;
      if(mark.type==='violin'){
        const density=densityOf(sample,mark),max=Math.max(...density.map(p=>p.density));
        if(!(max>0))continue;
        const left=density.map(p=>[cx-width*p.density/max,y.map(p.x)] as [number,number]);
        const right=[...density].reverse().map(p=>[cx+width*p.density/max,y.map(p.x)] as [number,number]);
        const polygon=[...left,...right].filter(p=>p.every(inside));
        if(polygon.length>=4){const d='M'+polygon.map(p=>p.join(',')).join(' L')+' Z';
          nodes.push({kind:'path',id:`${mark.id}:violin:${g}`,d,fill:color,stroke:color,opacity:.45});
        }
        const order=sortedSample(sample),mid=order[Math.floor((order.length-1)/2)]!;
        const med=(order.length%2?mid.value:(order[order.length/2-1]!.value+order[order.length/2]!.value)/2);
        nodes.push({kind:'point-batch',id:`${mark.id}:median:${g}`,xy:new Float32Array([cx,y.map(med)]),indices:new Uint32Array([mid.index]),radius:3.6,fill:color});
      }else{
        const radius=mark.radius??3.5,spacing=radius*2+1.5,maxOffset=Math.max(radius,plot.width/Math.max(groups.length,1)*.48-radius);
        const placed:{px:number;py:number}[]=[],points:number[]=[],indices:number[]=[];
        // Stable y order and symmetric, deterministic candidate offsets (no randomness or input mutation).
        for(const item of sortedSample(sample)){
          const cy=y.map(item.value);if(!inside(cy))continue;
          const offsets=[0];for(let j=1;j<=Math.ceil(maxOffset/spacing);j++)offsets.push(j*spacing,-j*spacing);
          const dx=offsets.find(dx=>Math.abs(dx)<=maxOffset+1e-6 && placed.every(p=>Math.hypot(p.px-(cx+dx),p.py-cy)>=spacing-.01));
          // If an extremely dense cluster cannot be packed, retain the observation rather than drop data.
          // The overlap is visible; users can reduce radius or choose another plot.
          const offset=dx??0;
          points.push(cx+offset,cy);indices.push(item.index);placed.push({px:cx+offset,py:cy});
        }
        if(points.length)nodes.push({kind:'point-batch',id:`${mark.id}:bees:${g}`,xy:new Float32Array(points),indices:new Uint32Array(indices),radius,fill:color});
      }
    }
    return nodes;
  }
  if(mark.type==='ridgeline'){
    const groups=grouped(data,mark.group,mark.value),band=plot.height/Math.max(groups.length,1);
    for(let g=0;g<groups.length;g++){
      const {name,sample}=groups[g]!,density=densityOf(sample,mark),base=y.map(name)+band*.4;
      if(!inside(base))continue;
      const max=Math.max(...density.map(p=>p.density)),amplitude=band*(mark.overlap??.88);
      if(max<=0)continue;
      const points=density.map(p=>[x.map(p.x),base-p.density/max*amplitude] as [number,number]).filter(p=>p.every(inside));
      if(points.length<2)continue;
      const first=points[0]!,last=points[points.length-1]!;
      const d=`M${first[0]},${base} L`+points.map(p=>p.join(',')).join(' L')+` L${last[0]},${base} Z`;
      nodes.push({kind:'path',id:`${mark.id}:ridge:${g}`,d,fill:color,stroke:color,opacity:.45});
    }
    return nodes;
  }
  const sample=observations(data,(mark as Extract<StatisticalMark,{type:'density'|'ecdf'|'qq'}>).value);
  if(!sample.length)return nodes;
  if(mark.type==='density'){
    const density=densityOf(sample,mark),points=density.map(p=>[x.map(p.x),y.map(p.density)] as [number,number]);
    nodes.push(polyPoints(`${mark.id}:density`,points,color,density.map(p=>closestIndex(sample,p.x))));
  }else if(mark.type==='ecdf'){
    const sorted=sortedSample(sample),unique=empiricalCDF(values(sample));
    const points:[number,number][]=[],indices:number[]=[];let previous=0,offset=0;
    for(const p of unique){const index=sorted[offset+p.count-1]!.index;offset+=p.count;
      const px=x.map(p.x);points.push([px,y.map(previous)],[px,y.map(p.probability)]);indices.push(index,index);previous=p.probability;
    }
    nodes.push(polyPoints(`${mark.id}:ecdf`,points,color,indices));
  }else if(mark.type==='qq'){
    const order=sortedSample(sample),qq=normalQQ(values(sample));
    const points:number[]=[],indices:number[]=[];
    for(let i=0;i<qq.length;i++){points.push(x.map(qq[i]!.theoretical),y.map(qq[i]!.observed));indices.push(order[i]!.index);}
    nodes.push({kind:'point-batch',id:`${mark.id}:qq`,xy:new Float32Array(points),indices:new Uint32Array(indices),radius:3.2,fill:color});
  }
  return nodes;
}

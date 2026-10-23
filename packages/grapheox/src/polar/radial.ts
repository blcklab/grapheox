/** M8.4 radial visualization grammar. Headless, renderer-neutral and unit-tested. */
import type {ChartSpec,DataView,JsonValue,MarkSpec,Rect,SceneNode,Size,TextMeasurer,ThemeTokens,Vec2} from '../core/types.js';
import {TAU} from './geometry.js';

export type RadialKind='radar'|'polar-area'|'radial-bar'|'radial-area';
export const isRadialMark=(type:string):type is RadialKind=>
  type==='radar'||type==='polar-area'||type==='radial-bar'||type==='radial-area';
type RadialMark=Extract<MarkSpec,{type:RadialKind}>;
type RadialCategoryMark=Extract<MarkSpec,{type:'radar'|'polar-area'|'radial-bar'}>;
type RadialAreaMark=Extract<MarkSpec,{type:'radial-area'}>;
interface Entry {readonly index:number;readonly label:string;readonly value:number|null;readonly angle?:number}
interface Series {readonly mark:RadialMark;readonly entries:readonly Entry[];readonly data:DataView}
const fixed=(n:number)=>String(Math.round(n*1e4)/1e4);
const pathPoints=(pts:readonly Vec2[],closed=false):string=>pts.length?'M'+pts.map(p=>`${fixed(p.x)},${fixed(p.y)}`).join(' L')+(closed?' Z':''):'';
const limited=(s:string,n:number)=>s.length>n?s.slice(0,Math.max(1,n-1))+'…':s;
export function polarPoint(center:Vec2,radius:number,angle:number):Vec2 {
  if(![center.x,center.y,radius,angle].every(Number.isFinite)||radius<0)throw new RangeError('Invalid radial coordinates');
  return {x:center.x+radius*Math.cos(angle),y:center.y+radius*Math.sin(angle)};
}
const numeric=(v:unknown,name:string,min:number,max:number):number=>{
  if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw new RangeError(`${name} must be finite in [${min},${max}]`);
  return v;
};
function validated(mark:RadialMark,view:DataView):Series {
  if(mark.maxValue!==undefined)numeric(mark.maxValue,'maxValue',Number.MIN_VALUE,Number.MAX_VALUE);
  if(mark.startAngle!==undefined)numeric(mark.startAngle,'startAngle',-36000,36000);
  if(mark.clockwise!==undefined&&typeof mark.clockwise!=='boolean')throw new TypeError('clockwise must be boolean');
  if(mark.showGrid!==undefined&&typeof mark.showGrid!=='boolean')throw new TypeError('showGrid must be boolean');
  if(mark.type==='radial-area'&&mark.closeLoop!==undefined&&typeof mark.closeLoop!=='boolean')throw new TypeError('closeLoop must be boolean');
  if(mark.type!=='radial-area'){
    if(mark.innerRadius!==undefined)numeric(mark.innerRadius,'innerRadius',0,0.88);
    if(mark.padAngle!==undefined)numeric(mark.padAngle,'padAngle',0,10);
  }
  const entries:Entry[]=[];
  const keys=new Set<string>(), angles=new Set<number>();
  for(let i=0;i<view.length;i++){
    const raw=view.get(i,mark.value);
    if(raw!==null&&(typeof raw!=='number'||!Number.isFinite(raw)))throw new TypeError(`Invalid ${mark.type} value at row ${i}: expected a finite number or null`);
    if(typeof raw==='number'&&raw<0)throw new RangeError(`${mark.type} cannot display negative radial values at row ${i}`);
    if(mark.type==='radial-area'){
      const angle=view.get(i,mark.angle);
      if(angle===null||raw===null)continue;
      if(typeof angle!=='number'||!Number.isFinite(angle))throw new TypeError(`Invalid radial-area angle at row ${i}`);
      const normalized=((angle%360)+360)%360;
      const angleKey=Math.round(normalized*1e10)/1e10;
      if(angles.has(angleKey))throw new RangeError('radial-area angles must be unique modulo 360 degrees');
      angles.add(angleKey);
      entries.push({index:i,label:`${angle}°`,value:raw,angle:normalized});
    }else{
      const labelValue=view.get(i,mark.category);
      const label=labelValue===null?'(unlabeled)':String(labelValue);
      if(keys.has(label))throw new RangeError(`Duplicate radial category: ${label}`);
      keys.add(label);
      entries.push({index:i,label,value:raw});
    }
  }
  if(mark.type==='radial-area')entries.sort((a,b)=>a.angle!-b.angle!);
  if(entries.length>4096)throw new RangeError('Radial charts support at most 4096 categories/samples per layer');
  return {mark,entries,data:view};
}
/** One radial grammar can host multiple aligned radar datasets. Other radial styles use a single series. */
export function radialChart(spec:ChartSpec,getData:(id:string)=>DataView,size:Size,theme:ThemeTokens,measure:TextMeasurer):{
  nodes:SceneNode[];plot:Rect;pick:Map<string,JsonValue>
}{
  if(![size.width,size.height,size.dpr].every(Number.isFinite)||size.width<0||size.height<0||size.dpr<=0)
    throw new RangeError('Radial viewport dimensions must be finite and nonnegative');
  if(spec.axes)throw new TypeError('Radial charts do not accept Cartesian axes');
  if(spec.interactions?.zoom||spec.interactions?.pan||spec.interactions?.crosshair)
    throw new TypeError('Radial charts do not support Cartesian zoom, pan or crosshair');
  const series=spec.layers.map(m=>{
    if(!isRadialMark(m.type))throw new TypeError('Cannot mix radial charts with other coordinate systems');
    return validated(m as RadialMark,getData(m.dataId??'main'));
  });
  if(!series.length)throw new TypeError('Radial charts need at least one layer');
  const family=series[0]!.mark.type;
  if(series.length>1&&family!=='radar')throw new TypeError('Only radar supports multiple radial layers');
  if(series.some(s=>s.mark.type!==family))throw new TypeError('Mixed radial chart types are not supported');
  if(family==='radar'&&series.length>1){
    const reference=series[0]!.entries.map(r=>r.label);
    for(const s of series.slice(1))if(s.entries.length!==reference.length||s.entries.some((e,i)=>e.label!==reference[i]))
      throw new TypeError('Radar series must share categories in the same order');
  }
  const maxCandidates=series.map(s=>s.mark.maxValue).filter((v):v is number=>v!==undefined);
  if(maxCandidates.length&&maxCandidates.some(n=>n!==maxCandidates[0]))throw new TypeError('Radial layers must share maxValue');
  let observed=0;
  for(const s of series)for(const e of s.entries)if(e.value!==null)observed=Math.max(observed,e.value);
  const maxValue=maxCandidates[0]??(observed||1);
  if(observed>maxValue+Math.abs(maxValue)*1e-12)throw new RangeError('maxValue must not be smaller than observed values');
  const font=`${theme.fontSize}px ${theme.fontFamily}`;
  const metrics=measure('0000',font);
  if(![metrics.width,metrics.ascent,metrics.descent].every(Number.isFinite)||metrics.width<0||metrics.ascent<0||metrics.descent<0)
    throw new RangeError('Invalid text measurement for radial chart');
  const plot:Rect={x:0,y:0,width:size.width,height:size.height};
  const nodes:SceneNode[]=[
    {kind:'rect',id:'surface',rect:plot,fill:theme.surface},
    {kind:'rect',id:'plot:surface',rect:plot,fill:theme.plotSurface}
  ];
  const pick=new Map<string,JsonValue>();
  for(const s of series)pick.set(s.mark.id,{dataId:s.mark.dataId??'main',length:s.data.length});
  const legend=spec.legend!==false&&series.length>1;
  const center:Vec2={x:size.width*.5,y:size.height*.51+(legend?12:0)};
  const radius=Math.max(0,Math.min(size.width-110,size.height-(legend?115:88))/2);
  const grid=series[0]!.mark.showGrid!==false;
  const direction=series[0]!.mark.clockwise===false?-1:1;
  const offset=(series[0]!.mark.startAngle??-90)*Math.PI/180;
  const entries=series[0]!.entries;
  const count=entries.length;
  const pointAt=(angle:number,r:number)=>polarPoint(center,radius*r,angle);
  const ray=(i:number,n:number)=>offset+direction*TAU*i/Math.max(1,n);
  if(grid&&radius>0&&count){
    for(let ring=1;ring<=4;ring++){
      const rr=radius*ring/4;
      const sampleCount=family==='radar'?count:72;
      if(sampleCount>=3){
        const pts=Array.from({length:sampleCount},(_,i)=>polarPoint(center,rr,ray(i,sampleCount)));
        nodes.push({kind:'path',id:`radial:grid:ring:${ring}`,d:pathPoints(pts,true),stroke:theme.grid});
      }
      if(ring===2||ring===4){
        const value=+(maxValue*ring/4).toPrecision(4);
        nodes.push({kind:'text',id:`radial:grid:value:${ring}`,at:{x:center.x+7,y:center.y-rr+theme.fontSize*.28},value:String(value),fontToken:`${Math.max(9,theme.fontSize*.85)}px ${theme.fontFamily}`,fill:theme.mutedForeground});
      }
    }
    if(family==='radar'||family==='polar-area'||family==='radial-bar'){
      for(let i=0;i<Math.min(count,120);i++){
        const a=ray(i,count),end=pointAt(a,1);
        nodes.push({kind:'path',id:`radial:grid:spoke:${i}`,d:`M${fixed(center.x)},${fixed(center.y)} L${fixed(end.x)},${fixed(end.y)}`,stroke:theme.grid,opacity:.7});
      }
    }
  }
  const chartNodes:SceneNode[]=[];
  for(const [si,s] of series.entries()){
    const mark=s.mark;
    const color='color'in mark&&mark.color?mark.color:theme.palette[si%theme.palette.length]!;
    const start=(mark.startAngle??-90)*Math.PI/180;
    const dir=mark.clockwise===false?-1:1;
    if(mark.type==='polar-area'||mark.type==='radial-bar'){
      for(const [i,entry] of s.entries.entries()){
        if(entry.value===null||entry.value<=0||radius<=0)continue;
        const fraction=entry.value/maxValue;
        const inner=mark.innerRadius??(mark.type==='radial-bar'?.21:0);
        // Polar area encodes values by annular AREA. Radial bar encodes values by bar LENGTH.
        const outer=mark.type==='polar-area'?Math.sqrt(inner*inner+(1-inner*inner)*fraction):inner+(1-inner)*fraction;
        const sweep=TAU/count;
        const gap=Math.min(sweep*.3,(mark.padAngle??2)*Math.PI/180);
        const angle0=start+dir*(i*sweep+gap/2),angle1=start+dir*((i+1)*sweep-gap/2);
        if(outer>inner+1e-12){
          chartNodes.push({kind:'sector',id:`${mark.id}:sector:${entry.index}`,datumIndex:entry.index,center,
            innerRadius:inner*radius,outerRadius:outer*radius,startAngle:angle0,endAngle:angle1,fill:theme.palette[i%theme.palette.length]!});
        }
      }
    }else{
      const points:Array<{index:number;p:Vec2}>=[];
      const coords:(Vec2|null)[]=[];
      const minPolygon=3;
      for(const [i,entry] of s.entries.entries()){
        if(entry.value===null){coords.push(null);continue;}
        const a=mark.type==='radial-area'?start+dir*(entry.angle??0)*Math.PI/180:ray(i,count);
        const pt=pointAt(a,entry.value/maxValue);coords.push(pt);points.push({index:entry.index,p:pt});
      }
      if(points.length>=minPolygon&&coords.every(Boolean)){
        const polygon=points.map(p=>p.p);
        const fill=mark.type==='radar'?0.17:0.24;
        const shape=mark.type==='radial-area'&&mark.closeLoop===false?[center,...polygon]:polygon;
        chartNodes.push({kind:'path',id:`${mark.id}:region`,d:pathPoints(shape,true),fill:color,opacity:fill});
        const closed=mark.type==='radar'||mark.type==='radial-area'&&mark.closeLoop!==false;
        const outline=[...polygon,...(closed?[polygon[0]!]:[])];
        const ids=[...points.map(p=>p.index),...(closed?[points[0]!.index]:[])];
        chartNodes.push({kind:'polyline',id:`${mark.id}:outline`,xy:new Float32Array(outline.flatMap(p=>[p.x,p.y])),indices:new Uint32Array(ids),stroke:color,lineWidth:2.4});
      }else if(points.length>=2){
        // Explicitly never fabricate zeroes for missing observations.
        let run:Array<{index:number;p:Vec2}>=[];let part=0;
        const flush=()=>{if(run.length>=2)chartNodes.push({kind:'polyline',id:`${mark.id}:run:${part++}`,xy:new Float32Array(run.flatMap(r=>[r.p.x,r.p.y])),indices:new Uint32Array(run.map(r=>r.index)),stroke:color,lineWidth:2});run=[];};
        for(const [i,pt] of coords.entries()){if(!pt){flush();continue;}run.push({index:s.entries[i]!.index,p:pt});}flush();
      }
      if(points.length)chartNodes.push({kind:'point-batch',id:`${mark.id}:points`,xy:new Float32Array(points.flatMap(p=>[p.p.x,p.p.y])),indices:new Uint32Array(points.map(p=>p.index)),radius:4,fill:color});
    }
  }
  nodes.push({kind:'group',id:'radial:marks',children:chartNodes});
  if(!chartNodes.length){nodes.push({kind:'text',id:'radial:empty',at:{x:center.x,y:center.y},value:'No data',fontToken:font,fill:theme.mutedForeground,anchor:'middle'});}
  if(family==='radar'&&count&&count<=40&&radius>0){
    for(let i=0;i<count;i++){
      const angle=ray(i,count),p=pointAt(angle,1+Math.min(.22,14/Math.max(1,radius)));
      const text=limited(entries[i]!.label,18);
      nodes.push({kind:'text',id:`radial:category:${i}`,at:{x:p.x,y:p.y+theme.fontSize*.32},value:text,
        anchor:Math.cos(angle)>.25?'start':Math.cos(angle)<-.25?'end':'middle',fontToken:font,fill:theme.foreground});
    }
  }else if((family==='radial-bar'||family==='polar-area')&&radius>0){
    for(let i=0;i<Math.min(12,count);i++){
      const a=ray(i,count)+direction*TAU/(2*Math.max(1,count)),p=pointAt(a,1.10);
      nodes.push({kind:'text',id:`radial:category:${i}`,at:{x:p.x,y:p.y+theme.fontSize*.3},value:limited(entries[i]!.label,12),
        anchor:'middle',fontToken:font,fill:theme.mutedForeground});
    }
  }
  if(legend){
    let x=25;
    for(const [i,s] of series.entries()){
      const label=limited(s.mark.label??s.mark.id,24),width=measure(label,font).width;
      if(x+width+30>size.width-15)break;
      nodes.push({kind:'rect',id:`radial:legend:swatch:${i}`,rect:{x,y:13,width:10,height:10},fill:'color'in s.mark&&s.mark.color?s.mark.color??theme.palette[i%theme.palette.length]!:theme.palette[i%theme.palette.length]!});
      nodes.push({kind:'text',id:`radial:legend:text:${i}`,at:{x:x+15,y:22},value:label,fontToken:font,fill:theme.foreground});x+=width+38;
    }
  }
  return {nodes,plot,pick};
}

/** Faceted radial bar geometry for scientific comparisons.
 * One common angular layout, with independent or shared value scales and original-row picking.
 * Pure TypeScript: no DOM, renderer, or framework dependencies.
 */
import type {DataView,JsonValue,Rect,SceneNode,Size,TextMeasurer,ThemeTokens,Vec2} from '../core/types.js';
import {TAU} from './geometry.js';

export interface FacetedRadialMark {
  readonly id:string;
  readonly type:'radial-faceted-bar';
  readonly dataId?:string;
  readonly label?:string;
  readonly group:string;
  readonly category:string;
  readonly value:string;
  readonly series?:string;
  readonly low?:string;
  readonly high?:string;
  readonly maxValue?:number;
  readonly scaleMode?:'independent'|'shared';
  readonly colorBy?:'group'|'category'|'series';
  readonly innerRadius?:number;
  readonly gapAngle?:number;
  readonly startAngle?:number;
  readonly showGrid?:boolean;
  readonly centerLabel?:string;
  readonly valueUnit?:string;
  /** Default auto suppresses individual labels when they would collide. */
  readonly showCategoryLabels?:boolean|'auto';
}
interface Observation {index:number;group:string;category:string;series:string;value:number;low:number|null;high:number|null}
const clean=(v:number)=>String(Math.round(v*1000)/1000);
const normal=(v:number)=>Number.isFinite(v)&&v>=0;
const str=(input:unknown,name:string)=>{
  if(typeof input!=='string'||!input.trim())throw new TypeError(`${name} must be a nonempty field name`);
  return input;
};
const short=(v:string,length=18)=>v.length>length?v.slice(0,length-1)+'…':v;
const xy=(p:Vec2,r:number,angle:number)=>({x:p.x+r*Math.cos(angle),y:p.y+r*Math.sin(angle)});
const radialLine=(center:Vec2,start:number,end:number,angle:number)=>{
  const a=xy(center,start,angle),b=xy(center,end,angle);
  return `M${clean(a.x)},${clean(a.y)} L${clean(b.x)},${clean(b.y)}`;
};
export function validateFacetedRadialMark(mark:FacetedRadialMark):void{
  for(const field of ['group','category','value'] as const)str(mark[field],field);
  for(const field of ['series','low','high'] as const)if(mark[field]!==undefined)str(mark[field],field);
  if((mark.low===undefined)!==(mark.high===undefined))throw new TypeError('low and high must be provided together');
  const options=[['innerRadius',mark.innerRadius,0,.7],['gapAngle',mark.gapAngle,0,25],['startAngle',mark.startAngle,-36000,36000],['maxValue',mark.maxValue,Number.MIN_VALUE,Number.MAX_VALUE]] as const;
  for(const [name,v,lo,hi] of options)if(v!==undefined&&(!Number.isFinite(v)||v<lo||v>hi))throw new RangeError(`${name} must be finite in [${lo}, ${hi}]`);
  if(mark.scaleMode!==undefined&&!['independent','shared'].includes(mark.scaleMode))throw new TypeError('scaleMode must be independent or shared');
  if(mark.colorBy!==undefined&&!['group','category','series'].includes(mark.colorBy))throw new TypeError('colorBy must be group, category or series');
  if(mark.showGrid!==undefined&&typeof mark.showGrid!=='boolean')throw new TypeError('showGrid must be boolean');
  if(mark.centerLabel!==undefined&&typeof mark.centerLabel!=='string')throw new TypeError('centerLabel must be a string');
  if(mark.valueUnit!==undefined&&typeof mark.valueUnit!=='string')throw new TypeError('valueUnit must be a string');
  if(mark.showCategoryLabels!==undefined&&!['auto',true,false].includes(mark.showCategoryLabels))throw new TypeError('showCategoryLabels must be auto, true or false');
  if(mark.colorBy==='series'&&!mark.series)throw new TypeError('colorBy series requires a series field');
}

export function facetedRadialChart(mark:FacetedRadialMark,data:DataView,size:Size,theme:ThemeTokens,measureText:TextMeasurer,showLegend=true):{
  nodes:SceneNode[];plot:Rect;pick:Map<string,JsonValue>
}{
  validateFacetedRadialMark(mark);
  if(![size.width,size.height,size.dpr].every(Number.isFinite)||size.width<0||size.height<0||size.dpr<=0)throw new RangeError('Invalid chart size');
  const groupNames:string[]=[], categories=new Map<string,string[]>(),seriesNames:string[]=[],observations:Observation[]=[];
  const seen=new Set<string>();
  for(let i=0;i<data.length;i++){
    const value=data.get(i,mark.value);
    if(value===null)continue;
    if(typeof value!=='number'||!normal(value))throw new RangeError(`radial-faceted-bar row ${i}: value must be a finite nonnegative number`);
    const groupRaw=data.get(i,mark.group),categoryRaw=data.get(i,mark.category),seriesRaw=mark.series?data.get(i,mark.series):null;
    if(groupRaw===null||categoryRaw===null||mark.series&&seriesRaw===null)continue;
    const group=String(groupRaw),category=String(categoryRaw),series=mark.series?String(seriesRaw):'';
    const unique=JSON.stringify([group,category,series]);
    if(seen.has(unique))throw new RangeError(`Duplicate radial entry for group ${group}, category ${category}, series ${series}`);
    seen.add(unique);
    if(!categories.has(group)){groupNames.push(group);categories.set(group,[]);}
    if(!categories.get(group)!.includes(category))categories.get(group)!.push(category);
    if(mark.series&&!seriesNames.includes(series))seriesNames.push(series);
    const l=mark.low?data.get(i,mark.low):null,h=mark.high?data.get(i,mark.high):null;
    if((l===null)!==(h===null)||(l!==null&&(typeof l!=='number'||!normal(l)))||(h!==null&&(typeof h!=='number'||!normal(h)))||l!==null&&h!==null&&(l>value||value>h))
      throw new RangeError(`radial-faceted-bar row ${i}: expected 0 <= low <= value <= high`);
    observations.push({index:i,group,category,series,value,low:typeof l==='number'?l:null,high:typeof h==='number'?h:null});
  }
  if(observations.length>4096||groupNames.length>24)throw new RangeError('Faceted radial charts support <=4096 bars across <=24 groups');
  const maximum=(items:readonly number[])=>{const highest=Math.max(0,...items);return highest>0?highest:1;};
  const allMax=maximum(observations.map(o=>o.high??o.value));
  const groupMax=new Map(groupNames.map(g=>[g,mark.maxValue??(mark.scaleMode==='shared'?allMax:maximum(observations.filter(o=>o.group===g).map(o=>o.high??o.value)))]));
  if(mark.maxValue!==undefined&&observations.some(o=>(o.high??o.value)>mark.maxValue!))throw new RangeError('maxValue is smaller than an observation or upper interval');
  const plot:Rect={x:0,y:0,width:size.width,height:size.height};
  const nodes:SceneNode[]=[{kind:'rect',id:'surface',rect:plot,fill:theme.surface},{kind:'rect',id:'plot:surface',rect:plot,fill:theme.plotSurface}];
  const pick=new Map<string,JsonValue>([[mark.id,{dataId:mark.dataId??'main',length:data.length}]]);
  const font=`${Math.max(10,theme.fontSize)}px ${theme.fontFamily}`;
  const m=measureText('100',font);
  if(![m.width,m.ascent,m.descent].every(Number.isFinite)||m.width<0||m.ascent<0||m.descent<0)throw new RangeError('Invalid text metrics');
  const legendItems=mark.colorBy==='group'?groupNames:mark.colorBy==='category'?[...new Set(observations.map(o=>o.category))]:mark.series?seriesNames:groupNames;
  const legend=showLegend&&legendItems.length>1;
  const bottom=legend?38:0;
  const center:Vec2={x:size.width/2,y:(size.height-bottom)/2};
  const radius=Math.max(0,Math.min(size.width-150,size.height-bottom-150)/2);
  const inner=radius*(mark.innerRadius??.23);
  const outer=radius;
  const gap=(mark.gapAngle??5)*Math.PI/180;
  const start=(mark.startAngle??-90)*Math.PI/180;
  const n=groupNames.length;
  const sectorNodes:SceneNode[]=[];
  const showLabels=mark.showCategoryLabels===true||(mark.showCategoryLabels!==false&&observations.length<=20&&groupNames.every(g=>observations.filter(o=>o.group===g).length<=8));
  for(let gi=0;gi<n;gi++){
    const group=groupNames[gi]!;
    const max=groupMax.get(group)!;
    const span=TAU/n;
    const angle0=start+gi*span+Math.min(span*.24,gap/2);
    const angle1=start+(gi+1)*span-Math.min(span*.24,gap/2);
    const centerAngle=(angle0+angle1)/2;
    const cats=categories.get(group)!;
    const count=cats.length*Math.max(1,mark.series?seriesNames.length:1);
    const each=(angle1-angle0)/Math.max(1,count);
    const slots=new Map<string,number>();
    for(const [ci,c] of cats.entries()){
      for(let si=0;si<(mark.series?seriesNames.length:1);si++)slots.set(JSON.stringify([c,mark.series?seriesNames[si]:'']),ci*(mark.series?seriesNames.length:1)+si);
    }
    if(mark.showGrid!==false&&radius>0){
      for(let k=1;k<=4;k++){
        const rr=inner+(outer-inner)*k/4;
        const steps=Math.max(6,Math.ceil((angle1-angle0)*26));
        const pts=Array.from({length:steps+1},(_,j)=>xy(center,rr,angle0+(angle1-angle0)*j/steps));
        sectorNodes.push({kind:'path',id:`facet:grid:${gi}:${k}`,d:`M${pts.map(p=>`${clean(p.x)},${clean(p.y)}`).join(' L')}`,stroke:theme.grid,opacity:.7});
      }
      for(const angle of [angle0,angle1])sectorNodes.push({kind:'path',id:`facet:boundary:${gi}:${angle===angle0?0:1}`,d:radialLine(center,inner,outer,angle),stroke:theme.grid});
      const tick=xy(center,inner+(outer-inner)*.5,angle0+.025);
      sectorNodes.push({kind:'text',id:`facet:tick:${gi}`,at:tick,value:clean(max/2),fontToken:`${Math.max(9,theme.fontSize*.8)}px ${theme.fontFamily}`,fill:theme.mutedForeground,anchor:'middle'});
    }
    for(const o of observations){
      if(o.group!==group||radius===0)continue;
      const slot=slots.get(JSON.stringify([o.category,o.series]));
      if(slot===undefined)continue;
      const a0=angle0+slot*each+Math.min(each*.17,.012),a1=angle0+(slot+1)*each-Math.min(each*.17,.012);
      const r=inner+(outer-inner)*o.value/max;
      if(r<=inner||a1<=a0)continue;
      const valueBy=mark.colorBy??(mark.series?'series':'group');
      const key=valueBy==='series'?o.series:valueBy==='category'?o.category:o.group;
      const paletteItems=valueBy==='series'?seriesNames:valueBy==='category'?[...new Set(observations.map(x=>x.category))]:groupNames;
      const color=theme.palette[Math.max(0,paletteItems.indexOf(key))%theme.palette.length]!;
      sectorNodes.push({kind:'sector',id:`${mark.id}:sector:${o.index}`,datumIndex:o.index,center,innerRadius:inner,outerRadius:r,startAngle:a0,endAngle:a1,fill:color,opacity:.93});
      if(o.low!==null&&o.high!==null){
        const mid=(a0+a1)/2;
        const r0=inner+(outer-inner)*o.low/max,r1=inner+(outer-inner)*o.high/max;
        const delta=Math.min(.028,(a1-a0)*.26);
        const c0=xy(center,r0,mid-delta),c1=xy(center,r0,mid+delta);
        const d0=xy(center,r1,mid-delta),d1=xy(center,r1,mid+delta);
        sectorNodes.push({kind:'path',id:`${mark.id}:interval:${o.index}`,d:`${radialLine(center,r0,r1,mid)} M${clean(c0.x)},${clean(c0.y)} L${clean(c1.x)},${clean(c1.y)} M${clean(d0.x)},${clean(d0.y)} L${clean(d1.x)},${clean(d1.y)}`,stroke:theme.foreground,opacity:.92});
      }
      if(showLabels&&outer>130&&count<=22){
        const labelAt=xy(center,outer+9,(a0+a1)/2);
        const slotName=mark.series?`${o.category} · ${o.series}`:o.category;
        sectorNodes.push({kind:'text',id:`facet:item:${o.index}`,at:labelAt,value:short(slotName,13),fontToken:`${Math.max(9,theme.fontSize*.75)}px ${theme.fontFamily}`,fill:theme.mutedForeground,anchor:Math.cos((a0+a1)/2)<-.15?'end':Math.cos((a0+a1)/2)>.15?'start':'middle'});
      }
    }
    const labelAt=xy(center,outer+30,centerAngle);
    nodes.push({kind:'text',id:`facet:group:${gi}`,at:labelAt,value:short(group,20),fontToken:`${Math.max(11,theme.fontSize*1.05)}px ${theme.fontFamily}`,fill:theme.foreground,anchor:'middle'});
    if(mark.valueUnit){
      const at=xy(center,outer+43,centerAngle);
      nodes.push({kind:'text',id:`facet:unit:${gi}`,at,value:short(mark.valueUnit,17),fontToken:`${Math.max(9,theme.fontSize*.8)}px ${theme.fontFamily}`,fill:theme.mutedForeground,anchor:'middle'});
    }
  }
  nodes.push({kind:'group',id:'radial-facet:marks',children:sectorNodes});
  if(mark.centerLabel&&radius>0)nodes.push({kind:'text',id:'facet:center',at:{x:center.x,y:center.y+4},value:short(mark.centerLabel,22),fontToken:`${Math.max(11,theme.fontSize)}px ${theme.fontFamily}`,fill:theme.foreground,anchor:'middle'});
  if(!observations.length)nodes.push({kind:'text',id:'facet:empty',at:{x:center.x,y:center.y},value:'No data',fontToken:font,fill:theme.mutedForeground,anchor:'middle'});
  if(legend){
    const maxItems=Math.min(legendItems.length,8);
    const band=Math.min((size.width-22)/maxItems,145);
    const left=(size.width-band*maxItems)/2;
    for(let i=0;i<maxItems;i++){
      const x=left+band*i;
      nodes.push({kind:'rect',id:`facet:legend:swatch:${i}`,rect:{x,y:size.height-25,width:10,height:10},fill:theme.palette[i%theme.palette.length]!});
      nodes.push({kind:'text',id:`facet:legend:label:${i}`,at:{x:x+14,y:size.height-16},value:short(legendItems[i]!,Math.max(5,Math.floor(band/7)-2)),fontToken:`${Math.max(9,theme.fontSize*.82)}px ${theme.fontFamily}`,fill:theme.foreground});
    }
  }
  return {nodes,plot,pick};
}

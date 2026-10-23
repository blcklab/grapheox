/** Reusable Cartesian bar layout. DOM-free; renderers consume ordinary scene rectangles. */
import type {DataView,Rect,ScaleMapping,SceneNode,ThemeTokens} from '../core/types.js';

export const advancedBarTypes=['grouped-bar','stacked-bar','stacked-100-bar','horizontal-bar','diverging-bar','waterfall'] as const;
export type AdvancedBarType=typeof advancedBarTypes[number];
export type BarOrientation='vertical'|'horizontal';
export interface AdvancedBarMark {
  readonly id:string; readonly type:AdvancedBarType; readonly dataId?:string; readonly label?:string; readonly color?:string;
  /** Category field (logical x), regardless of orientation. */
  readonly x:string;
  /** Numeric field for single-value and waterfall bars. */
  readonly y?:string;
  /** Numeric fields for grouped, stacked, percent and diverging comparisons. */
  readonly series?:readonly string[];
  readonly orientation?:BarOrientation;
  /** In waterfall charts, a truthy boolean marks a cumulative total row. */
  readonly total?:string;
  readonly gap?:number;
}
export interface BarSegment {readonly row:number;readonly series:number;readonly category:string;readonly start:number;readonly end:number;readonly colorIndex:number}
export interface BarLayout {
  readonly categories:readonly string[];
  readonly segments:readonly BarSegment[];
  readonly extent:readonly [number,number];
  readonly orientation:BarOrientation;
  readonly fields:readonly string[];
  readonly normalized:boolean;
}
export const isAdvancedBar=(type:string):type is AdvancedBarType=>(advancedBarTypes as readonly string[]).includes(type);
export function barFields(mark:AdvancedBarMark):readonly string[]{
  if(mark.type==='horizontal-bar'||mark.type==='waterfall'){
    if(typeof mark.y!=='string'||!mark.y.trim())throw new TypeError(`${mark.type} requires numeric y field`);
    if(mark.series?.length)throw new TypeError(`${mark.type} does not accept series`);
    return [mark.y];
  }
  if(mark.type==='diverging-bar'&&!mark.series?.length&&mark.y)return [mark.y];
  if(!mark.series?.length)throw new TypeError(`${mark.type} requires a nonempty series array`);
  if(mark.series.some(s=>typeof s!=='string'||!s.trim())||new Set(mark.series).size!==mark.series.length)
    throw new TypeError(`${mark.type} series names must be nonempty and unique`);
  return mark.series;
}
export function makeBarLayout(mark:AdvancedBarMark,data:DataView):BarLayout {
  if(typeof mark.x!=='string'||!mark.x.trim())throw new TypeError('Bars require a category x field');
  if(mark.orientation!==undefined&&!['vertical','horizontal'].includes(mark.orientation))throw new TypeError('Invalid bar orientation');
  if(mark.gap!==undefined&&(!Number.isFinite(mark.gap)||mark.gap<0||mark.gap>=1))throw new RangeError('Bar gap must be within [0,1)');
  if(mark.total!==undefined&&(mark.type!=='waterfall'||!mark.total.trim()))throw new TypeError('total field is only supported on waterfall');
  if(mark.type==='horizontal-bar'&&mark.orientation==='vertical')throw new TypeError('horizontal-bar must use horizontal orientation');
  if(mark.type==='diverging-bar'&&mark.series?.length&&mark.y)throw new TypeError('diverging-bar accepts either y or series, not both');
  const fields=barFields(mark);
  const orientation=mark.type==='horizontal-bar'?'horizontal':mark.orientation??'vertical';
  const categories:string[]=[],segments:BarSegment[]=[];
  const seen=new Set<string>();let min=0,max=0,cumulative=0;
  const group=mark.type==='grouped-bar';
  const normalized=mark.type==='stacked-100-bar';
  for(let row=0;row<data.length;row++){
    const raw=data.get(row,mark.x);
    if(raw===null)continue;
    if(typeof raw!=='string'&&!(typeof raw==='number'&&Number.isFinite(raw)))throw new TypeError(`Bar category must be string or finite number at row ${row}`);
    const category=String(raw);
    if(seen.has(category))throw new RangeError(`Repeated category '${category}' in ${mark.id}; aggregate duplicate categories before plotting`);
    seen.add(category);categories.push(category);
    if(mark.type==='waterfall'){
      const total=mark.total?data.get(row,mark.total)===true:false;
      const value=data.getNumeric(row,fields[0]!);
      if(!total&&value===null)continue;
      const start=total?0:cumulative;
      const end=total?cumulative:cumulative+value!;
      if(!Number.isFinite(end))throw new RangeError('Waterfall cumulative total overflow');
      if(!total)cumulative=end;
      segments.push({row,series:0,category,start,end,colorIndex:total?2:end<start?1:0});
      min=Math.min(min,start,end);max=Math.max(max,start,end);
      continue;
    }
    let positive=0,negative=0;
    const values=fields.map(f=>data.getNumeric(row,f));
    const posTotal=normalized?values.reduce<number>((s,v)=>s+(v!==null&&v>0?v:0),0):1;
    const negTotal=normalized?values.reduce<number>((s,v)=>s+(v!==null&&v<0?-v:0),0):1;
    for(let series=0;series<fields.length;series++){
      const value=values[series];if(value==null)continue;
      const adjusted=normalized?(value>=0?(posTotal?value/posTotal*100:0):(negTotal?value/negTotal*100:0)):value;
      let start:number,end:number;
      if(group||mark.type==='horizontal-bar'||(mark.type==='diverging-bar'&&!mark.series?.length)){
        start=0;end=adjusted;
      }else if(adjusted>=0){start=positive;end=positive+adjusted;positive=end;}
      else {start=negative;end=negative+adjusted;negative=end;}
      if(!Number.isFinite(end))throw new RangeError('Bar stack overflow');
      segments.push({row,series,category,start,end,colorIndex:mark.type==='diverging-bar'&&!mark.series?.length?(end<0?1:0):series});
      min=Math.min(min,start,end);max=Math.max(max,start,end);
    }
  }
  return {categories,segments,extent:[min===max?Math.min(0,min):min,min===max?Math.max(1,max):max],orientation,fields,normalized};
}
/** Uses category *centers*; band widths are estimated from distinct centers. */
export function barNodes(mark:AdvancedBarMark,layout:BarLayout,plot:Rect,xScale:ScaleMapping,yScale:ScaleMapping,theme:ThemeTokens,layerIndex:number):readonly SceneNode[]{
  const horizontal=layout.orientation==='horizontal';
  const categoryScale=horizontal?yScale:xScale;
  const measureScale=horizontal?xScale:yScale;
  const positions=layout.categories.map(category=>categoryScale.map(category));
  const slotSpace=horizontal?plot.height:plot.width;
  const spacing=positions.length>1?Math.min(...positions.slice(1).map((p,i)=>Math.abs(p-positions[i]!))):slotSpace;
  const slot=Math.max(0,Math.min(slotSpace/Math.max(1,positions.length),spacing)*(1-(mark.gap??0.23)));
  const grouped=mark.type==='grouped-bar';
  const groups=grouped?layout.fields.length:1;
  const thickness=slot/Math.max(1,groups);
  const nodes:SceneNode[]=[];
  for(const s of layout.segments){
    const center=categoryScale.map(s.category);
    const a=measureScale.map(s.start),b=measureScale.map(s.end);
    if(![center,a,b].every(Number.isFinite))continue;
    const groupOffset=(grouped?s.series:0)*thickness-slot/2;
    const extentStart=Math.min(a,b),extentLength=Math.abs(b-a);
    const rect=horizontal?{x:extentStart,y:center+groupOffset,width:extentLength,height:thickness}:
      {x:center+groupOffset,y:extentStart,width:thickness,height:extentLength};
    const color=mark.color??theme.palette[(layerIndex+s.colorIndex)%theme.palette.length]!;
    // Final numeric suffix is the original data row ID, for shared SVG/Canvas picking.
    nodes.push({kind:'rect',id:`${mark.id}:bar:${s.series}:${s.row}`,rect,fill:color});
  }
  if(mark.type==='waterfall'){
    // Bridge each change to the next, including total rows. Non-interactive line marks.
    for(let i=0;i<layout.segments.length-1;i++){
      const previous=layout.segments[i]!,next=layout.segments[i+1]!;
      const pa=categoryScale.map(previous.category),pb=categoryScale.map(next.category);
      const level=measureScale.map(previous.end);
      if(![pa,pb,level].every(Number.isFinite))continue;
      const from=pa+slot/2,to=pb-slot/2;
      const d=horizontal?`M${level},${from} L${level},${to}`:`M${from},${level} L${to},${level}`;
      nodes.push({kind:'path',id:`${mark.id}:connector:${i}`,d,stroke:theme.mutedForeground,opacity:0.6});
    }
  }
  return nodes;
}

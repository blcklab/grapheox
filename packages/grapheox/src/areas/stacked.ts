/** Diverging stacked area geometry. Positive and negative streams accumulate independently. */
import type {DataView,Rect,ScaleMapping,SceneNode,ThemeTokens} from '../core/types.js';
export type StackedAreaMark = Readonly<{id:string;type:'stacked-area';x:string;series:readonly string[];color?:string}>;
export type StackedAreaRow = Readonly<{x:number|string;index:number;bands:readonly Readonly<{low:number;high:number}>[]}>;
export function stackedAreaRows(mark:StackedAreaMark,data:DataView): readonly (StackedAreaRow|null)[] {
  if(!Array.isArray(mark.series)||mark.series.length===0||new Set(mark.series).size!==mark.series.length||mark.series.some(v=>typeof v!=='string'||!v.trim()))throw new TypeError('Stacked area requires unique nonempty series fields');
  if(mark.series.length>128)throw new RangeError('Stacked area supports at most 128 series');
  const rows:(StackedAreaRow|null)[]=[];
  for(let i=0;i<data.length;i++){
    const x=data.get(i,mark.x),values=mark.series.map(field=>data.getNumeric(i,field));
    if((typeof x!=='string'&&typeof x!=='number')||values.some(value=>value===null)){rows.push(null);continue;}
    let positive=0,negative=0;
    const bands=values.map(value=>{
      const v=value!;
      if(v>=0){const low=positive;positive+=v;return {low,high:positive};}
      const high=negative;negative+=v;return {low:negative,high};
    });
    rows.push({x,index:i,bands});
  }
  return rows;
}
const shape=(upper:readonly (readonly [number,number])[],lower:readonly (readonly [number,number])[]):string=>
  `M${upper.map(p=>p.join(',')).join(' L')} L${[...lower].reverse().map(p=>p.join(',')).join(' L')} Z`;
export function stackedAreaNodes(mark:StackedAreaMark,rows:readonly (StackedAreaRow|null)[],plot:Rect,x:ScaleMapping,y:ScaleMapping,theme:ThemeTokens,layerIndex:number):readonly SceneNode[]{
  const nodes:SceneNode[]=[];
  for(let seriesIndex=0;seriesIndex<mark.series.length;seriesIndex++){
    const color=mark.color??theme.palette[(layerIndex+seriesIndex)%theme.palette.length]!;
    let up:[number,number][]=[],down:[number,number][]=[],indices:number[]=[],centers:number[]=[],segment=0;
    const flush=()=>{
      if(up.length>1)nodes.push({kind:'path',id:`${mark.id}:area:${seriesIndex}:${segment}`,d:shape(up,down),fill:color,opacity:.68});
      if(centers.length)nodes.push({kind:'point-batch',id:`${mark.id}:pick:${seriesIndex}:${segment}`,xy:new Float32Array(centers),indices:new Uint32Array(indices),radius:2.5,fill:color,opacity:0});
      if(centers.length)segment++;
      up=[];down=[];indices=[];centers=[];
    };
    for(const row of rows){
      if(!row){flush();continue;}
      const bounds=row.bands[seriesIndex]!,px=x.map(row.x),hi=y.map(bounds.high),lo=y.map(bounds.low);
      if(![px,hi,lo].every(Number.isFinite)){flush();continue;}
      up.push([px,hi]);down.push([px,lo]);centers.push(px,(hi+lo)/2);indices.push(row.index);
    }
    flush();
  }
  return nodes;
}

/** Cartesian cell layouts; independent of DOM, Canvas, and other renderer APIs. */
import type {DataView,MarkSpec,Rect,ScaleMapping,SceneNode,ThemeTokens} from '../core/types.js';
import {createColorScale} from './colors.js';

export type HeatmapMark=Extract<MarkSpec,{type:'heatmap'|'matrix'}>;
export function heatmapDomains(mark:HeatmapMark,data:DataView):Readonly<{x:readonly string[];y:readonly string[];values:readonly number[]}>{
  const x:string[]=[],y:string[]=[],values:number[]=[];const xs=new Set<string>(),ys=new Set<string>();
  for(let i=0;i<data.length;i++){
    const a=data.get(i,mark.x),b=data.get(i,mark.y);
    if((typeof a!=='string'&&typeof a!=='number')||(typeof b!=='string'&&typeof b!=='number')||a===''||b===''||!Number.isFinite(Number(a))&&typeof a==='number'||!Number.isFinite(Number(b))&&typeof b==='number')continue;
    const ca=String(a),cb=String(b);
    if(!xs.has(ca)){x.push(ca);xs.add(ca);}
    if(!ys.has(cb)){y.push(cb);ys.add(cb);}
    const n=data.getNumeric(i,mark.value);if(n!==null)values.push(n);
  }
  return {x,y,values};
}
export function heatmapNodes(mark:HeatmapMark,data:DataView,plot:Rect,x:ScaleMapping,y:ScaleMapping,
  theme:ThemeTokens,xDomain:readonly string[],yDomain:readonly string[]):SceneNode[]{
  const gap=mark.cellGap??1;
  if(!Number.isFinite(gap)||gap<0||gap>20)throw new RangeError('cellGap must be in [0,20]');
  if(data.length>250000)throw new RangeError('Heatmap supports at most 250000 input cells per layer');
  const {values}=heatmapDomains(mark,data),scale=createColorScale(values,mark.colors,theme.grid);
  const cellWidth=xDomain.length>1?Math.abs(x.map(xDomain[1]!)-x.map(xDomain[0]!)):xDomain.length?plot.width:0;
  const cellHeight=yDomain.length>1?Math.abs(y.map(yDomain[1]!)-y.map(yDomain[0]!)):yDomain.length?plot.height:0;
  const rects:number[]=[],colors:string[]=[],indices:number[]=[];
  const seen=new Set<string>();
  for(let i=0;i<data.length;i++){
    const xv=data.get(i,mark.x),yv=data.get(i,mark.y);
    if((typeof xv!=='string'&&typeof xv!=='number')||(typeof yv!=='string'&&typeof yv!=='number'))continue;
    const cx=x.map(String(xv)),cy=y.map(String(yv));
    if(!Number.isFinite(cx)||!Number.isFinite(cy))continue;
    const key=JSON.stringify([String(xv),String(yv)]);
    if(seen.has(key))throw new RangeError(`Duplicate heatmap cell at (${String(xv)}, ${String(yv)})`);
    seen.add(key);
    const w=Math.max(0,cellWidth-gap),h=Math.max(0,cellHeight-gap);
    if(w===0||h===0)continue;
    rects.push(cx-cellWidth/2+gap/2,cy-cellHeight/2+gap/2,w,h);
    indices.push(i);colors.push(scale.map(data.getNumeric(i,mark.value)));
  }
  const nodes:SceneNode[]=[{kind:'cell-batch',id:`${mark.id}:cells`,rectangles:new Float32Array(rects),indices:new Uint32Array(indices),colors}];
  if(mark.showColorLegend!==false){
    // Ten discrete swatches outside plot area, never presented as a continuous precision claim.
    const width=Math.min(160,plot.width*.55),step=width/10,ox=plot.x+plot.width-width,oy=Math.max(2,plot.y-19);
    for(let i=0;i<10;i++)nodes.push({kind:'rect',id:`${mark.id}:color-key:${i}`,rect:{x:ox+i*step,y:oy,width:step+.1,height:7},fill:scale.map(scale.domain[0]+(scale.domain[1]-scale.domain[0])*(i+.5)/10)});
    const font=`${Math.max(9,theme.fontSize-2)}px ${theme.fontFamily}`;
    nodes.push({kind:'text',id:`${mark.id}:color-min`,at:{x:ox,y:oy-2},value:Number(scale.domain[0].toPrecision(3)).toString(),fontToken:font,fill:theme.mutedForeground});
    nodes.push({kind:'text',id:`${mark.id}:color-max`,at:{x:ox+width,y:oy-2},value:Number(scale.domain[1].toPrecision(3)).toString(),fontToken:font,fill:theme.mutedForeground,anchor:'end'});
  }
  return nodes;
}

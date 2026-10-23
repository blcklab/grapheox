import {splinePoints,stepPoints,type IndexedPoint} from '../curves/layout.js';
import type { DataView, MarkSpec, Rect, ScaleMapping, SceneNode, ThemeTokens } from '../core/types.js';
function xy(data: DataView, index: number, xKey: string, yKey: string, x: ScaleMapping, y: ScaleMapping): readonly [number,number] | null {
  const xv=data.get(index,xKey), yv=data.getNumeric(index,yKey);
  if (yv===null || xv===null || typeof xv==='boolean') return null;
  const px=x.map(xv), py=y.map(yv);
  return Number.isFinite(px)&&Number.isFinite(py) ? [px,py] : null;
}
function closedPath(points: readonly (readonly [number,number])[], low: readonly (readonly [number,number])[]): string {
  return points.length && low.length ? 'M'+points.map(v=>v.join(',')).join(' L')+' L'+[...low].reverse().map(v=>v.join(',')).join(' L')+' Z' : '';
}
export function buildMark(mark: MarkSpec, data: DataView, plot: Rect, xScale: ScaleMapping, yScale: ScaleMapping, theme: ThemeTokens, index: number): readonly SceneNode[] {
  const color=('color'in mark?mark.color:undefined)??theme.palette[index % theme.palette.length]!;
  if (mark.type.startsWith('plugin:')) throw new Error('Plugin marks are compiled by registered factories');
  const nodes:SceneNode[]=[];
  if (mark.type==='line'||mark.type==='spline'||mark.type==='step-line') {
    let run:IndexedPoint[]=[];let segment=0;
    const flush=()=>{
      if(run.length>=2){
        const processed=mark.type==='spline'?splinePoints(run):mark.type==='step-line'?stepPoints(run,mark.stepPosition??'after'):
          {xy:new Float32Array(run.flatMap(p=>[p.x,p.y])),indices:new Uint32Array(run.map(p=>p.index))};
        nodes.push({kind:'polyline',id:`${mark.id}:run:${segment++}`,xy:processed.xy,indices:processed.indices,stroke:color,lineWidth:2.4});
      }
      run=[];
    };
    for(let i=0;i<data.length;i++){const p=xy(data,i,mark.x,mark.y,xScale,yScale);if(!p){flush();continue;}run.push({x:p[0],y:p[1],index:i});}
    flush();
  } else if(mark.type==='scatter'||mark.type==='bubble') {
    const points:number[]=[],indices:number[]=[],radii:number[]=[];
    const bubble=mark.type==='bubble';
    let largest=0;
    if(bubble)for(let i=0;i<data.length;i++){const v=data.getNumeric(i,mark.size);if(v!==null){if(v<0)throw new RangeError('Bubble size must be nonnegative');largest=Math.max(largest,v);}}
    const minRadius=bubble?(mark.minRadius??3):3.5,maxRadius=bubble?(mark.maxRadius??24):3.5;
    for(let i=0;i<data.length;i++){
      const p=xy(data,i,mark.x,mark.y,xScale,yScale);
      const value=bubble?data.getNumeric(i,mark.size):null;
      if(!p||(bubble&&(value===null||value===0)))continue;
      points.push(...p);indices.push(i);
      if(bubble)radii.push(minRadius+(maxRadius-minRadius)*Math.sqrt(value!/largest));
    }
    if(points.length)nodes.push({kind:'point-batch',id:`${mark.id}:points`,xy:new Float32Array(points),indices:new Uint32Array(indices),radius:bubble?maxRadius:mark.radius??3.5,
      ...(bubble?{radii:new Float32Array(radii)}:{}),...(mark.symbol?{symbol:mark.symbol}:{}),fill:color});
  } else if(mark.type==='bar') {
    const baseline=yScale.map(0);
    const base=Number.isFinite(baseline)?baseline:plot.y+plot.height;
    const bw=Math.min(32, plot.width/Math.max(1,data.length)*0.7);
    for(let i=0;i<data.length;i++) {
      const p=xy(data,i,mark.x,mark.y,xScale,yScale); if(!p)continue;
      nodes.push({kind:'rect',id:`${mark.id}:bar:${i}`,rect:{x:p[0]-bw/2,y:Math.min(p[1],base),width:bw,height:Math.abs(p[1]-base)},fill:color});
    }
  } else if(mark.type==='area') {
    const baseline=yScale.map(0), base=Number.isFinite(baseline)?baseline:plot.y+plot.height;
    let upper:[number,number][]=[]; let segment=0;
    const flush=()=>{if(upper.length>=2)nodes.push({kind:'path',id:`${mark.id}:area:${segment++}`,d:closedPath(upper,upper.map(p=>[p[0],base])),fill:color,opacity:0.19});upper=[];};
    for(let i=0;i<data.length;i++){const p=xy(data,i,mark.x,mark.y,xScale,yScale);if(!p){flush();continue;}upper.push([p[0],p[1]]);}flush();
  } else if(mark.type==='errorbar') {
    const pointValues:number[]=[],indices:number[]=[];
    for(let i=0;i<data.length;i++) {
      const center=data.getNumeric(i,mark.y),low=data.getNumeric(i,mark.low),high=data.getNumeric(i,mark.high);
      if(center===null||low===null||high===null)continue;
      if(low>center||center>high)throw new RangeError(`Invalid errorbar interval at row ${i} (${mark.id}): expected low <= y <= high`);
      const xValue=data.get(i,mark.x);
      if(typeof xValue!=='string'&&typeof xValue!=='number')continue;
      const cx=xScale.map(xValue),cy=yScale.map(center),bottom=yScale.map(low),top=yScale.map(high);
      if(![cx,cy,bottom,top].every(Number.isFinite))continue;
      const cap=5.5;
      nodes.push({kind:'path',id:`${mark.id}:error:${i}`,d:`M${cx},${top} L${cx},${bottom} M${cx-cap},${top} L${cx+cap},${top} M${cx-cap},${bottom} L${cx+cap},${bottom}`,stroke:color});
      pointValues.push(cx,cy);indices.push(i);
    }
    if(pointValues.length)nodes.push({kind:'point-batch',id:`${mark.id}:centers`,xy:new Float32Array(pointValues),indices:new Uint32Array(indices),radius:3,fill:color});
  } else if(mark.type==='boxplot') {
    const boxWidth=Math.max(4,Math.min(32,plot.width/Math.max(1,data.length)*.52));
    for(let i=0;i<data.length;i++){
      const q1=data.getNumeric(i,mark.q1),q3=data.getNumeric(i,mark.q3),med=data.getNumeric(i,mark.median);
      const low=data.getNumeric(i,mark.whiskerLow),high=data.getNumeric(i,mark.whiskerHigh),xv=data.get(i,mark.x);
      if([q1,q3,med,low,high].some(v=>v===null)||!(typeof xv==='number'||typeof xv==='string'))continue;
      const [a,b,c,d,e]=[low!,q1!,med!,q3!,high!];
      if(!(a<=b&&b<=c&&c<=d&&d<=e))throw new RangeError(`Invalid boxplot quantiles at row ${i} (${mark.id})`);
      const cx=xScale.map(xv),yLow=yScale.map(a),yQ1=yScale.map(b),yMid=yScale.map(c),yQ3=yScale.map(d),yHigh=yScale.map(e);
      if(![cx,yLow,yQ1,yMid,yQ3,yHigh].every(Number.isFinite))continue;
      nodes.push({kind:'rect',id:`${mark.id}:box:${i}`,rect:{x:cx-boxWidth/2,y:Math.min(yQ1,yQ3),width:boxWidth,height:Math.abs(yQ1-yQ3)},fill:color,opacity:.2,stroke:color});
      nodes.push({kind:'path',id:`${mark.id}:whiskers:${i}`,d:`M${cx},${yHigh} L${cx},${yQ3} M${cx},${yQ1} L${cx},${yLow} M${cx-boxWidth*.35},${yHigh} L${cx+boxWidth*.35},${yHigh} M${cx-boxWidth*.35},${yLow} L${cx+boxWidth*.35},${yLow} M${cx-boxWidth/2},${yMid} L${cx+boxWidth/2},${yMid}`,stroke:color});
    }
  } else if(mark.type==='band') {
    let upper:[number,number][]=[], lower:[number,number][]=[];let segment=0;
    const flush=()=>{if(upper.length>=2)nodes.push({kind:'path',id:`${mark.id}:band:${segment++}`,d:closedPath(upper,lower),fill:color,opacity:0.22});upper=[];lower=[];};
    for(let i=0;i<data.length;i++) {
      const hi=xy(data,i,mark.x,mark.y1,xScale,yScale),lo=xy(data,i,mark.x,mark.y0,xScale,yScale);
      if(!hi||!lo){flush();continue;}
      upper.push([hi[0],hi[1]]);lower.push([lo[0],lo[1]]);
    } flush();
  }
  return nodes;
}

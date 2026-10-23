/** Renderer-neutral M8.3 geometry for interpolated and step lines. */
import type {StepPosition} from '../core/types.js';
export type IndexedPoint = Readonly<{x:number;y:number;index:number}>;
export type CurveGeometry = Readonly<{xy:Float32Array;indices:Uint32Array}>;
const geometry=(list:readonly IndexedPoint[]):CurveGeometry=>({
  xy:new Float32Array(list.flatMap(p=>[p.x,p.y])),indices:new Uint32Array(list.map(p=>p.index))
});
/** Step positions refer to the direction in input data order. No input sorting. */
export function stepPoints(points:readonly IndexedPoint[],position:StepPosition='after'):CurveGeometry{
  if(!['before','after','middle'].includes(position))throw new TypeError('Unsupported step position');
  const out:IndexedPoint[]=[];
  for(let i=0;i<points.length;i++){
    const curr=points[i]!;
    if(i){
      const prev=points[i-1]!;
      if(position==='after')out.push({x:curr.x,y:prev.y,index:prev.index});
      else if(position==='before')out.push({x:prev.x,y:curr.y,index:curr.index});
      else {const mid=(curr.x+prev.x)/2;
        out.push({x:mid,y:prev.y,index:prev.index},{x:mid,y:curr.y,index:curr.index});
      }
    }
    out.push(curr);
  }
  return geometry(out);
}
/** Monotonicity-preserving cubic Hermite interpolation (PCHIP-style slopes).
 * x must be strictly monotonic within a contiguous run; otherwise return original
 * straight segments rather than generating looping or numerically unstable curves.
 * Internal display samples are assigned the nearest original datum index.
 */
export function splinePoints(points:readonly IndexedPoint[]):CurveGeometry{
  if(points.length<3)return geometry(points);
  const dx:number[]=[],slope:number[]=[];
  let sign=0;
  for(let i=1;i<points.length;i++){
    const h=points[i]!.x-points[i-1]!.x;
    if(!Number.isFinite(h)||Math.abs(h)<1e-9||sign&&Math.sign(h)!==sign)return geometry(points);
    sign=Math.sign(h);dx.push(h);slope.push((points[i]!.y-points[i-1]!.y)/h);
  }
  const m=points.map((_,i)=>{
    if(i===0)return slope[0]!;
    if(i===points.length-1)return slope.at(-1)!;
    const a=slope[i-1]!,b=slope[i]!;
    if(!Number.isFinite(a)||!Number.isFinite(b)||a*b<=0)return 0;
    const h0=Math.abs(dx[i-1]!),h1=Math.abs(dx[i]!);
    const w0=2*h1+h0,w1=h1+2*h0;
    return (w0+w1)/(w0/a+w1/b);
  });
  const steps=points.length>7000?2:points.length>1500?4:8;
  const result:IndexedPoint[]=[points[0]!];
  for(let i=0;i<points.length-1;i++){
    const a=points[i]!,b=points[i+1]!,h=dx[i]!;
    for(let j=1;j<=steps;j++){
      if(j===steps){result.push(b);continue;}
      const t=j/steps,t2=t*t,t3=t2*t;
      const y=(2*t3-3*t2+1)*a.y+(t3-2*t2+t)*h*m[i]!+(-2*t3+3*t2)*b.y+(t3-t2)*h*m[i+1]!;
      result.push({x:a.x+h*t,y,index:t<.5?a.index:b.index});
    }
  }
  return geometry(result);
}

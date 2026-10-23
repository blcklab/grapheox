/** M9: deterministic numerical utilities. No DOM, renderer, framework or hidden random state. */
export type NumericSample = ArrayLike<number>;
export interface DensityPoint {readonly x:number;readonly density:number}
export interface CDFPoint {readonly x:number;readonly probability:number;readonly count:number}
export interface QQPoint {readonly theoretical:number;readonly observed:number;readonly index:number}
export interface DensityOptions {
  /** Gaussian kernel bandwidth; defaults to robust Silverman rule. */
  readonly bandwidth?:number;
  /** Number of evenly spaced estimates, inclusive of endpoints, 16..512. */
  readonly points?:number;
  readonly domain?:readonly [number,number];
}
function numbers(sample:NumericSample):number[]{
  const out=Array.from(sample);
  if(!out.length)throw new RangeError('Statistical sample must be nonempty');
  if(out.some(v=>!Number.isFinite(v)))throw new RangeError('Statistical observations must be finite');
  return out;
}
function quantileSorted(s:readonly number[],p:number):number{
  const i=(s.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);
  return s[lo]!+(s[hi]!-s[lo]!)*(i-lo);
}
/** Robust Silverman reference bandwidth. Degenerate samples use a finite fallback. */
export function silvermanBandwidth(sample:NumericSample):number{
  const s=numbers(sample).sort((a,b)=>a-b),n=s.length;
  const avg=s.reduce((a,b)=>a+b/n,0);
  const variance=n>1?s.reduce((a,b)=>a+((b-avg)/Math.sqrt(n-1))**2,0):0;
  const std=Math.sqrt(variance),iqr=quantileSorted(s,.75)-quantileSorted(s,.25);
  const candidates=[std,iqr/1.349].filter(v=>v>0&&Number.isFinite(v));
  const robust=candidates.length?Math.min(...candidates):Math.max(Math.abs(s[0]!),1)*.1;
  const h=.9*robust*n**(-.2);
  if(!(h>0)&&Number.isFinite(h))throw new RangeError('Unable to calculate bandwidth');
  if(!Number.isFinite(h)||h<=0)throw new RangeError('Bandwidth overflow');
  return h;
}
/** Normalized Gaussian KDE in data units; integral approaches 1 over the real line. */
export function kernelDensity(sample:NumericSample,options:DensityOptions={}):readonly DensityPoint[]{
  const values=numbers(sample),h=options.bandwidth??silvermanBandwidth(values),steps=options.points??96;
  if(!Number.isFinite(h)||h<=0)throw new RangeError('KDE bandwidth must be finite and positive');
  if(!Number.isInteger(steps)||steps<16||steps>512)throw new RangeError('KDE points must be an integer in [16,512]');
  let low=Infinity,high=-Infinity;
  for(const v of values){low=Math.min(low,v);high=Math.max(high,v);}
  let a=options.domain?.[0]??(low-3*h),b=options.domain?.[1]??(high+3*h);
  if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b)throw new RangeError('KDE domain must be ascending and finite');
  const result:DensityPoint[]=[];
  const norm=1/(values.length*h*Math.sqrt(2*Math.PI));
  for(let i=0;i<steps;i++){
    const x=i===steps-1?b:a+(b-a)*i/(steps-1);
    let sum=0;
    for(const v of values){const z=(x-v)/h;sum+=Math.exp(-.5*z*z);}
    const density=sum*norm;
    if(!Number.isFinite(density))throw new RangeError('KDE density overflow');
    result.push(Object.freeze({x,density}));
  }
  return Object.freeze(result);
}
/** Collapses tied values, producing an exact empirical CDF with inclusive P(X <= x). */
export function empiricalCDF(sample:NumericSample):readonly CDFPoint[]{
  const s=numbers(sample).sort((a,b)=>a-b),result:CDFPoint[]=[];
  for(let i=0;i<s.length;){let j=i+1;while(j<s.length&&s[j]===s[i])j++;
    result.push(Object.freeze({x:s[i]!,probability:j/s.length,count:j-i}));i=j;
  }
  return Object.freeze(result);
}
/** Peter Acklam inverse CDF approximation for standard normal, error typically < 2e-7. */
export function normalQuantile(p:number):number{
  if(!(p>0&&p<1)||!Number.isFinite(p))throw new RangeError('Normal quantile probability must be strictly between 0 and 1');
  const a=[-39.69683028665376,220.9460984245205,-275.9285104469687,138.357751867269,-30.66479806614716,2.506628277459239];
  const b=[-54.47609879822406,161.5858368580409,-155.6989798598866,66.80131188771972,-13.28068155288572];
  const c=[-.007784894002430293,-.3223964580411365,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783];
  const d=[.007784695709041462,.3224671290700398,2.445134137142996,3.754408661907416];
  const tail=.02425;
  if(p<tail||p>1-tail){const q=Math.sqrt(-2*Math.log(p<tail?p:1-p));
    const z=(((((c[0]!*q+c[1]!)*q+c[2]!)*q+c[3]!)*q+c[4]!)*q+c[5]!)/((((d[0]!*q+d[1]!)*q+d[2]!)*q+d[3]!)*q+1);
    return p<tail?z:-z;
  }
  const q=p-.5,r=q*q;
  return (((((a[0]!*r+a[1]!)*r+a[2]!)*r+a[3]!)*r+a[4]!)*r+a[5]!)*q/(((((b[0]!*r+b[1]!)*r+b[2]!)*r+b[3]!)*r+b[4]!)*r+1);
}
/** Normal Q-Q with plotting positions (i + 0.5)/n; stable for all finite samples. */
export function normalQQ(sample:NumericSample):readonly QQPoint[]{
  const values=numbers(sample).map((value,index)=>({value,index})).sort((a,b)=>a.value-b.value||a.index-b.index);
  return Object.freeze(values.map(({value,index},i)=>Object.freeze({theoretical:normalQuantile((i+.5)/values.length),observed:value,index})));
}

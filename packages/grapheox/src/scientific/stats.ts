/** Pure, DOM-free scientific utilities. No chart engine or renderer dependency. */
export interface DescriptiveStatistics {
  readonly count:number;readonly min:number;readonly max:number;readonly mean:number;
  /** Sample variance (Bessel corrected); null when count < 2. */
  readonly variance:number|null;readonly standardDeviation:number|null;
}
function sample(values:ArrayLike<number>):number[]{
  const result=Array.from(values);
  if(!result.length)throw new RangeError('Scientific sample must be nonempty');
  for(const [i,value] of result.entries())if(!Number.isFinite(value))throw new RangeError(`Nonfinite sample value at index ${i}`);
  return result;
}
function sorted(values:ArrayLike<number>):number[]{return sample(values).sort((a,b)=>a-b);}
function quantileOfSorted(s:readonly number[],p:number):number{
  const index=(s.length-1)*p,lo=Math.floor(index),hi=Math.ceil(index);
  return s[lo]!+(s[hi]!-s[lo]!)*(index-lo);
}
/** Hyndman–Fan type 7 quantiles (the common linear interpolation convention). */
export function quantile(values:ArrayLike<number>,p:number):number{
  if(!Number.isFinite(p)||p<0||p>1)throw new RangeError('Quantile p must be in [0,1]');
  return quantileOfSorted(sorted(values),p);
}
export function describe(values:ArrayLike<number>):DescriptiveStatistics{
  const items=sample(values);let mean=0,m2=0,lowest=Infinity,highest=-Infinity;
  for(const [i,x] of items.entries()){
    const count=i+1,delta=x-mean;mean+=delta/count;m2+=delta*(x-mean);
    lowest=Math.min(lowest,x);highest=Math.max(highest,x);
  }
  const variance=items.length>=2?m2/(items.length-1):null;
  if(!Number.isFinite(mean)||(variance!==null&&!Number.isFinite(variance)))throw new RangeError('Scientific moments overflowed');
  return Object.freeze({count:items.length,min:lowest,max:highest,mean,
    variance,standardDeviation:variance===null?null:Math.sqrt(Math.max(0,variance))});
}
export interface BoxStatistics {
  readonly count:number;readonly q1:number;readonly median:number;readonly q3:number;
  readonly whiskerLow:number;readonly whiskerHigh:number;readonly outliers:readonly number[];
}
export interface BoxOptions {readonly whiskers?:'tukey'|'minmax';readonly iqrFactor?:number}
/** Tukey whiskers: nearest *observations* within Q1/Q3 ± 1.5 IQR, not the fences. */
export function boxStatistics(values:ArrayLike<number>,options:BoxOptions={}):BoxStatistics{
  const s=sorted(values),q1=quantileOfSorted(s,.25),median=quantileOfSorted(s,.5),q3=quantileOfSorted(s,.75);
  const factor=options.iqrFactor??1.5;
  if(!Number.isFinite(factor)||factor<0)throw new RangeError('IQR multiplier must be finite and nonnegative');
  if(options.whiskers!==undefined&&!['tukey','minmax'].includes(options.whiskers))throw new TypeError('Unknown whisker method');
  if(options.whiskers==='minmax')return Object.freeze({count:s.length,q1,median,q3,whiskerLow:s[0]!,whiskerHigh:s[s.length-1]!,outliers:Object.freeze([])});
  const low=q1-factor*(q3-q1),high=q3+factor*(q3-q1);
  const included=s.filter(v=>v>=low&&v<=high);
  if(!included.length)throw new RangeError('No observations within whisker fences');
  return Object.freeze({count:s.length,q1,median,q3,whiskerLow:included[0]!,whiskerHigh:included[included.length-1]!,outliers:Object.freeze(s.filter(v=>v<low||v>high))});
}
export interface HistogramBin {readonly x0:number;readonly x1:number;readonly x:number;readonly count:number;readonly density:number}
export interface HistogramOptions {readonly bins?:number|readonly number[];readonly domain?:readonly [number,number]}
/** Half-open bins [left,right), with the final bin right-inclusive. Values outside the domain are excluded. */
export function histogram(values:ArrayLike<number>,options:HistogramOptions={}):readonly HistogramBin[]{
  const s=sample(values),requested=options.bins??10;
  let edges:number[];
  if(typeof requested==='number'){
    if(!Number.isSafeInteger(requested)||requested<1||requested>10000)throw new RangeError('Bin count must be an integer in [1,10000]');
    let observedMin=Infinity,observedMax=-Infinity;for(const v of s){observedMin=Math.min(observedMin,v);observedMax=Math.max(observedMax,v);}
    const extent=options.domain??[observedMin,observedMax];
    let [min,max]=extent;
    if(!Number.isFinite(min)||!Number.isFinite(max)||min>max)throw new RangeError('Histogram domain must be finite and ascending');
    if(min===max){const margin=Math.abs(min)*.05||.5;min-=margin;max+=margin;}
    const step=(max-min)/requested;
    if(!Number.isFinite(step)||step<=0)throw new RangeError('Invalid histogram domain width');
    edges=Array.from({length:requested+1},(_,i)=>i===requested?max:min+i*step);
  } else {
    edges=Array.from(requested);
    if(edges.length<2||edges.length>10001||edges.some((v,i)=>!Number.isFinite(v)||(i>0&&v<=edges[i-1]!)))throw new RangeError('Histogram edges must be finite and strictly increasing');
    if(options.domain!==undefined)throw new TypeError('Use either explicit bin edges or domain, not both');
  }
  const counts=new Array<number>(edges.length-1).fill(0);
  const lo=edges[0]!,hi=edges[edges.length-1]!;
  let included=0;
  for(const value of s){
    if(value<lo||value>hi)continue;
    let left=0,right=edges.length-1;
    while(left+1<right){const mid=Math.floor((left+right)/2);if(value<edges[mid]!)right=mid;else left=mid;}
    counts[Math.min(left,counts.length-1)]!++;included++;
  }
  return Object.freeze(counts.map((count,i)=>{
    const x0=edges[i]!,x1=edges[i+1]!,density=included?count/(included*(x1-x0)):0;
    return Object.freeze({x0,x1,x:(x0+x1)/2,count,density});
  }));
}
export interface XY {readonly x:number;readonly y:number}
export interface RegressionFit {readonly slope:number;readonly intercept:number;readonly rSquared:number;readonly count:number;predict(x:number):number}
/** Unweighted ordinary least squares with centered sums; no assumption of independent errors is made by the fit itself. */
export function linearRegression(points:readonly XY[]):RegressionFit{
  if(points.length<2)throw new RangeError('Regression requires at least two observations');
  let meanX=0,meanY=0,sxx=0,syy=0,sxy=0;
  for(const [i,p] of points.entries()){
    if(!Number.isFinite(p.x)||!Number.isFinite(p.y))throw new RangeError(`Nonfinite regression point ${i}`);
    const n=i+1,dx=p.x-meanX,dy=p.y-meanY;
    meanX+=dx/n;meanY+=dy/n;
    sxx+=dx*(p.x-meanX);syy+=dy*(p.y-meanY);sxy+=dx*(p.y-meanY);
  }
  if(!(sxx>0)||!Number.isFinite(sxx))throw new RangeError('Regression requires distinct, finite x values');
  const slope=sxy/sxx,intercept=meanY-slope*meanX;
  // R² is undefined for constant y; report 1 for a perfect constant fit and 0 otherwise.
  const rSquared=syy===0?1:Math.max(0,Math.min(1,sxy*sxy/(sxx*syy)));
  if(![slope,intercept,rSquared].every(Number.isFinite))throw new RangeError('Regression coefficients overflowed');
  return Object.freeze({slope,intercept,rSquared,count:points.length,predict(x:number){if(!Number.isFinite(x))throw new RangeError('Prediction x must be finite');return intercept+slope*x;}});
}
/** Two endpoints are sufficient to render the fitted straight line in a line layer. */
export function regressionLine(points:readonly XY[]):readonly XY[]{
  const fit=linearRegression(points);let low=Infinity,high=-Infinity;for(const p of points){low=Math.min(low,p.x);high=Math.max(high,p.x);}
  return Object.freeze([Object.freeze({x:low,y:fit.predict(low)}),Object.freeze({x:high,y:fit.predict(high)})]);
}

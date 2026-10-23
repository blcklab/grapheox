import type {ScaleMapping,ScaleSpec} from '../core/types.js';
export type Tick=Readonly<{value:number|string;label:string;position:number}>;
const trim=(value:number):string=>{
  if(!Number.isFinite(value))return String(value);
  if(value===0)return '0';
  const abs=Math.abs(value);
  if(abs>=1e7||abs<1e-4)return value.toExponential(2).replace(/\.?0+e/,'e');
  return Number(value.toPrecision(6)).toLocaleString('en-US',{maximumFractionDigits:7});
};
const niceStep=(range:number,wanted:number):number=>{
  const raw=Math.abs(range)/Math.max(1,wanted),mag=Math.pow(10,Math.floor(Math.log10(raw||1)));
  const fraction=raw/mag;
  return (fraction<=1.5?1:fraction<=2.25?2:fraction<=3.5?2.5:fraction<=7.5?5:10)*mag;
};
function numericDomain(spec:ScaleSpec,values:readonly (string|number)[]):readonly [number,number]{
  if('domain'in spec&&spec.domain&&spec.type!=='band')return spec.domain as readonly [number,number];
  let min=Infinity,max=-Infinity;for(const v of values){if(typeof v==='number'&&Number.isFinite(v)&&(spec.type!=='log'||v>0)){min=Math.min(min,v);max=Math.max(max,v);}}
  return min===Infinity?[0,1]:[min,max];
}
/** Deterministic, renderer-independent axis labels and tick positions. */
export function axisTicks(spec:ScaleSpec,values:readonly (string|number)[],scale:ScaleMapping,pixels:number,maxTicks=6):readonly Tick[]{
  const desired=Math.max(2,Math.min(maxTicks,Math.floor(Math.max(0,pixels)/65)+1));
  if(spec.type==='band'){
    const domain=spec.domain??Array.from(new Set(values.map(String)));
    const stride=Math.max(1,Math.ceil(domain.length/desired));
    return domain.flatMap((value,i)=>{
      if(i%stride!==0&&i!==domain.length-1)return [];
      const p=scale.map(value);return Number.isFinite(p)?[{value,label:value,position:p}]:[];
    });
  }
  if(spec.type.startsWith('plugin:'))return [];
  const [start,end]=numericDomain(spec,values),lo=Math.min(start,end),hi=Math.max(start,end);
  let nums:number[]=[];
  if(spec.type==='log'){
    const base=spec.base??10;
    if(lo<=0||base<=1)return [];
    const first=Math.ceil(Math.log(lo)/Math.log(base)-1e-9),last=Math.floor(Math.log(hi)/Math.log(base)+1e-9);
    for(let power=first;power<=last&&nums.length<100;power++)nums.push(Math.pow(base,power));
    if(nums.length>desired)nums=nums.filter((_,i)=>i%Math.ceil(nums.length/desired)===0);
    if(!nums.length)nums=[lo,hi];
  }else{
    const width=(hi-lo)||Math.max(1,Math.abs(lo)*0.02);
    const step=niceStep(width,desired-1);
    const first=Math.ceil(lo/step-1e-9);
    for(let i=0;i<100&&((first+i)*step)<=hi+Math.abs(step)*1e-9;i++)nums.push((first+i)*step);
    if(!nums.length)nums=lo===hi?[lo]:[lo,hi];
  }
  return nums.map(value=>{
    const position=scale.map(value);
    const span=Math.abs(hi-lo);
    const date=spec.type==='time'?new Date(value):null;
    const iso=date&&Number.isFinite(date.getTime())?date.toISOString():null;
    const label=iso?(span<60_000?iso.slice(11,23):span<86_400_000?iso.slice(11,16):span<31_536_000_000?iso.slice(5,10):iso.slice(0,10)):trim(value);
    return {value,label,position};
  }).filter(t=>Number.isFinite(t.position));
}

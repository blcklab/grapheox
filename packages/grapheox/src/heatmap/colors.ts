/** Headless, renderer-neutral color interpolation for numerical heatmaps. */
import type {HeatColorScale} from '../core/types.js';

const palettes = {
  viridis:['#440154','#414487','#2a788e','#22a884','#7ad151','#fde725'],
  magma:['#000004','#3b0f70','#8c2981','#de4968','#fe9f6d','#fcfdbf'],
  blue:['#edf5ff','#a9d6f5','#569bd1','#2873b3','#123c79'],
  diverging:['#2364a4','#78b5d4','#f4f5f6','#f3a47f','#a93049'],
  gray:['#f2f3f4','#30343b']
} as const;
const hex=/^#[\da-fA-F]{6}$/;
const decode=(s:string):readonly [number,number,number]=>[parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];
const encode=(n:number)=>Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0');
export interface ColorScale {readonly domain:readonly [number,number]; readonly stops:readonly string[];map(value:number|null):string;}
/** Values are interpolated in sRGB for predictable SVG/Canvas parity. No perceptual-uniformity claim. */
export function createColorScale(values:readonly number[],options:HeatColorScale={},fallback='#8e99aa'):ColorScale {
  const name=options.palette??'viridis';
  const stops=typeof name==='string'?palettes[name]:name;
  if(!Array.isArray(stops)||stops.length<2||stops.length>32||stops.some(s=>typeof s!=='string'||!hex.test(s)))
    throw new TypeError('Color palette must have 2–32 six-digit hexadecimal colors');
  const missing=options.missingColor??fallback;
  if(!hex.test(missing))throw new TypeError('missingColor must be a six-digit hexadecimal color');
  let minimum=Infinity,maximum=-Infinity;
  for(const value of values)if(Number.isFinite(value)){minimum=Math.min(minimum,value);maximum=Math.max(maximum,value);}
  const domain=options.domain??(minimum===Infinity?[0,1] as const:[minimum,maximum] as const);
  if(domain.length!==2||!domain.every(Number.isFinite)||domain[0]>domain[1])throw new RangeError('Invalid heatmap color domain');
  const center=options.center;
  if(center!==undefined&&(!Number.isFinite(center)||center<domain[0]||center>domain[1]))throw new RangeError('center must lie within the color domain');
  const rgb=(stops as readonly string[]).map(decode);
  const normalized=(value:number):number=>{
    if(domain[0]===domain[1])return 0.5;
    if(center!==undefined){
      if(value<center)return center===domain[0]?0.5:0.5*Math.max(0,(value-domain[0])/(center-domain[0]));
      return center===domain[1]?0.5:0.5+0.5*Math.min(1,(value-center)/(domain[1]-center));
    }
    return Math.min(1,Math.max(0,(value-domain[0])/(domain[1]-domain[0])));
  };
  return Object.freeze({domain:Object.freeze([...domain] as [number,number]),stops:Object.freeze([...stops]),map(value:number|null){
    if(value===null||!Number.isFinite(value))return missing;
    const p=normalized(value)*(rgb.length-1),lo=Math.min(rgb.length-2,Math.floor(p)),t=p-lo;
    const a=rgb[lo]!,b=rgb[lo+1]!;
    return '#'+encode(a[0]+(b[0]-a[0])*t)+encode(a[1]+(b[1]-a[1])*t)+encode(a[2]+(b[2]-a[2])*t);
  }});
}

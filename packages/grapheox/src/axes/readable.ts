import type {Tick} from './ticks.js';
import type {TextMeasurer} from '../core/types.js';
/** Cull labels on narrow views without altering scientific coordinates or grid geometry. */
export function readableTicks(ticks:readonly Tick[],axis:'x'|'y',font:string,measure:TextMeasurer,padding=6):readonly Tick[]{
  const sorted=[...ticks].sort((a,b)=>a.position-b.position);
  const result:Tick[]=[];let priorEnd=-Infinity;
  for(const tick of sorted){
    const metrics=measure(tick.label,font);
    const span=axis==='x'?metrics.width:metrics.ascent+metrics.descent;
    if(!Number.isFinite(span)||span<0)throw new RangeError('Invalid text metrics for tick');
    const start=tick.position-span/2,end=tick.position+span/2;
    if(start<priorEnd+padding)continue;
    priorEnd=end;result.push(tick);
  }
  return result;
}

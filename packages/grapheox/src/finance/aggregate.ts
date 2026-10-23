/** Deterministic time-bucket OHLC aggregation. No timezone guessing or sorting mutation. */
export interface PriceTick {readonly time:number;readonly price:number;readonly volume?:number}
export interface OHLCBar {readonly time:number;readonly open:number;readonly high:number;readonly low:number;readonly close:number;readonly volume:number}
export function aggregateOHLC(ticks:readonly PriceTick[],intervalMs:number):readonly OHLCBar[]{
  if(!Number.isSafeInteger(intervalMs)||intervalMs<1)throw new RangeError('intervalMs must be a positive integer');
  const bars=new Map<number,{time:number;open:number;high:number;low:number;close:number;volume:number}>();
  let previous=-Infinity;
  for(const tick of ticks){
    if(!Number.isFinite(tick.time)||!Number.isFinite(tick.price)||!Number.isFinite(tick.volume??0)||(tick.volume??0)<0)throw new TypeError('Invalid financial tick');
    if(tick.time<previous)throw new RangeError('Ticks must be ordered by timestamp');previous=tick.time;
    const time=Math.floor(tick.time/intervalMs)*intervalMs;
    let bar=bars.get(time);if(!bar){bar={time,open:tick.price,high:tick.price,low:tick.price,close:tick.price,volume:0};bars.set(time,bar);}
    bar.high=Math.max(bar.high,tick.price);bar.low=Math.min(bar.low,tick.price);
    bar.close=tick.price;bar.volume+=tick.volume??0;
  }
  return Object.freeze([...bars.values()].map(b=>Object.freeze({...b})));
}

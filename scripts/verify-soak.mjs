/** Deterministic bounded-retention soak, not a substitute for browser memory profiling. */
import assert from 'node:assert/strict';
import {StreamBuffer} from '../packages/grapheox/dist/streaming/index.js';

const size=2048,total=500_000,chunk=500;
const buffer=new StreamBuffer({maxPoints:size,timeField:'time',windowMs:100_000});
const since=performance.now();
for(let start=0;start<total;start+=chunk){
  const rows=Array.from({length:chunk},(_,index)=>({time:start+index,value:(start+index)%29}));
  buffer.appendBatch(rows);
  assert.ok(buffer.length<=size);
}
assert.equal(buffer.length,size);
assert.equal(buffer.get(0,'time'),total-size);
assert.equal(buffer.get(size-1,'time'),total-1);
assert.equal(buffer.stats.accepted,total);
assert.equal(buffer.stats.evicted,total-size);
if(typeof global.gc==='function')global.gc();
const memory=process.memoryUsage();
console.log(`M7 soak: ${total.toLocaleString()} samples, retained ${buffer.length}; ${(performance.now()-since).toFixed(1)}ms CPU time; heap used ${(memory.heapUsed/1048576).toFixed(1)} MiB. Not a browser-FPS measurement.`);

import {performance} from 'node:perf_hooks';
import {StreamBuffer} from '../packages/grapheox/dist/streaming/index.js';
import {createEngine,simpleSpec} from '../packages/grapheox/dist/core/index.js';
const measure=t=>({width:t.length*7,ascent:10,descent:3});
for(const maxPoints of [1000,10000,50000]){
  const b=new StreamBuffer({maxPoints});
  const rows=Array.from({length:200_000},(_,i)=>({time:i,value:Math.sin(i*.015)}));
  const started=performance.now();
  for(let i=0;i<rows.length;i+=250)b.appendBatch(rows.slice(i,i+250));
  const ingest=performance.now()-started;
  const engine=createEngine();
  const t=performance.now();
  const model=engine.compileViews(simpleSpec('line','time','value'),{main:b},{size:{width:800,height:400,dpr:1},measureText:measure});
  const compile=performance.now()-t;
  console.log(JSON.stringify({maxPoints,ingested:rows.length,retained:b.length,evicted:b.stats.evicted,ingestMs:+ingest.toFixed(2),headlessCompileMs:+compile.toFixed(2),frameRevision:model.frame.revision}));
  engine.dispose();
}
console.log('These are Node CPU baselines, NOT browser FPS or guaranteed throughput.');

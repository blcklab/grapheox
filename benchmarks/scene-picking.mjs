/** Deterministic inputs; numbers are observational, not automatic performance guarantees. */
import {performance} from 'node:perf_hooks';
import {createEngine,simpleSpec} from '../packages/grapheox/dist/core/index.js';
import {createPickIndex} from '../packages/grapheox/dist/renderers/picking.js';
import {renderSvgToString} from '../packages/grapheox/dist/renderers/svg.js';

const measure=text=>({width:text.length*7,ascent:9,descent:3});
const results=[];
for(const count of [1000,10000,50000]){
  const rows=Array.from({length:count},(_,i)=>({x:i,y:100+30*Math.sin(i/39)+Math.cos(i/13)}));
  const engine=createEngine(),t0=performance.now();
  const frame=engine.compile(simpleSpec('scatter','x','y','dark'),{main:rows},{size:{width:960,height:540,dpr:1},measureText:measure}).frame;
  const compiled=performance.now(),index=createPickIndex(frame),indexed=performance.now();
  const probes=Array.from({length:1000},(_,i)=>({x:(i*17)%960,y:(i*23)%540}));
  let found=0;
  for(const p of probes)if(index.hitTest(p))found++;
  const queried=performance.now();
  const record={points:count,sceneCompileMs:+(compiled-t0).toFixed(2),pickIndexMs:+(indexed-compiled).toFixed(2),thousandQueriesMs:+(queried-indexed).toFixed(2),found};
  if(count<=10000){const svgStart=performance.now();renderSvgToString(frame);record.svgSerializeMs=+(performance.now()-svgStart).toFixed(2);}
  results.push(record);engine.dispose();
}
console.table(results);
console.log('Environment:',process.version,process.platform,process.arch);
console.log('NOT an FPS test or a fair cross-library comparison. Browser/GPU tests remain separate.');

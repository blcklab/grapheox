import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine,simpleSpec} from '../dist/core/index.js';
import {StreamBuffer,createFrameBatcher} from '../dist/streaming/index.js';

const samples=(...values)=>values.map((v,i)=>({time:i,value:v}));
const options={maxPoints:3};

test('bounded ring retains newest records with stable index semantics',()=>{
  const b=StreamBuffer.fromInput(samples(1,2,3,4),options);
  assert.deepEqual(b.stats,{length:3,accepted:4,evicted:1,latestTime:null});
  assert.deepEqual([0,1,2].map(i=>b.get(i,'value')),[2,3,4]);
  assert.deepEqual(b.append({time:4,value:5}),{appended:1,evicted:1,length:3});
  assert.deepEqual([0,1,2].map(i=>b.get(i,'value')),[3,4,5]);
  assert.throws(()=>b.get(3,'value'),/bounds/);
});

test('owned ring never aliases mutable input data',()=>{
  const sample={time:0,value:2}; const b=StreamBuffer.fromInput([sample],options);
  sample.value=800;assert.equal(b.get(0,'value'),2);
  const item={time:1,value:3};b.append(item);item.value=90;assert.equal(b.get(1,'value'),3);
});

test('typed column initialization preserves values with bounded capacity',()=>{
  const b=StreamBuffer.fromInput({kind:'columns',columns:{time:new Float64Array([1,2,3,4]),value:new Float32Array([3,4,5,6])},length:4},{maxPoints:2});
  assert.equal(b.length,2);assert.equal(b.get(0,'time'),3);assert.equal(b.getNumeric(1,'value'),6);
});

test('time windows evict records older than latest accepted timestamp, with inclusive boundary',()=>{
  const b=new StreamBuffer({maxPoints:10,timeField:'at',windowMs:100});
  b.appendBatch([{at:100,value:1},{at:180,value:2},{at:200,value:3}]);
  assert.equal(b.length,3);
  b.append({at:201,value:4});
  assert.deepEqual([0,1,2].map(i=>b.get(i,'at')),[180,200,201]);
  assert.equal(b.stats.latestTime,201);
});

test('batch timestamp and data validation is transactional',()=>{
  const b=new StreamBuffer({maxPoints:4,timeField:'at',windowMs:10});
  b.append({at:1,value:1});const before=b.stats;
  assert.throws(()=>b.appendBatch([{at:2,value:2},{at:1,value:3}]),/nondecreasing/);
  assert.deepEqual(b.stats,before);
  assert.throws(()=>b.appendBatch([{at:2,value:2},{at:3,value:{nested:true}}]),/Invalid streaming value/);
  assert.deepEqual(b.stats,before);
  assert.throws(()=>b.appendBatch([{at:NaN,value:3}]),/finite/);
  assert.deepEqual(b.stats,before);
});

test('invalid options, invalid columns and invalid append arguments reject promptly',()=>{
  assert.throws(()=>new StreamBuffer({maxPoints:0}),/maxPoints/);
  assert.throws(()=>new StreamBuffer({maxPoints:3,windowMs:10}),/timeField/);
  assert.throws(()=>new StreamBuffer({maxPoints:3,maxFPS:0}),/maxFPS/);
  assert.throws(()=>StreamBuffer.fromInput({kind:'columns',length:4,columns:{v:[1]}},options),/mismatch/);
  assert.throws(()=>new StreamBuffer(options).appendBatch('not an array'),/array/);
});

test('bounded capacity remains fixed after a large append batch',()=>{
  const b=new StreamBuffer({maxPoints:100});
  const batch=Array.from({length:10000},(_,i)=>({time:i,value:i}));
  b.appendBatch(batch);
  assert.equal(b.length,100);assert.equal(b.stats.accepted,10000);
  assert.equal(b.stats.evicted,9900);assert.equal(b.get(0,'value'),9900);
});

test('direct stream DataView can compile without reconstructing a row array',()=>{
  const engine=createEngine();
  const stream=new StreamBuffer({maxPoints:3});stream.appendBatch(samples(3,4,5));
  const render=()=>engine.compileViews(simpleSpec('line','time','value'),{main:stream},{size:{width:500,height:250,dpr:1},measureText:t=>({width:t.length*6,ascent:10,descent:3})});
  const first=render();assert.equal(first.frame.pickMetadata.get('series-0').length,3);
  stream.append({time:3,value:6});const next=render();
  assert.ok(next.frame.revision>first.frame.revision);
  const mark=next.frame.nodes.find(n=>n.id==='plot:marks').children[0];
  assert.deepEqual([...mark.indices],[0,1,2]);
  assert.equal(stream.get(0,'value'),4);
  engine.dispose();
});

function fakeClock(){
  let n=0,seq=0;const tasks=new Map();
  return {clock:{now:()=>n,request:fn=>{const id=++seq;tasks.set(id,fn);return id;},cancel:id=>tasks.delete(id)},
    get count(){return tasks.size;},
    tick(ms){n+=ms;const batch=[...tasks.values()];tasks.clear();batch.forEach(fn=>fn());}};
}

test('frame batcher coalesces many appends into one frame',()=>{
  const f=fakeClock(),draws=[];const b=createFrameBatcher(f.clock,()=>draws.push('frame'));
  for(let i=0;i<200;i++)b.invalidate();
  assert.equal(f.count,1);assert.equal(b.pending,true);
  f.tick(17);assert.equal(draws.length,1);assert.equal(b.pending,false);
  b.dispose();
});

test('frame batcher respects FPS cap and retains dirty state',()=>{
  const f=fakeClock();let n=0;const b=createFrameBatcher(f.clock,()=>n++,10);
  b.invalidate();f.tick(1);assert.equal(n,1);
  b.invalidate();f.tick(10);assert.equal(n,1);assert.equal(b.pending,true);
  f.tick(100);assert.equal(n,2);assert.equal(b.pending,false);b.dispose();
});

test('pausing stops rendering but retains pending work until resume',()=>{
  const f=fakeClock();let n=0;const b=createFrameBatcher(f.clock,()=>n++);
  b.invalidate();b.pause();assert.equal(f.count,0);
  f.tick(50);assert.equal(n,0);
  b.resume();f.tick(17);assert.equal(n,1);
  b.dispose();
});

test('flush forces a frame and disposal cancels pending work',()=>{
  const f=fakeClock();let n=0;const b=createFrameBatcher(f.clock,()=>n++);
  b.invalidate();b.flush();assert.equal(n,1);assert.equal(f.count,0);
  b.invalidate();b.dispose();assert.equal(f.count,0);
  assert.throws(()=>b.invalidate(),/disposed/);
});

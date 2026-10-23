import test from 'node:test';
import assert from 'node:assert/strict';
import {createAnimationRunner,easing,interpolateFrames} from '../dist/motion/index.js';
import {sceneFrame} from '../dist/scene/scene.js';
const make=(x,revision=1)=>sceneFrame(revision,{width:100,height:80,dpr:1},[
  {kind:'rect',id:'a',rect:{x,y:10,width:30,height:20},fill:'#fff'},
  {kind:'group',id:'plot',children:[{kind:'point-batch',id:'p:points',xy:new Float32Array([x,20,x+15,25]),indices:new Uint32Array([0,2]),radius:3,fill:'#f00'}]}
]);
class ManualClock {
  callbacks=new Map(); next=1;time=0;
  now(){return this.time;}
  request(cb){const id=this.next++;this.callbacks.set(id,cb);return id;}
  cancel(id){this.callbacks.delete(id);}
  tick(at){this.time=at;const pending=[...this.callbacks.values()];this.callbacks.clear();for(const cb of pending)cb(at);}
}
test('interpolation is deterministic and never mutates either source frame',()=>{
  const a=make(10),b=make(50,2);
  const mid=interpolateFrames(a,b,.5);
  assert.equal(mid.nodes[0].rect.x,30);
  assert.deepEqual([...mid.nodes[1].children[0].xy],[30,20,45,25]);
  assert.deepEqual([...mid.nodes[1].children[0].indices],[0,2]);
  assert.equal(a.nodes[0].rect.x,10);assert.equal(b.nodes[0].rect.x,50);
  assert.equal(interpolateFrames(a,b,-1),a);
  assert.equal(interpolateFrames(a,b,1),b);
  assert.equal(easing('ease-in-out-cubic',.5),.5);
});
test('animated joins and exits preserve stable layer IDs and fade unmatched nodes',()=>{
  const first=sceneFrame(1,{width:100,height:80,dpr:1},[{kind:'rect',id:'old',rect:{x:0,y:0,width:10,height:10},fill:'red'}]);
  const second=sceneFrame(2,first.size,[{kind:'rect',id:'new',rect:{x:10,y:0,width:10,height:10},fill:'blue'}]);
  const mid=interpolateFrames(first,second,.25);
  assert.deepEqual(mid.nodes.map(n=>n.id),['new','old']);
  assert.equal(mid.nodes[0].opacity,.25);assert.equal(mid.nodes[1].opacity,.75);
});
test('scheduler completes, cancels superseded updates, and cleans queued RAF work',()=>{
  const clock=new ManualClock(),runner=createAnimationRunner(clock);
  const a=make(10),b=make(50,2);let frames=[],done=0;
  runner.run(a,b,{duration:100,easing:'linear'},frame=>frames.push(frame),()=>done++);
  assert.equal(runner.active,true);clock.tick(0);clock.tick(50);
  assert.equal(frames.at(-1).nodes[0].rect.x,30);
  clock.tick(100);assert.equal(frames.at(-1),b);assert.equal(done,1);assert.equal(runner.active,false);
  frames=[];runner.run(a,b,{duration:100},frame=>frames.push(frame));clock.tick(200);
  runner.cancel();clock.tick(300);assert.equal(frames.length,1);assert.equal(runner.active,false);assert.equal(clock.callbacks.size,0);
  runner.run(a,b,{duration:0},frame=>frames.push(frame));assert.equal(frames.at(-1),b);
  assert.throws(()=>runner.run(a,b,{duration:-1},()=>{}),/duration/);
});

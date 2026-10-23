import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine,simpleSpec,diffFrames} from '../dist/core/index.js';
const options={size:{width:640,height:360,dpr:2},measureText:text=>({width:text.length*7,ascent:9,descent:3})};
const plotMarks=frame=>frame.nodes.find(n=>n.id==='plot:marks').children;
const data=[{t:0,v:2,lo:1,hi:3},{t:1,v:3,lo:2,hi:4},{t:2,v:null,lo:null,hi:null},{t:3,v:5,lo:4,hi:6},{t:4,v:6,lo:5,hi:7}];

test('engine compiles a deterministic renderer-neutral frame',()=>{
  const spec=simpleSpec('line','t','v','scientific');
  const a=createEngine(),b=createEngine();
  const x=a.compile(spec,{main:data},options),y=b.compile(spec,{main:data},options);
  assert.deepEqual(x.frame.nodes,y.frame.nodes);
  assert.deepEqual(x.snapshot.viewport,y.snapshot.viewport);
  assert.equal(x.frame.size.dpr,2);
  assert.equal(plotMarks(x.frame).filter(n=>n.kind==='polyline').length,2);
  assert.equal(x.frame.nodes.some(n=>n.id==='axis:x'),true);
  const second=a.compile(spec,{main:data},options);
  assert.equal(second.frame.revision,x.frame.revision+1);
  assert.equal(second.snapshot.dataRevision,x.snapshot.dataRevision+1);
  assert.deepEqual(diffFrames(x.frame,second.frame),{addedOrUpdatedIds:[],removedIds:[]});
  a.dispose();b.dispose();assert.throws(()=>a.compile(spec,{main:data},options),/disposed/);
});

test('scatter, area, bars, confidence bands and named dataId create semantic geometry',()=>{
  const engine=createEngine();
  const spec={layers:[
    {id:'points',type:'scatter',dataId:'experiment',x:'t',y:'v'},
    {id:'area',type:'area',dataId:'experiment',x:'t',y:'v'},
    {id:'bars',type:'bar',dataId:'experiment',x:'t',y:'v'},
    {id:'uncertainty',type:'band',dataId:'experiment',x:'t',y0:'lo',y1:'hi'},
  ]};
  const model=engine.compile(spec,{experiment:data},options);
  assert.ok(plotMarks(model.frame).some(n=>n.kind==='point-batch'));
  assert.ok(plotMarks(model.frame).some(n=>n.kind==='rect'));
  assert.ok(plotMarks(model.frame).some(n=>n.id.startsWith('uncertainty:band')));
  assert.equal(model.frame.pickMetadata.get('points').length,data.length);
  engine.dispose();
});

test('empty dataset is legitimate; bad sizes/spec/datasets fail explicitly',()=>{
  const engine=createEngine();
  assert.equal(plotMarks(engine.compile(simpleSpec('line','t','v'),{main:[]},options).frame).length,0);
  assert.throws(()=>engine.compile({layers:[]},{main:data},options),/nonempty/);
  assert.throws(()=>engine.compile({layers:[{id:'dup',type:'line',x:'t',y:'v'},{id:'dup',type:'line',x:'t',y:'v'}]},{main:data},options),/Duplicate layer/);
  assert.throws(()=>engine.compile(simpleSpec('line','t','v'),{bad:data},options),/Unknown dataId/);
  assert.throws(()=>engine.compile(simpleSpec('line','t','v'),{main:data},{...options,size:{width:-1,height:100,dpr:1}}),/Size/);
  assert.throws(()=>engine.compile({layers:[{id:'l',type:'plugin:fake',options:{callback:()=>1}}]},{main:data},options),/JSON-safe/);
  engine.dispose();engine.dispose();
});

test('mock renderer consumes frame and scene delta without DOM access',()=>{
  const engine=createEngine();const first=engine.compile(simpleSpec('scatter','t','v'),{main:data},options);
  const second=engine.compile(simpleSpec('scatter','t','v'),{main:data.slice(0,1)},options);
  const calls=[];
  const adapter={id:'mock',capabilities:{text:true,vectorExport:false,pixelExport:false,interactionPicking:false},
    mount(host,size){assert.equal(host,'offscreen');calls.push(['mount',size.width]);return {render(frame,delta){calls.push(['render',frame.revision,delta?.removedIds.length??0]);},resize(next){calls.push(['resize',next.width]);},dispose(){calls.push(['dispose']);}};}};
  const session=adapter.mount('offscreen',options.size);
  session.render(first.frame);session.render(second.frame,diffFrames(first.frame,second.frame));session.resize({...options.size,width:900});session.dispose();
  assert.deepEqual(calls.slice(0,2),[['mount',640],['render',1,0]]);
  assert.deepEqual(calls.slice(-2),[['resize',900],['dispose']]);
  assert.ok(calls[2][2]>0,'changed ticks are removed from previous frame');
  engine.dispose();
});

test('snapshot specs and structural scene nodes are detached from caller input',()=>{
  const original=simpleSpec('scatter','t','v');
  const mutable={...original,layers:[...original.layers]};
  const engine=createEngine();
  const model=engine.compile(mutable,{main:data},options);
  mutable.layers[0]={id:'completely-changed',type:'line',x:'t',y:'v'};
  assert.equal(model.snapshot.spec.layers[0].id,'series-0');
  assert.equal(Object.isFrozen(model.snapshot.spec.layers[0]),true);
  assert.equal(Object.isFrozen(model.frame.nodes),true);
  assert.equal(typeof model.frame.pickMetadata.set,'undefined');
  engine.dispose();
});

test('bar geometry respects a visible zero baseline by default',()=>{
  const e=createEngine();
  const f=e.compile(simpleSpec('bar','t','v'),{main:[{t:0,v:3},{t:1,v:6}]},options);
  const plot=f.snapshot.viewport;
  const bars=plotMarks(f.frame).filter(n=>n.id.startsWith('series-0:bar:'));
  assert.equal(bars.length,2);
  for(const b of bars) assert.ok(b.rect.y+b.rect.height <= plot.y+plot.height+0.0001);
  e.dispose();
});

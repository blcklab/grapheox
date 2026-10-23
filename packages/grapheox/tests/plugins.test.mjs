import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
const config={size:{width:300,height:200,dpr:1},measureText:s=>({width:s.length*6,ascent:10,descent:3})};

test('plugin registration is engine-scoped, validated and torn down',()=>{
  let leases=0,setup=0;
  const plugin={id:'vendor:mark',version:'1.0.0',apiVersion:1,setup(registry){setup++;
    registry.registerMark('plugin:dot',ctx=>[{kind:'rect',id:ctx.mark.id+':custom',rect:{x:10,y:10,width:5,height:5},fill:'#00f'}],
      {validateOptions(o){if(o.mode!=='ok')throw new Error('Bad plugin mode');}});
    return {dispose(){leases++;}};
  }};
  const spec={layers:[{id:'custom',type:'plugin:dot',options:{mode:'ok'}}]};
  const a=createEngine({plugins:[plugin]}),b=createEngine({plugins:[plugin]});
  assert.equal(a.compile(spec,{main:[]},config).frame.nodes.at(-1).children.at(-1).id,'custom:custom');
  assert.equal(b.compile(spec,{main:[]},config).frame.nodes.at(-1).children.at(-1).id,'custom:custom');
  assert.equal(setup,2);
  assert.throws(()=>a.compile({layers:[{id:'custom',type:'plugin:dot',options:{mode:'bad'}}]},{main:[]},config),/Bad plugin/);
  a.dispose();a.dispose();b.dispose();assert.equal(leases,2);
  assert.throws(()=>createEngine().compile(spec,{main:[]},config),/Unregistered mark/);
});

test('duplicate plugin IDs/registry categories and incompatible api version reject',()=>{
  const plug={id:'vendor:x',apiVersion:1,version:'1',setup(){}};
  assert.throws(()=>createEngine({plugins:[plug,plug]}),/duplicate plugin/);
  assert.throws(()=>createEngine({plugins:[{...plug,apiVersion:2}]}),/unsupported API/);
  assert.throws(()=>createEngine({plugins:[{...plug,setup(r){r.registerMark('plugin:x',()=>[]);r.registerMark('plugin:x',()=>[]);}}]}),/Duplicate extension/);
});

test('plugin parameters require an option validator',()=>{
  const p={id:'vendor:a',apiVersion:1,version:'1',setup(r){r.registerMark('plugin:unvalidated',()=>[]);}};
  const e=createEngine({plugins:[p]});
  assert.throws(()=>e.compile({layers:[{id:'x',type:'plugin:unvalidated',options:{any:true}}]},{main:[]},config),/requires validateOptions/);
  assert.doesNotThrow(()=>e.compile({layers:[{id:'x',type:'plugin:unvalidated'}]},{main:[]},config));
  e.dispose();
});

test('custom plugin scales and themes resolve only within the owning engine',()=>{
  const theme={surface:'#fff',plotSurface:'#fff',foreground:'#333',mutedForeground:'#444',grid:'#ddd',focus:'#06f',palette:['#f00'],fontFamily:'sans-serif',fontSize:12};
  const p={id:'vendor:scale',version:'1',apiVersion:1,setup(r){
    r.registerTheme('plugin:mono',theme);
    r.registerScale('plugin:constant',()=>({type:'plugin:constant',map:()=>30,invert:()=>0}));
  }};
  const e=createEngine({plugins:[p]});
  const spec={theme:'plugin:mono',axes:{x:{scale:{type:'plugin:constant'}}},layers:[{id:'line',type:'line',x:'x',y:'y'}]};
  const frame=e.compile(spec,{main:[{x:0,y:1},{x:1,y:2}]},config).frame;
  const line=frame.nodes.at(-1).children.find(n=>n.kind==='polyline');
  assert.ok(line);assert.equal(line.xy[0],30);assert.equal(line.xy[2],30);
  assert.throws(()=>createEngine().compile(spec,{main:[{x:0,y:1}]},config),/Unknown theme/);
  e.dispose();
});

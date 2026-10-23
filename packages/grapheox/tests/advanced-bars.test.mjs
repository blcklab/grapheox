import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {makeBarLayout} from '../dist/bars/index.js';
import {dataView} from '../dist/data/view.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {createDataTable} from '../dist/core/index.js';
const size={width:760,height:430,dpr:2};
const measure=t=>({width:t.length*7,ascent:10,descent:3});
const rows=[{region:'North',a:25,b:15,c:-8},{region:'South',a:18,b:35,c:-12},{region:'West',a:30,b:10,c:0}];
function model(type,opts={},data=rows){const engine=createEngine();try{return engine.compile({layers:[{id:'sales',type,x:'region',series:['a','b','c'],...opts}],theme:'dark'}, {main:data},{size,measureText:measure});}finally{engine.dispose();}}
function rects(frame){return frame.nodes.find(n=>n.id==='plot:marks').children.filter(n=>n.kind==='rect');}
class FakeContext {
  fills=0;globalAlpha=1;save(){}restore(){}rect(){}clip(){}setTransform(){}clearRect(){}fillRect(){this.fills++;}beginPath(){}moveTo(){}lineTo(){}stroke(){}fill(){}closePath(){}fillText(){}arc(){}
}
test('grouped bars form nonoverlapping bars with stable original row picking',()=>{
  const chart=model('grouped-bar'),bars=rects(chart.frame);
  assert.equal(bars.length,9);assert.equal(new Set(bars.map(n=>n.id)).size,9);
  const first=bars.filter(n=>n.id.endsWith(':0'));
  assert.equal(first.length,3);
  assert.ok(first[0].rect.x+first[0].rect.width<=first[1].rect.x+1e-5);
  assert.ok(first[1].rect.x+first[1].rect.width<=first[2].rect.x+1e-5);
  const index=createPickIndex(chart.frame);
  for(const bar of bars){const r=bar.rect;const hit=index.hitTest({x:r.x+r.width/2,y:r.y+r.height/2});assert.equal(hit.datumIndex,Number(bar.id.split(':').at(-1)));}
  assert.ok(chart.frame.nodes.some(n=>n.id==='legend:text:0:0'));
});
test('stacked bars sum positive and negative values on independent sides',()=>{
  const layout=makeBarLayout({id:'test',type:'stacked-bar',x:'region',series:['a','b','c']},dataView(rows));
  assert.deepEqual(layout.segments.filter(s=>s.row===0).map(s=>[s.start,s.end]),[[0,25],[25,40],[0,-8]]);
  assert.deepEqual(layout.extent,[-12,53]);
  const frame=model('stacked-bar').frame;
  assert.equal(rects(frame).length,9);assert.ok(frame.nodes.some(n=>n.id==='axis:x'));
});
test('100% signed stacks normalize by each sign separately',()=>{
  const layout=makeBarLayout({id:'n',type:'stacked-100-bar',x:'region',series:['a','b','c']},dataView(rows));
  assert.ok(Math.abs(layout.segments[0].end-62.5)<1e-8);
  assert.ok(Math.abs(layout.segments[1].end-100)<1e-8);
  assert.equal(layout.segments[2].end,-100);
  assert.deepEqual(layout.extent,[-100,100]);
  assert.deepEqual(makeBarLayout({id:'zero',type:'stacked-100-bar',x:'region',series:['a','b']},dataView([{region:'Z',a:0,b:0}])).extent,[0,1]);
});
test('horizontal bars use category Y and numeric X axes, supporting negative measures',()=>{
  const m=model('horizontal-bar',{y:'c',series:undefined});const bars=rects(m.frame);
  assert.equal(bars.length,3);
  assert.equal(m.coordinates.x.mapping.type,'linear');assert.equal(m.coordinates.y.mapping.type,'band');
  assert.ok(m.coordinates.y.mapping.map('North')<m.coordinates.y.mapping.map('South'),'first category should be topmost');
  assert.ok(bars.every(b=>b.rect.width>=0&&b.rect.height>0));
  assert.ok(renderSvgToString(m.frame).includes('svg'));
});
test('diverging single and multiseries use true zero baseline',()=>{
  const single=makeBarLayout({id:'d',type:'diverging-bar',x:'region',y:'c'},dataView(rows));
  assert.deepEqual(single.segments.map(s=>s.start),[0,0,0]);
  assert.deepEqual(single.segments.map(s=>s.end),[-8,-12,0]);
  const multiple=model('diverging-bar');assert.equal(rects(multiple.frame).length,9);
});
test('waterfall accumulates signed changes with explicit total snapshots and connectors',()=>{
  const records=[{period:'Jan',amount:10,total:false},{period:'Feb',amount:-4,total:false},{period:'Current',amount:null,total:true},{period:'Mar',amount:12,total:false}];
  const mark={id:'flow',type:'waterfall',x:'period',y:'amount',total:'total'};
  const layout=makeBarLayout(mark,dataView(records));
  assert.deepEqual(layout.segments.map(s=>[s.start,s.end]),[[0,10],[10,6],[0,6],[6,18]]);
  const chart=model('waterfall',{x:'period',y:'amount',total:'total',series:undefined},records);
  assert.equal(rects(chart.frame).length,4);
  assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.filter(n=>n.kind==='path').length,3);
  assert.ok(createPickIndex(chart.frame).hitTest({x:rects(chart.frame)[2].rect.x+2,y:rects(chart.frame)[2].rect.y+2}));
});
test('bar layout is deterministic under row input snapshots, skips missing and validates bad configuration',()=>{
  const spec={id:'a',type:'stacked-bar',x:'region',series:['a','b']};
  const copy=structuredClone(rows),first=makeBarLayout(spec,dataView(rows));
  assert.deepEqual(first,makeBarLayout(spec,dataView(copy)));
  assert.equal(makeBarLayout(spec,dataView([{region:'A',a:1,b:null}])).segments.length,1);
  assert.throws(()=>makeBarLayout(spec,dataView([{region:'A',a:1,b:2},{region:'A',a:3,b:4}])),/Repeated category/);
  assert.throws(()=>makeBarLayout({...spec,gap:1},dataView(rows)),/gap/);
  assert.throws(()=>makeBarLayout({...spec,series:['a','a']},dataView(rows)),/unique/);
  assert.throws(()=>makeBarLayout({id:'d',type:'diverging-bar',x:'region',y:'c',series:['a']},dataView(rows)),/either y or series/);
  assert.throws(()=>model('horizontal-bar',{y:'a',series:undefined,orientation:'sideways'}),/orientation/);
  assert.equal(model('grouped-bar',{orientation:'horizontal'}).coordinates.y.mapping.type,'band');
});
test('bar layers validate conflicting Cartesian coordinate systems',()=>{
  const e=createEngine();
  try{
    assert.throws(()=>e.compile({layers:[{id:'h',type:'horizontal-bar',x:'region',y:'a'},{id:'l',type:'line',x:'region',y:'b'}]}, {main:rows},{size,measureText:measure}),/cannot mix/);
    assert.throws(()=>e.compile({layers:[{id:'h',type:'horizontal-bar',x:'region',y:'a'}],axes:{y:{scale:{type:'linear'}}}}, {main:rows},{size,measureText:measure}),/band category/);
  }finally{e.dispose();}
});
test('advanced bar scenes render through both renderers, animate, and provide accessible series',()=>{
  const a=model('grouped-bar').frame,b=model('grouped-bar',{},rows.map(r=>({...r,a:r.a+4}))).frame;
  const mid=interpolateFrames(a,b,.5);
  assert.equal(rects(mid).length,9);
  const svg=renderSvgToString(b);assert.ok(svg.includes('<rect'));assert.ok(!svg.includes('NaN'));
  const ctx=new FakeContext();renderCanvasFrame(ctx,b);assert.ok(ctx.fills>9);
  const table=createDataTable({layers:[{id:'sales',type:'grouped-bar',x:'region',series:['a','b','c']}]},{main:dataView(rows)});
  assert.deepEqual(table.columns,['region','a','b','c']);
});

class FakeDomElement {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',maxWidth:'',display:''};
    this.clientWidth=600;this.clientHeight=350;this.textContent='';this.width=0;this.height=0;
    this.ctx=tag==='canvas'?new FakeContext():null;
  }
  getContext(){return this.ctx;}
  setAttribute(k,v){this.attributes.set(k,v);}removeAttribute(k){this.attributes.delete(k);}getAttribute(k){return this.attributes.get(k)??null;}
  appendChild(el){el.parent=this;this.children.push(el);return el;}
  replaceChildren(...els){this.children=els;this.childNodes=els;for(const child of els)child.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  addEventListener(k,fn){this.handlers.set(k,fn);}removeEventListener(k){this.handlers.delete(k);}
  querySelector(query){const tag=query.split('[')[0];return this.children.find(el=>el.tagName===tag);}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
}
function fakeHost(){const doc={createElementNS(ns,name){return new FakeDomElement(name,doc,ns)},createElement(name){return new FakeDomElement(name,doc)}};return new FakeDomElement('div',doc);}

test('browser simple advanced bars mount, update, export and dispose in both renderer modes',async()=>{
  const {createChart}=await import('../dist/browser/index.js');
  const prev=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    for(const renderer of ['svg','canvas']){
      const host=fakeHost();
      const chart=createChart(host,{type:'grouped-bar',x:'region',series:['a','b'],data:rows,animation:false,renderer,ariaLabel:'Regional results'});
      assert.equal(chart.renderer,renderer);
      assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.filter(n=>n.kind==='rect').length,6);
      assert.equal(chart.accessibleData().columns.includes('b'),true);
      assert.match(chart.toCSV(),/"region"/);
      assert.ok(chart.toSVG().includes('<svg'));
      chart.setData([{region:'North',a:11,b:22}]);
      assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.filter(n=>n.kind==='rect').length,2);
      chart.setTheme('scientific');chart.destroy();assert.equal(chart.destroyed,true);
    }
  } finally {if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
});

test('browser simple waterfall contract carries total flag, preserves balanced sum and cleanup',async()=>{
  const {createChart}=await import('../dist/browser/index.js');
  const prev=globalThis.window;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const host=fakeHost();
    const data=[{stage:'New',change:10,total:false},{stage:'Refund',change:-3,total:false},{stage:'Balance',change:0,total:true}];
    const chart=createChart(host,{type:'waterfall',x:'stage',y:'change',total:'total',data,animation:false,renderer:'svg'});
    const bars=chart.frame.nodes.find(n=>n.id==='plot:marks').children.filter(n=>n.kind==='rect');
    assert.equal(bars.length,3);
    const snap=makeBarLayout({id:'x',type:'waterfall',x:'stage',y:'change',total:'total'},dataView(data));
    assert.equal(snap.segments.at(-1).end,7);
    chart.destroy();
  }finally{if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
});

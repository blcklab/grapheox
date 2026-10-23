import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {diffFrames} from '../dist/scene/scene.js';
import {createDataTable} from '../dist/accessibility/data-table.js';
import {dataView} from '../dist/data/view.js';
import {kernelDensity,normalQQ,normalQuantile,empiricalCDF,silvermanBandwidth} from '../dist/statistics/index.js';
const data=[
  {group:'Control',value:1,private:'DO NOT EXPORT'},
  {group:'Control',value:2,private:'DO NOT EXPORT'},
  {group:'Control',value:3,private:'DO NOT EXPORT'},
  {group:'Treatment',value:4,private:'DO NOT EXPORT'},
  {group:'Treatment',value:5,private:'DO NOT EXPORT'},
  {group:'Treatment',value:6,private:'DO NOT EXPORT'},
  {group:'Control',value:null,private:'DO NOT EXPORT'},
];
const size={width:680,height:410,dpr:1};
const measureText=s=>({width:String(s).length*7,ascent:10,descent:3});
const mark=(type,id='stat')=>({id,type,...(['violin','beeswarm'].includes(type)?{x:'group',y:'value'}:type==='ridgeline'?{group:'group',value:'value'}:{value:'value'})});
function compile(type,rows=data,extra={}){const engine=createEngine();try{return engine.compile({layers:[{...mark(type),...extra}],theme:'scientific'}, {main:rows}, {size,measureText});}finally{engine.dispose();}}
const scene=m=>m.frame.nodes.find(n=>n.id==='plot:marks').children;
class Canvas{
  constructor(){this.globalAlpha=1;this.paths=0;this.points=0;this.rects=0;}
  save(){}restore(){}setTransform(){}clearRect(){}strokeRect(){}fillRect(){this.rects++}beginPath(){this.paths++}moveTo(){}lineTo(){this.points++}closePath(){}arc(){}fill(){}clip(){}rect(){}fillText(){}translate(){}rotate(){}stroke(){}
}
test('normal quantile matches reference values and is symmetric',()=>{
 assert.ok(Math.abs(normalQuantile(.025)+1.95996398454)<1e-6);
 assert.ok(Math.abs(normalQuantile(.975)-1.95996398454)<1e-6);
 assert.equal(normalQuantile(.5),0);
 for(const p of [.001,.01,.1,.3,.6,.9])assert.ok(Math.abs(normalQuantile(p)+normalQuantile(1-p))<1e-10);
 assert.throws(()=>normalQuantile(0),RangeError);assert.throws(()=>normalQuantile(1),RangeError);
});
test('Gaussian KDE integrates to approximately 1 and is invariant to sample ordering',()=>{
 const sample=[-2,-1,0,0.5,1,2];
 const first=kernelDensity(sample,{points:512,domain:[-12,12],bandwidth:1}),rev=kernelDensity([...sample].reverse(),{points:512,domain:[-12,12],bandwidth:1});
 assert.deepEqual(first.map(x=>x.x),rev.map(x=>x.x));
 for(let i=0;i<first.length;i++)assert.ok(Math.abs(first[i].density-rev[i].density)<1e-14);
 let area=0;for(let i=1;i<first.length;i++)area+=(first[i].x-first[i-1].x)*(first[i].density+first[i-1].density)/2;
 assert.ok(Math.abs(area-1)<.001);assert.ok(silvermanBandwidth(sample)>0);
});
test('KDE accepts typed arrays, constant observations, rejects invalid options and keeps inputs intact',()=>{
 const arr=new Float64Array([3,3,3,3]);const before=[...arr],out=kernelDensity(arr);
 assert.ok(out.every(p=>Number.isFinite(p.density)&&p.density>=0));assert.deepEqual([...arr],before);
 assert.throws(()=>kernelDensity([]),/nonempty/);assert.throws(()=>kernelDensity([0,NaN]),/finite/);
 assert.throws(()=>kernelDensity([1],{bandwidth:0}),/bandwidth/);assert.throws(()=>kernelDensity([1],{points:513}),/points/);
 assert.throws(()=>kernelDensity([1],{domain:[2,1]}),/domain/);
});
test('ECDF collapses ties and Q-Q uses stable sorted observed values',()=>{
 const c=empiricalCDF([3,1,1,2]);assert.deepEqual(c,[{x:1,probability:.5,count:2},{x:2,probability:.75,count:1},{x:3,probability:1,count:1}]);
 const q=normalQQ([3,1,2]);assert.deepEqual(q.map(p=>p.observed),[1,2,3]);assert.equal(q[0].index,1);assert.ok(q[0].theoretical<0&&q[2].theoretical>0);
});
test('M9 charts compile using existing scene types and include finite geometry',()=>{
 for(const type of ['violin','beeswarm','density','ecdf','qq','ridgeline']){
  const m=compile(type),nodes=scene(m);
  assert.ok(nodes.length>0,type);
  assert.ok(nodes.every(n=>['path','polyline','point-batch'].includes(n.kind)),type);
  const svg=renderSvgToString(m.frame);assert.ok(svg.includes('<svg')&&!/NaN|Infinity/.test(svg),type);
  const ctx=new Canvas();renderCanvasFrame(ctx,m.frame);assert.ok(ctx.paths>0,type);
 }
});
test('Beeswarm points preserve original row indices and do not omit valid observations',()=>{
 const m=compile('beeswarm'),batches=scene(m).filter(n=>n.kind==='point-batch');
 const indices=batches.flatMap(n=>[...n.indices]);assert.deepEqual(indices.sort((a,b)=>a-b),[0,1,2,3,4,5]);
 const target=batches[0],p={x:target.xy[0],y:target.xy[1]};
 assert.equal(createPickIndex(m.frame).hitTest(p).datumIndex,target.indices[0]);
});
test('Violin median picking links to the original data row',()=>{
 const m=compile('violin'),centers=scene(m).filter(n=>n.kind==='point-batch');assert.equal(centers.length,2);
 assert.ok(centers.every(n=>n.indices[0]<6));
 const p={x:centers[1].xy[0],y:centers[1].xy[1]};
 assert.equal(createPickIndex(m.frame).hitTest(p).layerId,'stat');
});
test('ECDF never exceeds [0,1], QQ respects input order with original indices',()=>{
 const c=scene(compile('ecdf')).find(n=>n.kind==='polyline');assert.ok(c.indices.every(i=>i<6));
 const qq=scene(compile('qq')).find(n=>n.kind==='point-batch');assert.deepEqual([...qq.indices],[0,1,2,3,4,5]);
 assert.equal(qq.xy.length,12);
});
test('Dynamic statistical updates create scene deltas and interpolate without changing source frames',()=>{
 for(const type of ['violin','beeswarm','density','ecdf','qq','ridgeline']){
  const a=compile(type),b=compile(type,data.map((r,i)=>({...r,value:r.value===null?null:r.value+(i===2?2.5:0)})));
  assert.ok(diffFrames(a.frame,b.frame).addedOrUpdatedIds.some(id=>id.startsWith('stat:')),type);
  const before=renderSvgToString(a.frame,{idPrefix:'m9-static'});interpolateFrames(a.frame,b.frame,.5);assert.equal(renderSvgToString(a.frame,{idPrefix:'m9-static'}),before,type);
 }
});
test('Validation rejects missing fields, bandwidth abuse, and incompatible categorical layers',()=>{
 assert.throws(()=>compile('violin',data,{x:''}),/requires x/);
 assert.throws(()=>compile('beeswarm',data,{radius:13}),/radius/);
 assert.throws(()=>compile('density',data,{bandwidth:-2}),/bandwidth/);
 assert.throws(()=>compile('density',data,{resolution:4096}),/resolution/);
 const e=createEngine();try{assert.throws(()=>e.compile({layers:[mark('ridgeline'),{id:'line',type:'line',x:'group',y:'value'}]}, {main:data}, {size,measureText}),/Ridgeline/);}finally{e.dispose();}
});
test('Accessibility outputs only referenced observations and not private fields',()=>{
 for(const type of ['violin','beeswarm','density','ecdf','qq','ridgeline']){
  const spec={layers:[mark(type)]},table=createDataTable(spec,{main:dataView(data)});
  assert.deepEqual(table.columns,type==='violin'||type==='beeswarm'?['group','value']:type==='ridgeline'?['group','value']:['value']);
  assert.ok(!JSON.stringify(table).includes('DO NOT EXPORT'));
 }
});
class BrowserCanvas extends Canvas{measureText(s){return {width:String(s).length*7,actualBoundingBoxAscent:9,actualBoundingBoxDescent:3}}}
class Element{
 constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
  this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;this.parent=null;
  this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',display:'',touchAction:'',cursor:''};
  this.clientWidth=680;this.clientHeight=410;this.textContent='';this.ctx=tag==='canvas'?new BrowserCanvas():null;
 }
 getContext(){return this.ctx}setAttribute(k,v){this.attributes.set(k,String(v))}getAttribute(k){return this.attributes.get(k)??null}removeAttribute(k){this.attributes.delete(k)}
 appendChild(c){c.parent=this;this.children.push(c);return c}replaceChildren(...cs){this.children=cs;this.childNodes=cs;for(const c of cs)c.parent=this}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
 addEventListener(k,cb){this.handlers.set(k,cb)}removeEventListener(k){this.handlers.delete(k)}
 querySelector(q){return this.children.find(c=>c.tagName===q.split('[')[0])??null}
 getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
}
const host=()=>{const doc={createElementNS(ns,tag){return new Element(tag,doc,ns)},createElement(tag){return new Element(tag,doc)}};return new Element('div',doc)};
const mockWindow={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
test('Browser six high-level statistical APIs mount, update, export and dispose in both SVG and Canvas',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const previous=globalThis.window;globalThis.window=mockWindow;
 try{
  for(const renderer of ['svg','canvas'])for(const type of ['violin','beeswarm','density','ecdf','qq','ridgeline']){
   const opts={type,renderer,animation:false,theme:'scientific',data};
   const chart=createChart(host(),opts);
   assert.equal(chart.renderer,renderer,type);assert.equal(chart.frame.pickMetadata.size,1,type);
   assert.ok(chart.toSVG().includes('<svg'));assert.ok(chart.toCSV().includes('"value"'));assert.ok(!chart.toCSV().includes('DO NOT EXPORT'));
   const rev=chart.frame.revision;chart.setData(data.map((r,i)=>({...r,value:r.value===null?null:r.value+(i===2?1:0)})));
   assert.ok(chart.frame.revision>rev);
   chart.setTheme('dark');chart.destroy();assert.equal(chart.destroyed,true);
  }
 }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('Browser beeswarm activates original index in SVG and Canvas, and clears resources on teardown',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const prior=globalThis.window;globalThis.window=mockWindow;
 try{
  for(const renderer of ['svg','canvas']){
   const chart=createChart(host(),{type:'beeswarm',renderer,data,animation:false,radius:3});
   const group=scene({frame:chart.frame});const node=group.find(n=>n.kind==='point-batch');
   const index=node.indices[0],point={clientX:node.xy[0],clientY:node.xy[1]};
   const hit=[];chart.on('pointactivate',e=>hit.push(e.hit.datumIndex));
   chart.element.handlers.get('click')(point);assert.deepEqual(hit,[index]);chart.destroy();
   assert.equal(chart.element.handlers.has('click'),false);
  }
 }finally{if(prior===undefined)delete globalThis.window;else globalThis.window=prior;}
});

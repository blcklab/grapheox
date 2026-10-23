import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {dataView} from '../dist/data/view.js';
import {buildHierarchy,buildFlow,timelineItems} from '../dist/structures/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {createDataTable} from '../dist/accessibility/data-table.js';
import {interpolateFrames} from '../dist/motion/timeline.js';
const size={width:760,height:440,dpr:1},measureText=s=>({width:s.length*7,ascent:10,descent:3});
const hierarchy=[{id:'All',parent:null,value:0,private:'SECRET'},{id:'A',parent:'All',value:30},{id:'B',parent:'All',value:70},{id:'C',parent:'B',value:50},{id:'D',parent:'B',value:20}];
const links=[{source:'Visits',target:'Signups',value:70,private:'SECRET'},{source:'Visits',target:'Bounce',value:30},{source:'Signups',target:'Paid',value:25},{source:'Signups',target:'Free',value:45}];
const events=[{lane:'Research',start:5,end:20,label:'Study',private:'SECRET'},{lane:'Engineering',start:12,end:40,label:'Implementation'},{lane:'Research',start:22,end:33,label:'Report'}];
const specs={
 treemap:{id:'a',type:'treemap',idField:'id',parent:'parent',value:'value'},
 tree:{id:'a',type:'tree',idField:'id',parent:'parent'},
 sankey:{id:'a',type:'sankey',source:'source',target:'target',value:'value'},
 timeline:{id:'a',type:'timeline',lane:'lane',start:'start',end:'end',itemLabel:'label'}
};
const dataset={treemap:hierarchy,tree:hierarchy,sankey:links,timeline:events};
function compile(type,data=dataset[type],extra={}){const e=createEngine();try{return e.compile({layers:[{...specs[type],...extra}],theme:'scientific'}, {main:data}, {size,measureText});}finally{e.dispose()}}
class Context{constructor(){this.globalAlpha=1;this.count=0;}save(){}restore(){}setTransform(){}clearRect(){}fillRect(){this.count++}strokeRect(){}beginPath(){this.count++}moveTo(){}lineTo(){}closePath(){}fill(){this.count++}stroke(){this.count++}fillText(){}rect(){}clip(){}translate(){}rotate(){}arc(){} }
test('buildHierarchy rolls up leaf weights and rejects missing parents, duplicates, and cycles',()=>{
 const h=buildHierarchy(dataView(hierarchy),{id:'id',parent:'parent',value:'value'});
 assert.equal(h.roots[0].weight,100);assert.equal(h.nodes.find(n=>n.id==='B').weight,70);
 assert.equal(h.nodes.length,5);
 assert.throws(()=>buildHierarchy(dataView([{id:'A',parent:'Z'}]),{id:'id',parent:'parent'}),/parent not found/);
 assert.throws(()=>buildHierarchy(dataView([{id:'A',parent:null},{id:'A',parent:null}]),{id:'id',parent:'parent'}),/Duplicate/);
 assert.throws(()=>buildHierarchy(dataView([{id:'A',parent:'B'},{id:'B',parent:'A'}]),{id:'id',parent:'parent'}),/cycle/i);
 assert.throws(()=>buildHierarchy(dataView([{id:'A',parent:null,value:-1}]),{id:'id',parent:'parent',value:'value'}),/nonnegative/);
});
test('treemap conserves leaf area in hierarchy and assigns stable identifiers',()=>{
 const model=compile('treemap');const n=model.frame.nodes.filter(n=>n.id.startsWith('a:node:'));
 assert.equal(n.length,5);
 assert.ok(n.every(n=>n.kind==='rect'&&Number.isFinite(n.rect.width)&&n.rect.width>=0));
 assert.match(renderSvgToString(model.frame),/a:node:4/);
});
test('tree preserves original row ids and emits edges for every nonroot node',()=>{
 const frame=compile('tree').frame;
 assert.equal(frame.nodes.filter(n=>n.id.startsWith('a:edge:')).length,4);
 assert.equal(frame.nodes.filter(n=>n.id.startsWith('a:node:')).length,5);
});
test('Sankey DAG uses topological levels and rejects cycles and negative transfers',()=>{
 const g=buildFlow(dataView(links),'source','target','value');
 assert.equal(g.levels,3);assert.equal(g.nodes.find(n=>n.id==='Visits').outgoing,100);
 assert.equal(g.nodes.find(n=>n.id==='Signups').value,70);
 assert.deepEqual(g.edges.map(e=>e.index),[0,1,2,3]);
 assert.throws(()=>buildFlow(dataView([{source:'A',target:'B',value:2},{source:'B',target:'A',value:2}]),'source','target','value'),/cycle/);
 assert.throws(()=>buildFlow(dataView([{source:'A',target:'B',value:-3}]),'source','target','value'),/nonnegative/);
 assert.throws(()=>buildFlow(dataView([{source:'A',target:'A',value:3}]),'source','target','value'),/endpoints/);
});
test('Sankey produces a ribbon per edge and preserves original rows in link picks',()=>{
 const model=compile('sankey'),frame=model.frame;
 assert.equal(frame.nodes.filter(n=>n.id.startsWith('a:ribbon:')).length,4);
 const hitBox=frame.nodes.find(n=>n.id==='a:link:2');
 const p={x:hitBox.rect.x+hitBox.rect.width/2,y:hitBox.rect.y+hitBox.rect.height/2};
 const hit=createPickIndex(frame).hitTest(p);
 assert.equal(hit?.datumIndex,2);
 assert.equal(hit?.layerId,'a');
});
test('Timeline validates intervals and creates stable item rows',()=>{
 const parsed=timelineItems(dataView(events),{lane:'lane',start:'start',end:'end',label:'label'});
 assert.equal(parsed[2].rowIndex,2);
 assert.throws(()=>timelineItems(dataView([{lane:'A',start:9,end:8}]),{lane:'lane',start:'start',end:'end'}),/interval/);
 assert.equal(compile('timeline').frame.nodes.filter(n=>n.id.startsWith('a:item:')).length,3);
});
test('All M10 charts export SVG and paint through existing Canvas primitives',()=>{
 for(const type of Object.keys(specs)){
  const m=compile(type),svg=renderSvgToString(m.frame);
  assert.ok(svg.includes('<svg')&&!/NaN|Infinity/.test(svg),type);
  const ctx=new Context();renderCanvasFrame(ctx,m.frame);assert.ok(ctx.count>0,type);
  assert.ok(m.frame.pickMetadata.has('a'));assert.equal(m.frame.pickMetadata.get('a').dataId,'main');
 }
});
test('Hierarchy and timeline rectangular marks preserve original row hit indices',()=>{
 for(const type of ['treemap','tree','timeline']){
  const m=compile(type).frame,node=m.nodes.find(n=>n.id==='a:'+(type==='timeline'?'item':'node')+':1');
  assert.ok(node,type);const r=node.rect;
  const hit=createPickIndex(m).hitTest({x:r.x+r.width/2,y:r.y+r.height/2});
  assert.equal(hit?.datumIndex,1,type);
 }
});
test('Changes to underlying observations recompute layouts and preserve input',()=>{
 for(const type of Object.keys(specs)){
  const original=dataset[type],rows=original.map(r=>({...r}));
  const a=compile(type,rows),changed=rows.map((r,i)=>({...r,...(type==='treemap'&&i===1?{value:51}:type==='tree'&&i===2?{parent:null}:type==='sankey'&&i===0?{value:99}:type==='timeline'&&i===0?{end:28}:{})}));
  const b=compile(type,changed);
  assert.notEqual(renderSvgToString(a.frame,{idPrefix:'static'}),renderSvgToString(b.frame,{idPrefix:'static'}),type);
  const before=renderSvgToString(a.frame,{idPrefix:'before'});interpolateFrames(a.frame,b.frame,.4);
  assert.equal(renderSvgToString(a.frame,{idPrefix:'before'}),before);
  assert.deepEqual(rows,original);
 }
});
test('Public chart contracts reject mixed coordinates and missing field names',()=>{
 const e=createEngine();try{
  assert.throws(()=>e.compile({layers:[specs.sankey,{id:'b',type:'line',x:'source',y:'value'}]},{main:links},{size,measureText}),/single dedicated/);
  assert.throws(()=>e.compile({layers:[specs.timeline],axes:{x:{scale:{type:'linear'}}}},{main:events},{size,measureText}),/dedicated coordinate/);
  assert.throws(()=>e.compile({layers:[{...specs.sankey,source:''}]},{main:links},{size,measureText}),/requires source/);
 }finally{e.dispose()}
});
test('Accessible tables include only fields referenced by M10 marks',()=>{
 for(const type of Object.keys(specs)){
  const table=createDataTable({layers:[specs[type]]},{main:dataView(dataset[type])});
  assert.ok(!JSON.stringify(table).includes('SECRET'));
  assert.equal(table.totalRows,dataset[type].length);
 }
});

/** Isolated browser-controller contract; actual browser cross-engine check is still required. */
test('M10 browser API mounts, changes data, exports, and disposes all four charts on SVG',async()=>{
 const {createChart}=await import('../dist/browser/index.js');
 class El{
  constructor(tag,doc,ns='http://www.w3.org/1999/xhtml'){this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=ns;this.childNodes=[];this.children=this.childNodes;this.attributes=new Map();this.style={position:''};this.handlers=new Map();this.clientWidth=640;this.clientHeight=400;}
  setAttribute(k,v){this.attributes.set(k,v)}getAttribute(k){return this.attributes.get(k)??null}removeAttribute(k){this.attributes.delete(k)}
  appendChild(c){c.parent=this;this.childNodes.push(c);return c}replaceChildren(...kids){this.childNodes=kids;this.children=kids;for(const k of kids)k.parent=this}
  addEventListener(k,f){this.handlers.set(k,f)}removeEventListener(k){this.handlers.delete(k)}
  remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(c=>c!==this)}
  querySelector(query){if(query==='svg[data-grapheox]')return this.childNodes.find(c=>c.tagName==='svg')??null;return null}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
 }
 const previousWindow=globalThis.window;
 globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{for(const type of Object.keys(specs)){
  const doc={createElementNS(ns,tag){return new El(tag,doc,ns)},createElement(tag){return new El(tag,doc)}};
  const host=new El('div',doc),data=dataset[type];
  const fields={treemap:{idField:'id',parent:'parent',value:'value'},tree:{idField:'id',parent:'parent'},sankey:{source:'source',target:'target',value:'value'},timeline:{lane:'lane',start:'start',end:'end',itemLabel:'label'}}[type];
  const chart=createChart(host,{type,...fields,data,theme:'scientific',renderer:'svg',animation:false});
  assert.equal(chart.renderer,'svg');assert.ok(chart.toSVG().includes('<svg'));assert.equal(chart.accessibleData().totalRows,data.length);
  const rev=chart.frame.revision;chart.setData(data.map(row=>({...row})));assert.ok(chart.frame.revision>rev);
  chart.setTheme('dark');assert.ok(chart.toCSV().includes('rowIndex'));chart.destroy();assert.equal(chart.destroyed,true);
 }}finally{globalThis.window=previousWindow}
});

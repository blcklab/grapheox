import test from 'node:test';
import assert from 'node:assert/strict';
import {createChart} from '../dist/browser/index.js';
import {createEngine,simpleSpec} from '../dist/core/index.js';
import {createDataTable,serializeDataTableCSV} from '../dist/accessibility/data-table.js';
import {dataView} from '../dist/data/view.js';
import {readableTicks} from '../dist/axes/readable.js';
import {frameToPNG} from '../dist/export/png.js';
import {renderSvgToString} from '../dist/renderers/svg.js';

class FakeElement {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;this.attributes=new Map();this.handlers=new Map();
    this.style={position:'',cssText:'',cursor:'',touchAction:''};this.clientWidth=480;this.clientHeight=320;this.textContent='';
  }
  setAttribute(k,v){this.attributes.set(k,v);}
  getAttribute(k){return this.attributes.get(k)??null;}
  removeAttribute(k){this.attributes.delete(k);}
  appendChild(c){c.parent=this;this.children.push(c);return c;}
  replaceChildren(...c){this.children=c;this.childNodes=this.children;for(const el of c)el.parent=this;}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent.childNodes=this.parent.children;}}
  addEventListener(k,v){this.handlers.set(k,v);}
  removeEventListener(k){this.handlers.delete(k);}
  querySelector(s){return s==='svg[data-grapheox]'?this.children.find(x=>x.tagName==='svg'):s==='canvas[data-grapheox]'?this.children.find(x=>x.tagName==='canvas'):null;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
}
function makeHost(){const doc={createElement(tag){return new FakeElement(tag,doc);},createElementNS(ns,tag){return new FakeElement(tag,doc,ns);}};return new FakeElement('div',doc);}
function withBrowser(fn){const previous=globalThis.window;globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};try{return fn();}finally{globalThis.window=previous;}}
function frame(){const engine=createEngine();try{return engine.compile(simpleSpec('line','time','value'),{main:[{time:1,value:2},{time:2,value:3}]},{size:{width:300,height:180,dpr:1},measureText:text=>({width:text.length*7,ascent:9,descent:3})}).frame;}finally{engine.dispose();}}

test('accessible data extracts only fields referenced in layers and retains original row indices',()=>{
  const spec={layers:[{id:'line',type:'line',x:'x',y:'y'}]};
  const table=createDataTable(spec,{main:dataView([{x:1,y:2,private:'secret'},{x:3,y:4,private:'hidden'},{x:5,y:6,private:'hidden'}])},2);
  assert.deepEqual(table.columns,['x','y']);assert.deepEqual(table.rows.map(r=>r.index),[1,2]);
  assert.equal(table.truncated,true);assert.equal(table.totalRows,3);assert.equal(JSON.stringify(table).includes('secret'),false);
  assert.throws(()=>createDataTable(spec,{main:dataView([])},0),/maxRows/);
});

test('CSV quotes all values and guards spreadsheet formulas while preserving ordinary negatives',()=>{
  const spec={layers:[{id:'dots',type:'scatter',x:'name',y:'amount'}]};
  const table=createDataTable(spec,{main:dataView([{name:'=HYPERLINK("evil")',amount:-4},{name:'@SUM(1,1)',amount:1.5},{name:'safe, "quotes"\nnew line',amount:0}])},100,false);
  const csv=serializeDataTableCSV(table);
  assert.match(csv,/"'=HYPERLINK\(""evil""\)"/);
  assert.match(csv,/"'@SUM\(1,1\)"/);
  assert.match(csv,/"-4"/);assert.match(csv,/"safe, ""quotes""\nnew line"/);
  assert.equal(csv.split('\r\n').length>=4,true);
});

test('responsive labels never overlap given measured text widths',()=>{
  const ticks=[0,20,40,60,80,100].map(position=>({value:position,label:`long-label-${position}`,position}));
  const measure=text=>({width:text.length*6,ascent:8,descent:3});
  const shown=readableTicks(ticks,'x','12px sans-serif',measure);
  assert.ok(shown.length<ticks.length);
  for(let i=1;i<shown.length;i++){
    const prev=shown[i-1],next=shown[i];
    assert.ok(next.position-prev.position>=measure(prev.label).width/2+measure(next.label).width/2+6);
  }
  assert.ok(readableTicks(ticks,'y','12px sans-serif',measure).length>shown.length);
});

test('SVG clip IDs are unique for separate exports; explicit prefixes are reproducible',()=>{
  const f=frame();const first=renderSvgToString(f),second=renderSvgToString(f);
  const id=s=>s.match(/<clipPath id="([^"]+)"/)[1];
  assert.notEqual(id(first),id(second));
  assert.equal(renderSvgToString(f,{idPrefix:'stable'}),renderSvgToString(f,{idPrefix:'stable'}));
});

test('PNG export rasterizes the same scene with requested DPI and rejects oversized output',async()=>{
  const calls=[];
  const context=new Proxy({globalAlpha:1},{get(target,key){return key in target?target[key]:(...args)=>{calls.push([key,...args]);};},set(target,key,value){target[key]=value;return true;}});
  let canvas;
  const doc={createElement(tag){assert.equal(tag,'canvas');canvas={width:0,height:0,getContext:t=>t==='2d'?context:null,toBlob(callback,mime){assert.equal(mime,'image/png');callback(new Blob(['png'],{type:'image/png'}));}};return canvas;}};
  const blob=await frameToPNG(frame(),doc,{scale:2});
  assert.equal(blob.type,'image/png');assert.equal(canvas.width,600);assert.equal(canvas.height,360);
  assert.ok(calls.some(x=>x[0]==='setTransform'&&x[1]===2));
  await assert.rejects(()=>frameToPNG(frame(),doc,{scale:100}),/scale/);
  await assert.rejects(()=>frameToPNG({...frame(),size:{width:30000,height:200,dpr:1}},doc),/dimensions/);
});

test('browser chart exposes accessible table, guarded complete CSV, and clean teardown',()=>withBrowser(()=>{
  const host=makeHost();
  const chart=createChart(host,{type:'scatter',x:'x',y:'y',data:[{x:'A',y:1},{x:'B',y:2},{x:'C',y:3}],accessibility:{description:'Three independent results',maxRows:2},interactions:{zoom:true,pan:true},animation:false});
  assert.equal(host.children.filter(c=>c.tagName==='table').length,1);
  const table=host.children.find(c=>c.tagName==='table');
  assert.equal(table.children[2].children.length,2);
  assert.equal(chart.accessibleData(2).totalRows,3);
  assert.match(chart.toCSV(),/"main","2","C","3"/);
  assert.throws(()=>chart.toCSV({maxRows:2}),/row limit/);
  assert.ok(chart.element.getAttribute('aria-keyshortcuts').includes('ArrowLeft'));
  assert.equal(chart.element.getAttribute('aria-description'),'Three independent results');
  chart.setData([{x:'Z',y:6}]);
  assert.equal(table.children[2].children.length,1);
  chart.destroy();assert.equal(host.children.length,0);
  assert.throws(()=>chart.toCSV(),/destroyed/);
}));

test('streaming accessible table reflects retained latest rows rather than discarded samples',()=>withBrowser(()=>{
  const host=makeHost();
  const chart=createChart(host,{type:'line',x:'t',y:'v',data:[],streaming:{maxPoints:3,maxFPS:30},animation:false,accessibility:{maxRows:2}});
  chart.appendBatch([{t:1,v:1},{t:2,v:2},{t:3,v:3},{t:4,v:4}]);chart.flushStream();
  assert.deepEqual(chart.accessibleData().rows.map(r=>r.values[0]),[3,4]);
  assert.equal(chart.streamStats().length,3);
  chart.destroy();
}));


test('chart input is copied at mount and only changes through setData',()=>withBrowser(()=>{
  const input=[{x:1,y:2},{x:2,y:3}];
  const chart=createChart(makeHost(),{type:'line',x:'x',y:'y',data:input,animation:false});
  input[0].y=900;
  chart.render();
  assert.match(chart.toCSV(),/"main","0","1","2"/);
  chart.setData(input);
  assert.match(chart.toCSV(),/"main","0","1","900"/);
  chart.destroy();
}));

test('chart.toPNG creates image/png Blob through browser controller',async()=>{
  const host=makeHost();
  const doc=host.ownerDocument;
  const prior=doc.createElement;
  const context=new Proxy({globalAlpha:1},{get(target,key){return key in target?target[key]:()=>{};},set(target,key,value){target[key]=value;return true;}});
  doc.createElement=tag=>tag==='canvas'?{width:0,height:0,getContext:()=>context,toBlob:callback=>callback(new Blob(['data'],{type:'image/png'}))}:prior(tag);
  const chart=createChart(host,{type:'line',x:'x',y:'y',data:[{x:1,y:2}],animation:false});
  try{const blob=await chart.toPNG({scale:1.5});assert.equal(blob.type,'image/png');}
  finally{chart.destroy();}
});

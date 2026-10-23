import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {polarPoint,isRadialMark} from '../dist/polar/index.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {createDataTable} from '../dist/core/index.js';
import {dataView} from '../dist/data/view.js';
const measure=s=>({width:s.length*7,ascent:9,descent:3});
const size={width:640,height:420,dpr:2};
const rows=[{category:'A',value:25},{category:'B',value:50},{category:'C',value:75},{category:'D',value:100},{category:'E',value:45}];
const radialRows=[{angle:0,value:10},{angle:90,value:20},{angle:180,value:15},{angle:270,value:25}];
const polarSet=new Set(['radar','polar-area','radial-bar','radial-area']);
function compile(type,data=type==='radial-area'?radialRows:rows,props={},settings={}){
  const engine=createEngine();try{
    const layer={id:'radial',type,...(type==='radial-area'?{angle:'angle'}:{category:'category'}),value:'value',...props};
    return engine.compile({layers:[layer],theme:'scientific',...settings},{main:data},{size,measureText:measure});
  }finally{engine.dispose();}
}
const marks=frame=>frame.nodes.find(n=>n.id==='radial:marks').children;
class FakeCtx{constructor(){this.ops=[];this.globalAlpha=1}save(){}restore(){}setTransform(){}clearRect(){}fillRect(){}strokeRect(){}
  beginPath(){this.ops.push('begin')}moveTo(){}arc(...args){this.ops.push(['arc',...args])}lineTo(){}closePath(){}fill(){this.ops.push('fill')}stroke(){this.ops.push('stroke')}fillText(){} }
test('four new radial mark families share DOM-free API and both renderer primitives',()=>{
  for(const type of polarSet){
    assert.ok(isRadialMark(type));
    const frame=compile(type).frame;
    const m=marks(frame);assert.ok(m.length>0,type);
    const svg=renderSvgToString(frame,{idPrefix:'radial-test'});
    assert.match(svg,/<svg/);assert.match(svg,/radial:marks/);
    const ctx=new FakeCtx();renderCanvasFrame(ctx,frame);
    assert.ok(ctx.ops.includes('fill'),`${type} should paint Canvas`);
    assert.ok(frame.nodes.some(n=>n.id==='radial:grid:ring:1'));
    assert.ok(!frame.nodes.some(n=>n.id==='axis:x'));
    if(type==='polar-area'||type==='radial-bar')assert.equal(m.filter(n=>n.kind==='sector').length,5);
    else assert.ok(m.some(n=>n.kind==='point-batch'));
  }
});
test('polar area radius encodes annular area, while radial bar radius encodes length',()=>{
  const pa=marks(compile('polar-area',rows,{innerRadius:0,padAngle:0}).frame);
  const rb=marks(compile('radial-bar',rows,{innerRadius:0,padAngle:0}).frame);
  const radiusRatio=(pa[0].outerRadius/pa[3].outerRadius);
  assert.ok(Math.abs(radiusRatio-.5)<1e-10);
  assert.ok(Math.abs(rb[0].outerRadius/rb[3].outerRadius-.25)<1e-10);
  const a1=pa[0].outerRadius**2-pa[0].innerRadius**2,a4=pa[3].outerRadius**2-pa[3].innerRadius**2;
  assert.ok(Math.abs(a1/a4-.25)<1e-10);
});
test('radial area respects angular ordering and original indices, with exact markers',()=>{
  const shuffled=[{angle:270,value:25},{angle:0,value:10},{angle:180,value:15},{angle:90,value:20}];
  const frame=compile('radial-area',shuffled).frame;
  const batch=marks(frame).find(n=>n.kind==='point-batch');
  assert.deepEqual([...batch.indices],[1,3,2,0]);
  const pick=createPickIndex(frame);
  for(let i=0;i<batch.indices.length;i++){
    const hit=pick.hitTest({x:batch.xy[2*i],y:batch.xy[2*i+1]});
    assert.equal(hit.layerId,'radial');assert.equal(hit.datumIndex,batch.indices[i]);
  }
});
test('radar supports layered aligned series with stable individual metadata',()=>{
  const e=createEngine();try{
    const model=e.compile({layers:[
      {id:'research',type:'radar',category:'category',value:'value',maxValue:100,color:'#66cfee'},
      {id:'engineering',type:'radar',dataId:'other',category:'category',value:'value',maxValue:100,color:'#efb874'}
    ],theme:'scientific'}, {main:rows,other:rows.map((r,i)=>({...r,value:100-15*i}))},{size,measureText:measure});
    assert.equal(marks(model.frame).filter(n=>n.kind==='point-batch').length,2);
    assert.equal(model.frame.pickMetadata.get('engineering').dataId,'other');
    assert.ok(model.frame.nodes.some(n=>n.id==='radial:legend:text:1'));
    const second=marks(model.frame).find(n=>n.id==='engineering:points');
    const hit=createPickIndex(model.frame).hitTest({x:second.xy[0],y:second.xy[1]});
    assert.ok(hit&&['engineering','research'].includes(hit.layerId));
  }finally{e.dispose()}
});
test('radar rejects inconsistent category alignment across layers',()=>{
  const e=createEngine();try{
    assert.throws(()=>e.compile({layers:[
      {id:'a',type:'radar',category:'category',value:'value'},
      {id:'b',type:'radar',dataId:'other',category:'category',value:'value'}
    ]},{main:rows,other:[...rows].reverse()},{size,measureText:measure}),/share categories/);
  }finally{e.dispose()}
});
test('radial options, axes, values and coordinate system mixing fail explicitly',()=>{
  for(const type of polarSet){
    assert.throws(()=>compile(type,undefined,{maxValue:0}),/maxValue/);
    assert.throws(()=>compile(type,undefined,{maxValue:5}),/maxValue/);
    assert.throws(()=>compile(type,undefined,{startAngle:Infinity}),/JSON-safe/);
    assert.throws(()=>compile(type,undefined,{showGrid:'yes'}),/showGrid/);
    assert.throws(()=>compile(type,undefined,{}, {axes:{x:{scale:{type:'linear'}}}}),/Cartesian axes/);
    assert.throws(()=>compile(type,undefined,{}, {interactions:{zoom:true}}),/Cartesian zoom/);
  }
  assert.throws(()=>compile('polar-area',rows,{innerRadius:1.01}),/innerRadius/);
  assert.throws(()=>compile('radial-bar',rows,{padAngle:-3}),/padAngle/);
  assert.throws(()=>compile('radar',[{category:'A',value:4},{category:'A',value:5}]),/Duplicate radial category/);
  assert.throws(()=>compile('radial-area',[{angle:0,value:4},{angle:360,value:5}]),/unique modulo/);
  assert.throws(()=>compile('radar',[{category:'A',value:-3}]),/negative/);
  assert.throws(()=>compile('polar-area',[{category:'A',value:'bad'}]),/finite number/);
  const e=createEngine();try{
    assert.throws(()=>e.compile({layers:[{id:'polar',type:'radial-bar',category:'category',value:'value'},{id:'bar',type:'bar',x:'category',y:'value'}]},{main:rows},{size,measureText:measure}),/cannot mix/);
  }finally{e.dispose()}
});
test('zero/missing data do not create sectors or fabricate misleading zero values',()=>{
  const frame=compile('polar-area',[{category:'A',value:0},{category:'B',value:null}]).frame;
  assert.equal(marks(frame).length,0);
  assert.match(renderSvgToString(frame),/No data/);
  const radar=marks(compile('radar',[{category:'A',value:1},{category:'B',value:null},{category:'C',value:2},{category:'D',value:3}]).frame);
  assert.ok(!radar.some(n=>n.id==='radial:region'));
  assert.equal(radar.find(n=>n.kind==='point-batch').indices.length,3);
});
test('radial sectors pick the original data row, respect the center hole and animate',()=>{
  const initial=compile('radial-bar',rows,{innerRadius:.3,maxValue:100}).frame;
  const newFrame=compile('radial-bar',rows.map(r=>({...r,value:r.value*.7})),{innerRadius:.3,maxValue:100}).frame;
  const first=marks(initial)[0],point=polarPoint(first.center,(first.innerRadius+first.outerRadius)/2,(first.startAngle+first.endAngle)/2);
  assert.equal(createPickIndex(initial).hitTest(point).datumIndex,0);
  assert.equal(createPickIndex(initial).hitTest(first.center),null);
  const intermediate=interpolateFrames(initial,newFrame,.5);
  const radius=marks(intermediate)[0].outerRadius;
  assert.ok(radius<first.outerRadius && radius>marks(newFrame)[0].outerRadius);
  assert.equal(marks(initial)[0].outerRadius,first.outerRadius);
});
test('new radial chart accessibility only reveals referenced columns',()=>{
  const data=[{category:'A',value:12,secret:'private'}];
  const table=createDataTable({layers:[{id:'radar',type:'radar',category:'category',value:'value'}]}, {main:dataView(data)});
  assert.deepEqual(table.columns,['category','value']);
  const angles=createDataTable({layers:[{id:'radial',type:'radial-area',angle:'angle',value:'value'}]}, {main:dataView([{angle:5,value:7,secret:'private'}])});
  assert.deepEqual(angles.columns,['angle','value']);
});

test('radial area defaults to cyclic closure and supports explicitly open sector fans',()=>{
  const closed=marks(compile('radial-area').frame);
  const regionClosed=closed.find(n=>n.id==='radial:region');
  assert.ok(regionClosed.d.startsWith('M'));
  assert.ok(!regionClosed.d.includes('M320,214'), 'cyclic filled polygon does not invent an origin sample');
  const open=marks(compile('radial-area',radialRows,{closeLoop:false}).frame);
  const center=marks(compile('radial-area').frame).find(n=>n.kind==='point-batch');
  assert.ok(open.find(n=>n.kind==='polyline').xy.length<center.xy.length+4);
  assert.throws(()=>compile('radial-area',radialRows,{closeLoop:'yes'}),/closeLoop/);
});

// Browser controller smoke in an isolated DOM harness; full native-browser testing remains a release gate.
class FakeBrowserCanvas extends FakeCtx {
  measureText(text){return {width:String(text).length*7,actualBoundingBoxAscent:9,actualBoundingBoxDescent:3}}
  rect(){} clip(){}translate(){}rotate(){}setLineDash(){}
}
class FakeElement {
  constructor(tag,doc,ns='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=ns;this.children=[];this.childNodes=this.children;this.parent=null;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',maxWidth:'',display:'',touchAction:'',cursor:''};
    this.clientWidth=640;this.clientHeight=420;this.textContent='';this.width=0;this.height=0;
    this.ctx=tag==='canvas'?new FakeBrowserCanvas():null;
  }
  getContext(){return this.ctx}
  setAttribute(k,v){this.attributes.set(k,String(v))}removeAttribute(k){this.attributes.delete(k)}getAttribute(k){return this.attributes.get(k)??null}
  appendChild(el){el.parent=this;this.children.push(el);return el}
  replaceChildren(...children){this.children=children;this.childNodes=children;for(const child of children)child.parent=this}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)}
  addEventListener(event,callback){this.handlers.set(event,callback)}removeEventListener(event){this.handlers.delete(event)}
  querySelector(sel){return this.children.find(n=>n.tagName===sel.split('[')[0])??null}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
}
const browserHost=()=>{const doc={createElementNS(ns,name){return new FakeElement(name,doc,ns)},createElement(name){return new FakeElement(name,doc)}};return new FakeElement('div',doc)};
import {createChart} from '../dist/browser/index.js';

test('M8.4 browser controller mounts four radial types on SVG/Canvas, selects original rows and updates',()=>{
  const oldWindow=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    for(const mode of ['svg','canvas'])for(const type of polarSet){
      const el=browserHost();
      const input=type==='radial-area'?radialRows:rows;
      const chart=createChart(el,{type,data:input,renderer:mode,theme:'scientific',animation:false});
      assert.equal(chart.renderer,mode);
      assert.equal(chart.accessibleData().columns.join(','),type==='radial-area'?'angle,value':'category,value');
      assert.ok(chart.toSVG().includes('radial:'));
      assert.equal(chart.zoomAt(1.2),false);
      assert.equal(chart.panBy(5,5),false);
      assert.equal(chart.screenToData({x:200,y:200}),null);
      const nodes=marks(chart.frame);
      const marked=nodes.find(n=>n.kind==='sector')??nodes.find(n=>n.kind==='point-batch');
      const p=marked.kind==='sector'?polarPoint(marked.center,(marked.innerRadius+marked.outerRadius)/2,(marked.startAngle+marked.endAngle)/2):{x:marked.xy[0],y:marked.xy[1]};
      const selected=[];chart.on('pointactivate',e=>selected.push(e.hit.datumIndex));
      chart.element.handlers.get('click')({clientX:p.x,clientY:p.y});
      assert.equal(selected.length,1,`${mode}/${type} picks marks`);
      const revision=chart.frame.revision;
      chart.setData(input.map((r,i)=>({...r,value:Math.max(1,r.value-i)})));
      assert.ok(chart.frame.revision>revision);
      chart.setTheme('dark');
      assert.ok(chart.toCSV().includes('value'));
      chart.destroy();assert.equal(chart.destroyed,true);
    }
  }finally{globalThis.window=oldWindow;}
});

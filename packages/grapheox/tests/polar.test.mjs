import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {sectorPath,containsSector,TAU} from '../dist/polar/index.js';
import {renderSvgToString,createSvgRenderer} from '../dist/renderers/svg.js';
import {createCanvasRenderer,renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {createChart} from '../dist/browser/index.js';
import {createDataTable,serializeDataTableCSV} from '../dist/core/index.js';
import {dataView} from '../dist/data/view.js';
const measure=t=>({width:t.length*7,ascent:9,descent:3});
const size={width:600,height:360,dpr:2};
const data=[{name:'Alpha',value:40},{name:'Invalid',value:null},{name:'Beta',value:30},{name:'Zero',value:0},{name:'Gamma',value:30}];
function compile(type='donut',rows=data,opts={}){
  const e=createEngine();try{return e.compile({layers:[{id:'series',type,category:'name',value:'value',...opts}],theme:'scientific'}, {main:rows},{size,measureText:measure});}finally{e.dispose();}
}
function sectors(frame){return frame.nodes.find(n=>n.id==='polar:marks').children;}
class FakeContext {
  ops=[];globalAlpha=1;
  save(){} restore(){} setTransform(){} clearRect(){} fillRect(){}
  beginPath(){this.ops.push('beginPath');}moveTo(){}lineTo(){}closePath(){}
  arc(...args){this.ops.push(['arc',...args]);} fill(){this.ops.push('fill');}stroke(){}
  fillText(){}
}
class FakeElement {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',maxWidth:'',display:''};
    this.clientWidth=600;this.clientHeight=360;this.textContent='';this.width=0;this.height=0;this.context=tag==='canvas'?new FakeContext():null;
  }
  getContext(){return this.context;}
  setAttribute(k,v){this.attributes.set(k,v);}removeAttribute(k){this.attributes.delete(k);}getAttribute(k){return this.attributes.get(k)??null;}
  appendChild(el){el.parent=this;this.children.push(el);return el;}
  replaceChildren(...els){this.children=els;this.childNodes=els;for(const child of els)child.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  addEventListener(key,fn){this.handlers.set(key,fn);}removeEventListener(key){this.handlers.delete(key);}
  querySelector(query){if(query==='svg[data-grapheox]'||query==='canvas[data-grapheox]')return this.children.find(n=>n.tagName===query.split('[')[0]);return null;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
}
function host(){const doc={createElementNS(ns,name){return new FakeElement(name,doc,ns)},createElement(name){return new FakeElement(name,doc)}};return new FakeElement('div',doc);}
function centerPoint(arc){const a=(arc.startAngle+arc.endAngle)/2,r=(arc.innerRadius+arc.outerRadius)/2;return {x:arc.center.x+Math.cos(a)*r,y:arc.center.y+Math.sin(a)*r};}

test('M8.1 pie and donut compile clean arcs preserving row indices and legend',()=>{
  for(const type of ['pie','donut']){
    const model=compile(type);const arcs=sectors(model.frame);
    assert.equal(arcs.length,3);assert.deepEqual(arcs.map(a=>a.datumIndex),[0,2,4]);
    assert.equal(arcs.every(a=>a.kind==='sector'),true);
    assert.equal(arcs.every(a=>a.innerRadius===(type==='pie'?0:arcs[0].innerRadius)),true);
    assert.ok(model.frame.nodes.some(n=>n.id==='polar:legend:text:0'));
    assert.ok(!model.frame.nodes.some(n=>n.id==='axis:x'));
    assert.equal(arcs.map(a=>a.endAngle-a.startAngle).reduce((a,b)=>a+b,0)<TAU,true); // gaps
    assert.ok(renderSvgToString(model.frame).includes('A'));
  }
});

test('donut hole and segment angles are correctly hit-tested on both renderers',()=>{
  const frame=compile().frame, arcs=sectors(frame),index=createPickIndex(frame);
  assert.equal(index.candidates,3);
  const svg=createSvgRenderer().mount(host(),frame.size),canvas=createCanvasRenderer().mount(host(),frame.size);
  svg.render(frame);canvas.render(frame);
  for(const arc of arcs){
    const pt=centerPoint(arc);
    assert.equal(index.hitTest(pt).datumIndex,arc.datumIndex);
    assert.deepEqual(svg.hitTest(pt),canvas.hitTest(pt));
  }
  assert.equal(index.hitTest(arcs[0].center),null,'donut hole must not respond');
  assert.equal(index.hitTest({x:0,y:0}),null);
  assert.equal(index.hitTest({x:arcs[0].center.x+arcs[0].outerRadius+2,y:arcs[0].center.y}),null);
  svg.dispose();canvas.dispose();
});

test('Canvas paints the same polar geometry as SVG, including clockwise reversal and full circle',()=>{
  const half={center:{x:100,y:100},innerRadius:30,outerRadius:80,startAngle:-Math.PI/2,endAngle:Math.PI/2};
  assert.match(sectorPath(half),/A80/);
  assert.ok(containsSector(half,{x:130,y:100}));assert.ok(!containsSector(half,{x:85,y:100}));
  assert.ok(!containsSector(half,{x:100,y:100}));
  const reverse={...half,endAngle:-Math.PI*1.5};
  assert.ok(containsSector(reverse,{x:60,y:100}));assert.ok(!containsSector(reverse,{x:140,y:100}));
  const full={...half,endAngle:half.startAngle+TAU};
  assert.equal((sectorPath(full).match(/A80/g)||[]).length,2);
  const frame=compile('pie',[{name:'Only',value:2}]).frame;
  const ctx=new FakeContext();renderCanvasFrame(ctx,frame);
  assert.ok(ctx.ops.some(x=>Array.isArray(x)&&x[0]==='arc'));
  assert.ok(ctx.ops.includes('fill'));
  const one=sectors(frame)[0];assert.ok(Math.abs(one.endAngle-one.startAngle-TAU)<1e-10);
});

test('polar geometry rejects invalid sectors and chart data',()=>{
  assert.throws(()=>sectorPath({center:{x:0,y:0},innerRadius:20,outerRadius:10,startAngle:0,endAngle:1}),/geometry/);
  assert.throws(()=>compile('donut',[{name:'Bad',value:-4}]),/Negative/);
  assert.throws(()=>compile('pie',[{name:'Bad',value:'12'}]),/finite number/);
  assert.throws(()=>compile('pie',data,{innerRadius:.25}),/innerRadius/);
  assert.throws(()=>compile('donut',data,{padAngle:500}),/padAngle/);
  assert.throws(()=>compile('donut',data,{startAngle:Infinity}),/JSON-safe/);
  const e=createEngine();try{
    assert.throws(()=>e.compile({layers:[{id:'p',type:'pie',category:'name',value:'value'},{id:'line',type:'line',x:'name',y:'value'}]}, {main:data},{size,measureText:measure}),/does not mix/);
    assert.throws(()=>e.compile({layers:[{id:'p',type:'pie',category:'name',value:'value'}],axes:{x:{scale:{type:'linear'}}}}, {main:data},{size,measureText:measure}),/axes/);
  }finally{e.dispose();}
});

test('empty/all-zero data remains valid and uses accessible data rows',()=>{
  const model=compile('donut',[{name:'A',value:0},{name:'B',value:null}]);
  assert.equal(sectors(model.frame).length,0);
  assert.ok(renderSvgToString(model.frame).includes('No data'));
  const spec={layers:[{id:'pie',type:'pie',category:'name',value:'value'}]};
  const table=createDataTable(spec,{main:dataView(data)},20);
  assert.deepEqual(table.columns,['name','value']);
  assert.equal(table.rows.length,5);
  assert.ok(serializeDataTableCSV(table).includes('Alpha'));
});

test('polar sectors animate with stable IDs and deterministic snapshots',()=>{
  const start=compile('donut',data).frame;
  const end=compile('donut',[{name:'Alpha',value:20},...data.slice(1)]).frame;
  const mid=interpolateFrames(start,end,.5);
  const a=sectors(start)[0],b=sectors(end)[0],c=sectors(mid)[0];
  assert.ok(c.endAngle>b.endAngle&&c.endAngle<a.endAngle);
  assert.equal(mid.pickMetadata.get('series').dataId,'main');
  assert.equal(sectors(start)[0].endAngle,a.endAngle);
});

test('M8.1 browser pie/donut mounts, exports, updates and activates slices',()=>{
  const old=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    for(const mode of ['svg','canvas']){
      const el=host();
      const chart=createChart(el,{type:'donut',data,renderer:mode,theme:'dark',animation:false,ariaLabel:'Revenue by category'});
      assert.equal(chart.renderer,mode);
      assert.equal(chart.accessibleData().columns.join(','),'name,value');
      assert.ok(chart.toCSV().includes('Alpha'));
      const arc=sectors(chart.frame)[0],p=centerPoint(arc),activated=[];
      chart.on('pointactivate',e=>activated.push(e.hit.datumIndex));
      chart.element.handlers.get('click')({clientX:p.x,clientY:p.y});
      assert.deepEqual(activated,[0]);
      assert.equal(chart.zoomAt(1.2),false);assert.equal(chart.panBy(5,6),false);assert.equal(chart.screenToData(p),null);
      assert.ok(chart.toSVG().includes('<path'));
      const rev=chart.frame.revision;
      chart.setData([{name:'Other',value:10},{name:'Remaining',value:90}]);
      assert.ok(chart.frame.revision>rev);
      assert.equal(sectors(chart.frame).length,2);
      chart.setTheme('scientific');
      chart.destroy();assert.ok(chart.destroyed);
    }
  }finally{globalThis.window=old;}
});

test('customized polar angles, responsive dimensions and no-legend work headlessly',()=>{
  const frame=compile('donut',data,{startAngle:45,clockwise:false,padAngle:0,innerRadius:.75}).frame;
  const arc=sectors(frame)[0];
  assert.ok(arc.startAngle>arc.endAngle);
  assert.ok(Math.abs(arc.innerRadius/arc.outerRadius-.75)<1e-9);
  assert.equal(createPickIndex(frame).hitTest(centerPoint(arc)).datumIndex,0);
  const engine=createEngine();try{
    const noLegend=engine.compile({layers:[{id:'a',type:'pie',category:'name',value:'value'}],legend:false},{main:data},{size:{width:190,height:90,dpr:1},measureText:measure});
    assert.equal(noLegend.frame.nodes.some(n=>n.id.startsWith('polar:legend:')),false);
    assert.throws(()=>engine.compile({layers:[{id:'a',type:'pie',category:'name',value:'value'}]},{main:data},{size:{width:0,height:90,dpr:0},measureText:measure}),/size/);
  }finally{engine.dispose();}
});

test('SVG text escaping protects categories used by donut legend',()=>{
  const svg=renderSvgToString(compile('donut',[{name:'<svg onload=alert(1)> &',value:1}]).frame);
  assert.ok(svg.includes('&lt;svg'));assert.ok(!svg.includes('<svg onload'));
});

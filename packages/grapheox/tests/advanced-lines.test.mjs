import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine, createDataTable} from '../dist/core/index.js';
import {splinePoints,stepPoints} from '../dist/curves/index.js';
import {stackedAreaRows} from '../dist/areas/index.js';
import {dataView} from '../dist/data/view.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {diffFrames} from '../dist/scene/scene.js';
const size={width:650,height:365,dpr:2};
const measure=text=>({width:text.length*7,ascent:10,descent:3});
const data=[{time:0,value:0,size:2,a:2,b:3},{time:1,value:2,size:9,a:4,b:-2},{time:2,value:1,size:20,a:-3,b:5},{time:3,value:3,size:80,a:5,b:2}];
function compile(type,extra={},rows=data){const e=createEngine();try{return e.compile({theme:'dark',layers:[{id:'series',type,x:'time',y:'value',...extra}]},{main:rows},{size,measureText:measure});}finally{e.dispose();}}
function marks(model){return model.frame.nodes.find(node=>node.id==='plot:marks').children;}
class FakeContext{globalAlpha=1;segments=0;markers=0;save(){}restore(){}beginPath(){}moveTo(){this.segments++;}lineTo(){this.segments++;}arc(){this.markers++;}closePath(){}fill(){}stroke(){}fillRect(){}strokeRect(){}rect(){}clip(){}setTransform(){}clearRect(){}fillText(){}}

test('spline interpolation preserves endpoints and monotonic sample runs without overshoot',()=>{
 const samples=[{x:0,y:0,index:1},{x:5,y:4,index:3},{x:10,y:6,index:5},{x:15,y:6,index:8}];
 const curve=splinePoints(samples);
 assert.equal(curve.xy[0],0);assert.equal(curve.xy.at(-2),15);assert.equal(curve.xy.at(-1),6);
 assert.equal(curve.indices[0],1);assert.equal(curve.indices.at(-1),8);
 for(let i=1;i<curve.xy.length/2;i++){
   assert.ok(curve.xy[i*2]>=curve.xy[i*2-2]);
   assert.ok(curve.xy[i*2+1]>=curve.xy[i*2-1]-1e-5 && curve.xy[i*2+1]<=6+1e-5);
 }
 assert.deepEqual([...splinePoints([{x:0,y:4,index:0},{x:1,y:3,index:1},{x:0,y:5,index:2}]).xy],[0,4,1,3,0,5]);
});
test('step positions generate correct corners and preserve original indices',()=>{
 const p=[{x:0,y:2,index:2},{x:10,y:8,index:6}];
 assert.deepEqual([...stepPoints(p,'after').xy],[0,2,10,2,10,8]);
 assert.deepEqual([...stepPoints(p,'before').xy],[0,2,0,8,10,8]);
 assert.deepEqual([...stepPoints(p,'middle').xy],[0,2,5,2,5,8,10,8]);
 assert.deepEqual([...stepPoints(p,'after').indices],[2,2,6]);
 assert.throws(()=>stepPoints(p,'invalid'),/step position/);
});
test('spline and step-line compile via the original polyline scene primitive',()=>{
 for(const type of ['spline','step-line']){
   const model=compile(type,{stepPosition:type==='step-line'?'middle':undefined}),[run]=marks(model);
   assert.equal(run.kind,'polyline');assert.ok(run.xy.length>data.length*2);assert.equal(run.indices.at(-1),3);
   const svg=renderSvgToString(model.frame);assert.ok(svg.includes('stroke-linejoin="round"'));assert.ok(!svg.includes('NaN'));
   const ctx=new FakeContext();renderCanvasFrame(ctx,model.frame);assert.ok(ctx.segments>1);
 }
});
test('curve gap splits contiguous runs and never joins missing measurements',()=>{
 const records=[{time:0,value:4},{time:1,value:5},{time:2,value:null},{time:3,value:7},{time:4,value:6}];
 for(const type of ['spline','step-line']){
  const runs=marks(compile(type,{},records));assert.equal(runs.length,2);
  assert.deepEqual(runs.map(r=>[r.indices[0],r.indices.at(-1)]),[[0,1],[3,4]]);
 }
});
test('bubble radii use area-proportional square-root mapping; zero and missing sizes skipped',()=>{
 const rows=[{time:0,value:1,size:1},{time:1,value:2,size:4},{time:2,value:3,size:16},{time:3,value:4,size:0},{time:4,value:5,size:null}];
 const bubble=marks(compile('bubble',{size:'size',symbol:'diamond',minRadius:4,maxRadius:20},rows))[0];
 assert.equal(bubble.kind,'point-batch');assert.deepEqual([...bubble.indices],[0,1,2]);
 assert.equal(bubble.symbol,'diamond');assert.equal(bubble.radii.length,3);assert.equal(bubble.radii[2],20);
 assert.ok(bubble.radii[0]<bubble.radii[1]&&bubble.radii[1]<bubble.radii[2]);
 assert.ok(Math.abs(bubble.radii[1]-(4+16*.5))<1e-6);
 const hit=createPickIndex(compile('bubble',{size:'size',minRadius:4,maxRadius:20},rows).frame).hitTest({x:bubble.xy[4],y:bubble.xy[5]});
 assert.equal(hit.datumIndex,2);
});
test('scatter symbols render as filled paths in SVG and vector shapes in Canvas',()=>{
 for(const symbol of ['circle','square','diamond','triangle','cross']){
  const model=compile('scatter',{symbol,radius:7}),svg=renderSvgToString(model.frame);
  assert.match(svg,/data-gox-node="series:points"/);
  const ctx=new FakeContext();renderCanvasFrame(ctx,model.frame);
  if(symbol==='circle')assert.ok(ctx.markers>=4);
  else assert.ok(ctx.segments>=data.length);
  const point=marks(model)[0];assert.equal(point.symbol,symbol);
 }
});
test('stacked area signed stream accumulation and gaps are deterministic',()=>{
 const rows=[{month:'A',a:5,b:2,c:-2},{month:'B',a:-3,b:4,c:-1},{month:'C',a:7,b:null,c:-1},{month:'D',a:2,b:2,c:-2}];
 const layout=stackedAreaRows({id:'area',type:'stacked-area',x:'month',series:['a','b','c']},dataView(rows));
 assert.deepEqual(layout[0].bands,[{low:0,high:5},{low:5,high:7},{low:-2,high:0}]);
 assert.deepEqual(layout[1].bands,[{low:-3,high:0},{low:0,high:4},{low:-4,high:-3}]);
 assert.equal(layout[2],null);assert.equal(layout[3].index,3);
 const model=compile('stacked-area',{x:'month',series:['a','b','c']},rows);
 const paths=marks(model).filter(n=>n.kind==='path');assert.equal(paths.length,3);
 assert.ok(model.coordinates.y.mapping.invert);
 assert.ok(renderSvgToString(model.frame).includes('series:area:0'));
 assert.equal(createDataTable({layers:[{id:'series',type:'stacked-area',x:'month',series:['a','b','c']}]},{main:dataView(rows)}).columns.length,4);
});
test('bubble and stacked area validity checks reject bad specs and sizes',()=>{
 assert.throws(()=>compile('bubble',{}),/Bubble size field/);
 assert.throws(()=>compile('bubble',{size:'size',maxRadius:0}),/radius range/);
 assert.throws(()=>compile('bubble',{size:'size',symbol:'hexagon'}),/scatter symbol/);
 assert.throws(()=>compile('bubble',{size:'size'},[{time:0,value:2,size:-1}]),/nonnegative/);
 assert.throws(()=>compile('scatter',{radius:-1}),/Scatter radius/);
 assert.throws(()=>compile('step-line',{stepPosition:'weird'}),/stepPosition/);
 assert.throws(()=>compile('stacked-area',{series:['a','a']}),/unique nonempty series/);
 assert.throws(()=>compile('stacked-area',{series:[]}),/unique nonempty series/);
});
test('bubble updates interpolate radii and do not alias source geometry',()=>{
 const first=compile('bubble',{size:'size',symbol:'square'});
 const next=compile('bubble',{size:'size',symbol:'square'},data.map(row=>({...row,size:row.size*2})));
 const a=marks(first)[0],b=marks(next)[0];
 assert.deepEqual([...a.radii],[...b.radii]); // relative scale should be invariant to global scaling
 const changed=compile('bubble',{size:'size',symbol:'square'},data.map((row,i)=>({...row,size:i===0?row.size*30:row.size})));
 const mid=interpolateFrames(first.frame,changed.frame,.5),z=marks({frame:mid})[0];
 assert.equal(z.radii.length,a.radii.length);assert.notDeepEqual([...z.radii],[...a.radii]);
 assert.ok(diffFrames(first.frame,changed.frame).addedOrUpdatedIds.includes('series:points'));
 const owned=marks(first)[0].radii[0];z.radii[0]=900;assert.equal(a.radii[0],owned);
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

test('browser simple spline, step, bubble, stacked area and scatter symbols update and export on SVG/Canvas',async()=>{
 const {createChart}=await import('../dist/browser/index.js');
 const prev=globalThis.window;
 globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{
  const configs=[
   {type:'spline',x:'time',y:'value'},
   {type:'step-line',x:'time',y:'value',stepPosition:'before'},
   {type:'bubble',x:'time',y:'value',size:'size',symbol:'triangle'},
   {type:'stacked-area',x:'time',series:['a','b']},
   {type:'scatter',x:'time',y:'value',symbol:'square',radius:7},
  ];
  for(const renderer of ['svg','canvas'])for(const config of configs){
   const chart=createChart(fakeHost(),{...config,data,renderer,animation:false,theme:'dark'});
   assert.equal(chart.renderer,renderer);
   assert.ok(chart.frame.nodes.find(n=>n.id==='plot:marks').children.length);
   assert.ok(chart.toSVG().includes('<svg'));
   if(config.type==='bubble')assert.equal(chart.accessibleData().columns.includes('size'),true);
   if(config.type==='stacked-area')assert.equal(chart.accessibleData().columns.includes('b'),true);
   chart.setData(data.slice(0,2));assert.ok(chart.frame.revision>1);
   chart.setTheme('scientific');chart.destroy();assert.equal(chart.destroyed,true);
  }
 }finally{if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
});

test('automatically padded domains keep large bubble glyphs within the plot',()=>{
 const m=compile('bubble',{size:'size',maxRadius:25,minRadius:4});
 const plot=m.coordinates.plot,points=marks(m)[0];
 for(let i=0;i<points.xy.length;i+=2){
  const radius=points.radii[i/2];
  assert.ok(points.xy[i]-radius>=plot.x-1,`left glyph ${i/2}`);
  assert.ok(points.xy[i]+radius<=plot.x+plot.width+1,`right glyph ${i/2}`);
  assert.ok(points.xy[i+1]-radius>=plot.y-1,`top glyph ${i/2}`);
  assert.ok(points.xy[i+1]+radius<=plot.y+plot.height+1,`bottom glyph ${i/2}`);
 }
});

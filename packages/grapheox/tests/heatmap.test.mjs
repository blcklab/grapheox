import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {createColorScale,correlationMatrix} from '../dist/heatmap/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {diffFrames} from '../dist/scene/scene.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {createDataTable} from '../dist/accessibility/data-table.js';
import {dataView} from '../dist/data/view.js';
const size={width:560,height:370,dpr:2};
const measure=text=>({width:text.length*7,ascent:10,descent:3});
const rows=[{x:'A',y:'North',value:1,secret:'hidden'}, {x:'B',y:'North',value:2,secret:'hidden'},
  {x:'A',y:'South',value:-2,secret:'hidden'}, {x:'B',y:'South',value:null,secret:'hidden'}];
const spec=(extra={},kind='heatmap')=>({theme:'scientific',layers:[{id:'heat',type:kind,x:'x',y:'y',value:'value',...extra}]});
function compile(data=rows,extra={},kind='heatmap',top={}){const engine=createEngine();try{return engine.compile({...spec(extra,kind),...top},{main:data},{size,measureText:measure});}finally{engine.dispose();}}
const batch=f=>f.nodes.find(n=>n.id==='plot:marks').children.find(n=>n.kind==='cell-batch');
class FakeCtx{constructor(){this.globalAlpha=1;this.fills=[];}save(){}restore(){}setTransform(){}clearRect(){}strokeRect(){}beginPath(){}moveTo(){}lineTo(){}closePath(){}fill(){}stroke(){}arc(){}fillText(){}translate(){}rotate(){}rect(){}clip(){}
fillRect(x,y,w,h){this.fills.push([x,y,w,h,this.fillStyle]);}}
test('sequential, diverging and custom color scales clamp, validate and handle nulls',()=>{
  const scale=createColorScale([-5,0,5],{palette:'diverging',domain:[-5,5],center:0,missingColor:'#abcdef'});
  assert.equal(scale.map(-1e9),scale.stops[0]);assert.equal(scale.map(1e9),scale.stops.at(-1));
  assert.equal(scale.map(null),'#abcdef');assert.equal(scale.map(0),'#f4f5f6');
  const custom=createColorScale([0,10],{palette:['#000000','#ffffff']});assert.equal(custom.map(5),'#808080');
  assert.equal(createColorScale([]).map(0),'#440154');
  assert.throws(()=>createColorScale([1],{domain:[2,1]}),/domain/);
  assert.throws(()=>createColorScale([1],{palette:['#123456','red']}),/palette/);
  assert.throws(()=>createColorScale([1],{missingColor:'url(javascript:1)'}),/missingColor/);
  assert.throws(()=>createColorScale([1],{center:5,domain:[0,1]}),/center/);
});
test('heatmap and matrix compile one batched scene node and a separate color legend',()=>{
  for(const kind of ['heatmap','matrix']){
    const model=compile(rows,{},kind);
    assert.equal(batch(model.frame).kind,'cell-batch');
    assert.deepEqual([...batch(model.frame).indices],[0,1,2,3]);
    assert.equal(batch(model.frame).rectangles.length,16);
    assert.ok(model.frame.nodes.find(n=>n.id==='heat:color-key:0'));
    assert.ok(!model.frame.nodes.find(n=>n.id==='plot:marks').children.some(n=>n.id.includes('color-key')));
    const svg=renderSvgToString(model.frame,{idPrefix:'heatmap-test'});
    assert.equal((svg.match(/<rect /g)??[]).length>=15,true);
    assert.ok(svg.includes('heat:cells'));
    assert.equal(model.coordinates.x.spec.type,'band');assert.equal(model.coordinates.y.spec.type,'band');
  }
});
test('heatmap picking preserves original indices and respects cell gaps and missing values',()=>{
  const frame=compile().frame,b=batch(frame),index=createPickIndex(frame);
  for(let i=0;i<b.indices.length;i++){
    const j=i*4;
    const p={x:b.rectangles[j]+b.rectangles[j+2]/2,y:b.rectangles[j+1]+b.rectangles[j+3]/2};
    const hit=index.hitTest(p);
    assert.equal(hit.layerId,'heat');assert.equal(hit.dataId,'main');assert.equal(hit.datumIndex,i);
  }
  assert.equal(index.hitTest({x:b.rectangles[0]-0.25,y:b.rectangles[1]+5}),null);
  assert.equal(index.candidates,4);
  assert.ok(/^#[\da-f]{6}$/.test(b.colors[3]));
});
test('explicit categorical order, rectangular geometry and missing data are supported',()=>{
  const axes={x:{scale:{type:'band',domain:['B','A'],padding:0}},y:{scale:{type:'band',domain:['South','North'],padding:0}}};
  const model=compile(rows,{cellGap:3},'matrix',{axes});const b=batch(model.frame);
  assert.ok(b.rectangles[4]<b.rectangles[0],'B is left of A');
  assert.ok(b.rectangles[9]<b.rectangles[1],'South is above North');
  assert.ok(b.rectangles[2]>10&&b.rectangles[3]>10);
  assert.throws(()=>compile(rows,{cellGap:30}),/cellGap/);
  assert.throws(()=>compile(rows,{},'heatmap',{axes:{x:{scale:{type:'linear'}}}}),/band scales/);
  assert.throws(()=>compile(rows,{},'heatmap',{layers:[spec().layers[0],{id:'line',type:'line',x:'x',y:'value'}]}),/cannot yet mix/);
});
test('heatmaps reject duplicate coordinates and invalid inputs atomically',()=>{
  assert.throws(()=>compile([...rows,{x:'A',y:'North',value:4}]),/Duplicate heatmap cell/);
  assert.throws(()=>compile(rows,{colors:{palette:['#000000','not-a-color']}}),/palette/);
  assert.throws(()=>compile(rows,{showColorLegend:'no'}),/showColorLegend/);
  assert.throws(()=>compile(rows,{colors:{domain:[2,1]}}),/domain/);
  const empty=compile([], {showColorLegend:false});assert.equal(batch(empty.frame).indices.length,0);
});
test('SVG and Canvas consume the same cell geometry and colors',()=>{
  const frame=compile().frame,b=batch(frame),ctx=new FakeCtx();renderCanvasFrame(ctx,frame);
  const cells=ctx.fills.filter(f=>f[2]===b.rectangles[2]&&f[3]===b.rectangles[3]);
  assert.equal(cells.length,4);for(let i=0;i<4;i++)assert.equal(cells[i][4],b.colors[i]);
  const svg=renderSvgToString(frame);for(const c of b.colors)assert.ok(svg.includes(`fill="${c}"`));
});
test('batched scene snapshots are detached and have deterministic diffs and animations',()=>{
  const first=compile(),second=compile(rows.map((r,i)=>({...r,value:(r.value??0)+i+1})),{colors:{domain:[-5,8]}});
  assert.ok(diffFrames(first.frame,second.frame).addedOrUpdatedIds.includes('heat:cells'));
  const f=interpolateFrames(first.frame,second.frame,.5);
  assert.notEqual(f.nodes,first.frame.nodes);assert.equal(batch(f).indices.length,4);
  const old=batch(first.frame).rectangles[0];batch(f).rectangles[0]=999;
  assert.equal(batch(first.frame).rectangles[0],old);
  assert.ok(!renderSvgToString(second.frame).includes('NaN'));
});
test('accessible matrix data includes only chart-referenced columns',()=>{
  const t=createDataTable(spec(),{main:dataView(rows)});
  assert.deepEqual(t.columns,['x','y','value']);assert.equal(t.rows.length,4);
  assert.ok(!JSON.stringify(t).includes('hidden'));
});
test('correlation matrix gives exact Pearson coefficients and pairwise sample sizes',()=>{
  const r=correlationMatrix([{a:1,b:2,c:3},{a:2,b:4,c:3},{a:3,b:6,c:3},{a:null,b:8,c:3}],['a','b','c']);
  assert.equal(r.length,9);
  assert.ok(Math.abs(r.find(c=>c.x==='b'&&c.y==='a').value-1)<1e-12);
  assert.ok(Math.abs(r.find(c=>c.x==='a'&&c.y==='b').value-1)<1e-12);
  assert.equal(r.find(c=>c.x==='a'&&c.y==='b').n,3);
  assert.equal(r.find(c=>c.x==='a'&&c.y==='c').value,null);
  assert.equal(r.find(c=>c.x==='b'&&c.y==='b').n,4);
  assert.throws(()=>correlationMatrix([],[]),/unique/);
  assert.throws(()=>correlationMatrix([{a:1}],['a','a']),/unique/);
});
test('dense 100x100 heatmap uses one scene node and original-row picking',()=>{
  const points=Array.from({length:10000},(_,i)=>({x:`C${i%100}`,y:`R${Math.floor(i/100)}`,value:Math.sin(i/17)}));
  const frame=compile(points,{showColorLegend:false}).frame;
  assert.equal(batch(frame).indices.length,10000);
  assert.equal(frame.nodes.find(n=>n.id==='plot:marks').children.length,1);
  const index=createPickIndex(frame),b=batch(frame),j=5050*4;
  assert.equal(index.hitTest({x:b.rectangles[j]+b.rectangles[j+2]/2,y:b.rectangles[j+1]+b.rectangles[j+3]/2}).datumIndex,5050);
});

class FakeBrowserContext extends FakeCtx{
  measureText(s){return {width:String(s).length*7,actualBoundingBoxAscent:9,actualBoundingBoxDescent:3}}
}
class FakeElement{
  constructor(tag,doc,ns='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=ns;this.children=[];this.childNodes=this.children;this.parent=null;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',maxWidth:'',display:'',touchAction:'',cursor:''};
    this.clientWidth=560;this.clientHeight=370;this.textContent='';this.width=0;this.height=0;
    this.ctx=tag==='canvas'?new FakeBrowserContext():null;
  }
  getContext(){return this.ctx}setAttribute(k,v){this.attributes.set(k,String(v))}getAttribute(k){return this.attributes.get(k)??null}removeAttribute(k){this.attributes.delete(k)}
  appendChild(el){el.parent=this;this.children.push(el);return el}replaceChildren(...els){this.children=els;this.childNodes=els;for(const el of els)el.parent=this}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}addEventListener(e,fn){this.handlers.set(e,fn)}removeEventListener(e){this.handlers.delete(e)}
  querySelector(q){return this.children.find(el=>el.tagName===q.split('[')[0])??null}getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
}
function browserHost(){const doc={createElementNS(ns,name){return new FakeElement(name,doc,ns)},createElement(name){return new FakeElement(name,doc)}};return new FakeElement('div',doc)}
test('browser simple heatmap/matrix supports both renderers, selection, themes, updates and clean disposal',async()=>{
  const {createChart}=await import('../dist/browser/index.js');
  const prev=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    for(const renderer of ['svg','canvas'])for(const type of ['heatmap','matrix']){
      const chart=createChart(browserHost(),{type,data:rows,renderer,theme:'dark',animation:false,colors:{palette:'diverging',domain:[-3,3],center:0}});
      assert.equal(chart.renderer,renderer);assert.equal(chart.accessibleData().columns.join(','),'x,y,value');
      const b=batch(chart.frame);const point={x:b.rectangles[0]+b.rectangles[2]/2,y:b.rectangles[1]+b.rectangles[3]/2};
      const indices=[];chart.on('pointactivate',e=>indices.push(e.hit.datumIndex));
      chart.element.handlers.get('click')({clientX:point.x,clientY:point.y});assert.deepEqual(indices,[0]);
      assert.ok(chart.toSVG().includes('heat:')||chart.toSVG().includes('series-0:cells'));
      assert.ok(chart.toCSV().includes('value'));
      const revision=chart.frame.revision;chart.setData(rows.map(r=>({...r,value:r.value===null?null:r.value+2})));
      assert.ok(chart.frame.revision>revision);chart.setTheme('scientific');chart.destroy();assert.equal(chart.destroyed,true);
    }
  }finally{if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
});
test('automatic renderer selects Canvas for 10k heatmap cells',async()=>{
  const {createChart}=await import('../dist/browser/index.js');
  const prev=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const dense=Array.from({length:10000},(_,i)=>({x:`C${i%100}`,y:`R${Math.floor(i/100)}`,value:Math.cos(i/100)}));
    const chart=createChart(browserHost(),{type:'heatmap',data:dense,renderer:'auto',showColorLegend:false,animation:false});
    assert.equal(chart.renderer,'canvas');chart.destroy();
  }finally{if(prev===undefined)delete globalThis.window;else globalThis.window=prev;}
});

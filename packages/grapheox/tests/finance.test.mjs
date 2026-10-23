import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {aggregateOHLC} from '../dist/finance/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {diffFrames} from '../dist/scene/scene.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {createDataTable} from '../dist/accessibility/data-table.js';
import {dataView} from '../dist/data/view.js';
const measure=text=>({width:String(text).length*7,ascent:10,descent:3});
const size={width:700,height:430,dpr:2};
const rows=[
 {time:'Mon',open:100,high:110,low:97,close:106,volume:1500,secret:'private'},
 {time:'Tue',open:106,high:112,low:101,close:102,volume:2200,secret:'private'},
 {time:'Wed',open:102,high:109,low:100,close:108,volume:1950,secret:'private'},
 {time:'Thu',open:108,high:112,low:105,close:108,volume:1700,secret:'private'},
];
const price={id:'price',type:'candlestick',x:'time',open:'open',high:'high',low:'low',close:'close'};
const volume={id:'vol',type:'volume',x:'time',volume:'volume',open:'open',close:'close'};
const spec={theme:'dark',layers:[price,volume]};
function compile(s=spec,d=rows){const engine=createEngine();try{return engine.compile(s,{main:d},{size,measureText:measure});}finally{engine.dispose();}}
const group=(model,id)=>model.frame.nodes.find(n=>n.id===id);
const candle=model=>group(model,'price:marks').children.find(n=>n.kind==='financial-batch');
const vol=model=>group(model,'volume:marks').children.find(n=>n.kind==='cell-batch');
class FakeCanvas{
 constructor(){this.globalAlpha=1;this.lines=0;this.rectangles=[];this.strokes=0;}
 save(){}restore(){}setTransform(){}clearRect(){}strokeRect(){}beginPath(){}moveTo(){}closePath(){}arc(){}fill(){}clip(){}rect(){}fillText(){}translate(){}rotate(){}
 lineTo(){this.lines++}stroke(){this.strokes++}fillRect(...r){this.rectangles.push(r)}
}
test('candlestick and volume share time scale but use independent vertical panels',()=>{
 const m=compile(),c=candle(m),v=vol(m);assert.equal(c.indices.length,4);assert.equal(v.indices.length,4);
 assert.equal(c.coordinates.length,24);assert.equal(v.rectangles.length,16);
 assert.ok(group(m,'volume:marks').clip.y > group(m,'price:marks').clip.y);
 assert.deepEqual([...c.indices],[0,1,2,3]);assert.deepEqual([...v.indices],[0,1,2,3]);
 assert.notEqual(m.coordinates.y.mapping.map(108),m.coordinates.y.mapping.map(102));
});
test('OHLC tick geometry and positive/negative/flat candle direction',()=>{
 const m=compile({layers:[{...price,type:'ohlc'}]}),c=candle(m);assert.equal(c.style,'ohlc');
 assert.ok(c.coordinates[4]<c.coordinates[3]);assert.ok(c.coordinates[10]>c.coordinates[9]);
 assert.equal(c.coordinates[22],c.coordinates[21]);
 const svg=renderSvgToString(m.frame);assert.match(svg,/price:candles/);assert.ok(svg.includes('M')&&svg.includes('L'));
 assert.match(svg,/#43C8A0/i);assert.match(svg,/#F07C82/i);
});
test('price high/low domain encompasses wick extrema; zero-volume is legitimate',()=>{
 const m=compile();assert.ok(m.coordinates.y.mapping.map(112)>=m.coordinates.plot.y);
 assert.ok(m.coordinates.y.mapping.map(97)<=m.coordinates.plot.y+m.coordinates.plot.height);
 const zero=compile(spec,rows.map(r=>({...r,volume:0})));assert.ok(vol(zero).rectangles.every(Number.isFinite));
});
test('invalid OHLC ranges, negative volumes and duplicate times are rejected',()=>{
 assert.throws(()=>compile(spec,rows.map((r,i)=>i===1?{...r,high:90}:r)),/Invalid OHLC/);
 assert.throws(()=>compile(spec,rows.map((r,i)=>i===1?{...r,volume:-1}:r)),/Volume/);
 assert.throws(()=>compile(spec,[...rows,rows[0]]),/Duplicate financial time/);
 assert.throws(()=>compile({layers:[price,{...price,id:'duplicate'}]}),/one price/);
 assert.throws(()=>compile({layers:[price,{id:'bad',type:'heatmap',x:'x',y:'y',value:'v'}]}),/only/);
 assert.throws(()=>compile({layers:[{...price,open:''}]}),/open field/);
 assert.throws(()=>compile({layers:[{...price,upColor:'url(javascript:1)'}]}),/financial upColor/);
});
test('rows with incomplete price tuples do not shift original picking indices',()=>{
 const changed=rows.map((r,i)=>i===1?{...r,high:null}:r),m=compile({layers:[price]},changed);
 const c=candle(m);assert.deepEqual([...c.indices],[0,2,3]);
 const j=6;const point={x:c.coordinates[j],y:(c.coordinates[j+1]+c.coordinates[j+2])/2};
 assert.equal(createPickIndex(m.frame).hitTest(point).datumIndex,2);
});
test('Canvas and SVG consume shared finance batches and volume rectangles',()=>{
 const m=compile();const svg=renderSvgToString(m.frame,{idPrefix:'finance-test'});
 assert.equal((svg.match(/stroke-width="1.4"/g)??[]).length,4);
 assert.ok(svg.includes('price:candles')&&svg.includes('vol:volumes'));
 const ctx=new FakeCanvas();renderCanvasFrame(ctx,m.frame);
 assert.ok(ctx.lines>=4&&ctx.strokes>=4);assert.ok(ctx.rectangles.length>=12);
});
test('financial batches interpolate without altering input or changing stable indices',()=>{
 const a=compile(),b=compile(spec,rows.map(r=>({...r,close:r.close+1,high:r.high+2})));
 assert.ok(diffFrames(a.frame,b.frame).addedOrUpdatedIds.includes('price:candles'));
 const mid=interpolateFrames(a.frame,b.frame,.5),c=candle({frame:mid});assert.ok(Math.abs(c.coordinates[4]-(candle(a).coordinates[4]+candle(b).coordinates[4])/2)<1e-3);
 const before=candle(a).coordinates[4];c.coordinates[4]=999;
 assert.equal(candle(a).coordinates[4],before);
});
test('finance data tables and CSV columns use OHLCV values but omit unrelated fields',()=>{
 const t=createDataTable(spec,{main:dataView(rows)});
 assert.deepEqual(t.columns,['time','open','high','low','close','volume']);assert.equal(t.rows.length,4);
 assert.ok(!JSON.stringify(t).includes('private'));
});
test('tick to OHLC aggregation preserves open, latest close, extrema and volume',()=>{
 const result=aggregateOHLC([{time:0,price:3,volume:2},{time:3,price:5,volume:4},{time:9,price:2,volume:6},{time:10,price:7,volume:3}],10);
 assert.deepEqual(result,[{time:0,open:3,high:5,low:2,close:2,volume:12},{time:10,open:7,high:7,low:7,close:7,volume:3}]);
 assert.throws(()=>aggregateOHLC([{time:2,price:1},{time:1,price:4}],5),/ordered/);
 assert.throws(()=>aggregateOHLC([{time:1,price:1,volume:-2}],5),/Invalid/);
 assert.throws(()=>aggregateOHLC([],0),/interval/);
});
test('three independent line layers share axes, retain custom styles and recompile with new data',()=>{
 const data=[{month:'Jan',a:4,b:2,c:1},{month:'Feb',a:7,b:3,c:4},{month:'Mar',a:5,b:6,c:2}];
 const layers=['a','b','c'].map((y,i)=>({id:y,label:y,type:'line',x:'month',y,color:['#83A1FF','#F0BC6D','#46D8D0'][i]}));
 const first=compile({layers},data),second=compile({layers},data.map(r=>({...r,a:r.a+3})));
 const nodes=group(first,'plot:marks').children.filter(n=>n.kind==='polyline');
 assert.equal(nodes.length,3);assert.deepEqual(nodes.map(n=>n.stroke),layers.map(l=>l.color));
 assert.equal(group(second,'plot:marks').children.length,3);
 assert.ok(diffFrames(first.frame,second.frame).addedOrUpdatedIds.some(id=>id.startsWith('a:')));
});

class BrowserCanvas extends FakeCanvas{
 measureText(s){return {width:String(s).length*7,actualBoundingBoxAscent:9,actualBoundingBoxDescent:3}}
}
class BrowserElement{
 constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
  this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;this.parent=null;
  this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:'',width:'',height:'',maxWidth:'',display:'',touchAction:'',cursor:''};
  this.clientWidth=700;this.clientHeight=430;this.textContent='';this.ctx=tag==='canvas'?new BrowserCanvas():null;
 }
 getContext(){return this.ctx}
 setAttribute(k,v){this.attributes.set(k,String(v))}getAttribute(k){return this.attributes.get(k)??null}removeAttribute(k){this.attributes.delete(k)}
 appendChild(child){child.parent=this;this.children.push(child);return child}
 replaceChildren(...children){this.children=children;this.childNodes=children;for(const child of children)child.parent=this}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this)}
 addEventListener(k,cb){this.handlers.set(k,cb)}removeEventListener(k){this.handlers.delete(k)}
 querySelector(q){return this.children.find(c=>c.tagName===q.split('[')[0])??null}
 getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
}
function host(){const doc={createElementNS(ns,tag){return new BrowserElement(tag,doc,ns)},createElement(tag){return new BrowserElement(tag,doc)}};return new BrowserElement('div',doc)}
test('browser financial charts support SVG and Canvas, selection, updates, export, themes and clean teardown',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const previous=globalThis.window;
 globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{
  for(const renderer of ['svg','canvas'])for(const type of ['candlestick','ohlc','volume']){
   const chart=createChart(host(),{type,renderer,data:rows,theme:'dark',animation:false});
   assert.equal(chart.renderer,renderer);
   const financial=chart.frame.nodes.find(n=>n.id=== (type==='volume'?'volume:marks':'price:marks')).children[0];
   const p=financial.kind==='cell-batch'?
    {x:financial.rectangles[0]+financial.rectangles[2]/2,y:financial.rectangles[1]+financial.rectangles[3]/2}:
    {x:financial.coordinates[0],y:(financial.coordinates[1]+financial.coordinates[2])/2};
   const picks=[];chart.on('pointactivate',e=>picks.push(e.hit.datumIndex));
   chart.element.handlers.get('click')({clientX:p.x,clientY:p.y});assert.deepEqual(picks,[0]);
   assert.ok(chart.toSVG().includes('<svg'));assert.match(chart.toCSV(),/"time"/);
   const rev=chart.frame.revision;chart.setData(rows.map((r,i)=>({...r,close:r.close+(i%2?1:-1)})));
   assert.ok(chart.frame.revision>rev);chart.setTheme('scientific');chart.destroy();assert.equal(chart.destroyed,true);
  }
 }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('simple browser multi-line chart updates all layer geometries without recreation',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const previous=globalThis.window;
 globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{
  const chart=createChart(host(),{renderer:'svg',animation:false,layers:[
   {id:'a',type:'line',x:'time',y:'open',label:'Open'},
   {id:'b',type:'line',x:'time',y:'close',label:'Close'},
   {id:'c',type:'line',x:'time',y:'low',label:'Low'}],data:rows});
  assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.length,3);
  const rev=chart.frame.revision;
  chart.setData(rows.map(r=>({...r,open:r.open+1,close:r.close+1,low:r.low+1})));
  assert.ok(chart.frame.revision>rev);
  chart.destroy();
 }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});
test('one-line chart API accepts dynamic array series and rejects ambiguous series',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const previous=globalThis.window;
 globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{
  const chart=createChart(host(),{type:'line',x:'time',series:['open','high','low'],data:rows,animation:false});
  assert.deepEqual([...chart.frame.pickMetadata.keys()],['series-0','series-1','series-2']);
  assert.ok(chart.toSVG().includes('open') && chart.toSVG().includes('high')); // legend labels from series fields
  const rev=chart.frame.revision;chart.setData(rows.map(r=>({...r,open:r.open+5})));
  assert.ok(chart.frame.revision>rev);chart.destroy();
  assert.throws(()=>createChart(host(),{type:'line',x:'time',series:['open','open'],data:rows,animation:false}),/unique/);
 }finally{if(previous===undefined)delete globalThis.window;else globalThis.window=previous;}
});

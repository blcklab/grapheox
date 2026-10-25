import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {zoomDomains,panDomains} from '../dist/interactions/viewport.js';
import {composeSvgFigure} from '../dist/figure/index.js';

const size={width:660,height:365,dpr:1};
const measure=(t)=>({width:t.length*7,ascent:11,descent:3});
const data=[{time:0,removal:11,capacity:130},{time:1,removal:43,capacity:450},{time:2,removal:72,capacity:810}];
const dual={layers:[
  {id:'removal',label:'Removal (%)',type:'line',x:'time',y:'removal'},
  {id:'capacity',label:'Capacity (mg/g)',type:'line',x:'time',y:'capacity',yAxis:'right'},
],axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},y:{scale:{type:'linear'},title:'Removal',unit:'%'},yRight:{scale:{type:'linear'},title:'Capacity',unit:'mg/g'}},theme:'scientific'};
const compile=(spec=dual,rows=data)=>{
  const engine=createEngine();
  try{return engine.compile(spec,{main:rows},{size,measureText:measure});}
  finally{engine.dispose();}
};
const find=(frame,id)=>frame.nodes.find(n=>n.id===id);
class FakeCanvas{save(){}restore(){}setTransform(){}clearRect(){}fillRect(){}strokeRect(){}beginPath(){}moveTo(){}arc(){}lineTo(){}closePath(){}fill(){}stroke(){}fillText(){}translate(){}rotate(){}setLineDash(){}rect(){}clip(){}fillText(){} }

test('right-axis marks use independent numeric domains and coordinates',()=>{
  const m=compile();
  assert.equal(m.coordinates.yRight?.spec.type,'linear');
  assert.ok(m.coordinates.plot.x+m.coordinates.plot.width < size.width-65,'leave a right margin for labels and title');
  const left=m.coordinates.y.mapping.map(72),right=m.coordinates.yRight.mapping.map(810);
  assert.ok(Math.abs(left-right)<3,'each series endpoint should be near the same top after auto-padding');
  const leftLine=m.frame.nodes.find(n=>n.id==='plot:marks').children.find(n=>n.id.startsWith('removal:run:'));
  const rightLine=m.frame.nodes.find(n=>n.id==='plot:marks').children.find(n=>n.id.startsWith('capacity:run:'));
  assert.equal(leftLine.kind,'polyline'); assert.equal(rightLine.kind,'polyline');
  assert.ok(Math.abs(leftLine.xy.at(-1)-left)<0.1);
  assert.ok(Math.abs(rightLine.xy.at(-1)-right)<0.1);
  assert.ok(m.frame.nodes.some(n=>n.id==='axis:yRight'));
  assert.ok(m.frame.nodes.some(n=>n.id==='title:yRight'&&n.value==='Capacity (mg/g)'));
  assert.match(renderSvgToString(m.frame),/Capacity \(mg\/g\)/);
  assert.doesNotThrow(()=>renderCanvasFrame(new FakeCanvas(),m.frame));
});
test('right axis data stays separate when datasets update and explicit domains are used',()=>{
  const first=compile();const updated=compile(dual,data.map(x=>({...x,capacity:x.capacity*3})));
  assert.ok(updated.coordinates.yRight.mapping.invert(updated.coordinates.plot.y)>first.coordinates.yRight.mapping.invert(first.coordinates.plot.y)*2);
  assert.equal(updated.coordinates.y.mapping.invert(updated.coordinates.plot.y),first.coordinates.y.mapping.invert(first.coordinates.plot.y));
  const pinned=compile({...dual,axes:{...dual.axes,yRight:{...dual.axes.yRight,scale:{type:'linear',domain:[0,2000]}}}});
  assert.equal(pinned.coordinates.yRight.mapping.invert(pinned.coordinates.plot.y),2000);
});
test('zoom and pan preserve correct anchors for both Y axes',()=>{
  const c=compile().coordinates;
  const center={x:c.plot.x+c.plot.width/2,y:c.plot.y+c.plot.height/2};
  const z=zoomDomains(c,center,2,'y');
  assert.ok(z?.y&&z?.yRight&&!z.x);
  assert.ok(z.y[1]-z.y[0] < c.y.mapping.invert(c.plot.y)-c.y.mapping.invert(c.plot.y+c.plot.height));
  assert.ok(z.yRight[1]-z.yRight[0] < c.yRight.mapping.invert(c.plot.y)-c.yRight.mapping.invert(c.plot.y+c.plot.height));
  const p=panDomains(c,0,20,'y');
  assert.ok(p?.y&&p?.yRight&&!p.x);
});
test('secondary-axis validation refuses categorical scales, unsupported marks and missing left axes',()=>{
  assert.throws(()=>compile({...dual,layers:[dual.layers[1]]}),/left-bound/);
  assert.throws(()=>compile({...dual,axes:{...dual.axes,yRight:{scale:{type:'band'}}}}),/continuous|band/);
  assert.throws(()=>compile({...dual,layers:[dual.layers[0],{id:'x',type:'pie',category:'time',value:'removal',yAxis:'right'}]}),/Secondary Y axis unsupported/);
  assert.throws(()=>compile({...dual,layers:[dual.layers[0],{...dual.layers[1],yAxis:'middle'}]}),/Invalid yAxis/);
  assert.throws(()=>compile({...dual,layers:[dual.layers[0]],axes:dual.axes}),/requires at least/);
});
test('figure shared domains use the same scale across dissimilar value ranges',()=>{
  const panels=[
    {title:'Low range',data:[{time:0,removal:5},{time:1,removal:10}],spec:{layers:[{id:'a',type:'line',x:'time',y:'removal'}],axes:{y:{scale:{type:'linear'},unit:'%'}}}},
    {title:'High range',data:[{time:0,removal:40},{time:1,removal:100}],spec:{layers:[{id:'b',type:'line',x:'time',y:'removal'}],axes:{y:{scale:{type:'linear'},unit:'%'}}}},
  ];
  const independent=composeSvgFigure(panels,{columns:2,panelWidth:400,panelHeight:280});
  const shared=composeSvgFigure(panels,{columns:2,panelWidth:400,panelHeight:280,sharedDomains:{x:true,y:true}});
  assert.notEqual(independent,shared);
  assert.equal((shared.match(/<svg /g)||[]).length,3);
  const parts=shared.split('<svg x=');
  const yLabels=part=>[...part.matchAll(/id="label:y:\d+"[^>]*>([^<]+)</g)].map(m=>m[1]);
  assert.deepEqual(yLabels(parts[1]),yLabels(parts[2]),'shared Y axis tick labels must be identical');
  assert.match(shared,/High range/);
});
test('shared domain groups isolate units and reject mismatched scale types',()=>{
  const p={data:[{x:0,y:5},{x:10,y:20}],spec:{layers:[{id:'l',type:'line',x:'x',y:'y'}],axes:{y:{scale:{type:'linear'},unit:'kg'}}}};
  assert.throws(()=>composeSvgFigure([p,{...p,spec:{...p.spec,axes:{y:{scale:{type:'linear'},unit:'mg'}}}}],{sharedDomains:{y:true}}),/matching scale types and units/);
  assert.doesNotThrow(()=>composeSvgFigure([{...p,domainGroup:'kg'},{...p,domainGroup:'mg',spec:{...p.spec,axes:{y:{scale:{type:'linear'},unit:'mg'}}}}],{sharedDomains:{y:true}}));
  assert.throws(()=>composeSvgFigure([{...p,spec:{layers:[{id:'l',type:'bar',x:'x',y:'y'}],axes:{x:{scale:{type:'band'}}}}}],{sharedDomains:{x:true}}),/continuous numeric/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {createDataTable} from '../dist/core/index.js';
import {dataView} from '../dist/data/view.js';
import {interpolateFrames} from '../dist/motion/index.js';
import {composeSvgFigure} from '../dist/figure/index.js';
import {powerLawRegression} from '../dist/scientific/index.js';
const size={width:760,height:650,dpr:1},measure=t=>({width:t.length*7,ascent:10,descent:3});
const observations=[
  {metric:'Porosity',condition:'0–5 cm',material:'MP',value:36,low:33,high:39,secret:'omit'},
  {metric:'Porosity',condition:'0–5 cm',material:'NT',value:28,low:27,high:31,secret:'omit'},
  {metric:'Porosity',condition:'5–10 cm',material:'MP',value:55,low:53,high:58,secret:'omit'},
  {metric:'Connectivity',condition:'0–5 cm',material:'MP',value:2.7,low:2.5,high:2.9,secret:'omit'},
  {metric:'Connectivity',condition:'0–5 cm',material:'NT',value:1.6,low:1.5,high:1.9,secret:'omit'},
  {metric:'Connectivity',condition:'5–10 cm',material:'MP',value:4.1,low:3.9,high:4.4,secret:'omit'},
];
const layer={id:'science',type:'radial-faceted-bar',group:'metric',category:'condition',series:'material',value:'value',low:'low',high:'high',scaleMode:'independent',centerLabel:'Pore study'};
const compile=(data=observations,mark=layer)=>{
  const engine=createEngine();try{return engine.compile({layers:[mark],theme:'scientific'},{main:data},{size,measureText:measure});}finally{engine.dispose()}
};
const sectors=frame=>frame.nodes.find(n=>n.id==='radial-facet:marks').children.filter(n=>n.kind==='sector');
class FakeCanvas{save(){}restore(){}setTransform(){}clearRect(){}fillRect(){}strokeRect(){}beginPath(){}moveTo(){}arc(){}lineTo(){}closePath(){}fill(){}stroke(){}fillText(){}translate(){}rotate(){}setLineDash(){}}

test('faceted radial bars compile through common SVG and Canvas without DOM imports',()=>{
  const frame=compile().frame;
  assert.equal(sectors(frame).length,observations.length);
  assert.match(renderSvgToString(frame),/science:sector:0/);
  assert.doesNotThrow(()=>renderCanvasFrame(new FakeCanvas(),frame));
  assert.equal(frame.pickMetadata.get('science').length,observations.length);
});
test('faceted radial bars use independent or shared scale domains correctly',()=>{
  const independent=sectors(compile().frame),shared=sectors(compile(observations,{...layer,scaleMode:'shared'}).frame);
  const fraction=(nodes,index)=>(nodes[index].outerRadius-nodes[index].innerRadius);
  const ratioIndependent=fraction(independent,3)/fraction(independent,0);
  const ratioShared=fraction(shared,3)/fraction(shared,0);
  assert.ok(ratioIndependent>ratioShared,'independent panels should have their own radial range');
  assert.ok(Math.abs(ratioShared-2.7/36)<.02,'shared radial lengths must be proportional to actual values');
});
test('intervals, original-row hit testing and transitions work for SVG and Canvas scene geometry',()=>{
  const initial=compile().frame;
  const bar=sectors(initial)[0], angle=(bar.startAngle+bar.endAngle)/2, radius=(bar.innerRadius+bar.outerRadius)/2;
  const hit=createPickIndex(initial).hitTest({x:bar.center.x+Math.cos(angle)*radius,y:bar.center.y+Math.sin(angle)*radius});
  assert.equal(hit?.datumIndex,0);assert.equal(hit?.layerId,'science');
  assert.equal(createPickIndex(initial).hitTest(bar.center),null);
  const group=initial.nodes.find(n=>n.id==='radial-facet:marks');
  assert.equal(group.children.filter(n=>n.id.includes('interval:')).length,observations.length);
  const updated=compile(observations.map(x=>({...x,value:x.value*.7,low:x.low*.7,high:x.high*.7})),{...layer,scaleMode:'shared',maxValue:100}).frame;
  const old=compile(observations,{...layer,scaleMode:'shared',maxValue:100}).frame;
  assert.ok(sectors(interpolateFrames(old,updated,.5))[0].outerRadius<sectors(old)[0].outerRadius);
});
test('invalid scale, uncertain intervals, bad inputs, duplicate category-series keys are rejected',()=>{
  assert.throws(()=>compile(observations,{...layer,scaleMode:'local'}),/scaleMode/);
  assert.throws(()=>compile(observations,{...layer,maxValue:5}),/maxValue/);
  assert.throws(()=>compile(observations,{...layer,low:'low',high:undefined}),/low and high/);
  assert.throws(()=>compile([{metric:'A',condition:'x',material:'MP',value:-1}]),/nonnegative/);
  assert.throws(()=>compile([...observations,observations[0]]),/Duplicate radial entry/);
  assert.throws(()=>compile(observations,{...layer,innerRadius:1.2}),/innerRadius/);
  assert.throws(()=>compile(observations,{...layer,series:undefined,colorBy:'series'}),/series field/);
  assert.throws(()=>compile([{metric:'A',condition:'x',material:'MP',value:2,low:null,high:3}]),/low <= value <= high/);
});
test('accessible figure data only includes referenced fields',()=>{
  const table=createDataTable({layers:[layer]},{main:dataView(observations)});
  assert.deepEqual(table.columns,['metric','condition','material','value','low','high']);
  assert.equal(table.rows.length,observations.length);
});
test('multi-panel publication compositor creates separate clipped panels and escapes user text',()=>{
  const figure=composeSvgFigure([
    {title:'Radar <malicious>',spec:{layers:[layer],theme:'light'},data:observations},
    {title:'Figure & B',spec:{layers:[{id:'line',type:'line',x:'x',y:'y'}],theme:'scientific'},data:[{x:1,y:2},{x:2,y:3}]},
  ],{columns:2,panelWidth:520,panelHeight:400,title:'Research <Fig> & trends'});
  assert.match(figure,/Radar &lt;malicious&gt;/);assert.match(figure,/Research &lt;Fig&gt; &amp; trends/);
  assert.equal((figure.match(/<svg /g)||[]).length,3);
  assert.match(figure,/figure-panel-1-clip/);assert.doesNotMatch(figure,/figure-panel-0-clip/);
  assert.doesNotMatch(figure,/<malicious>/);
  assert.throws(()=>composeSvgFigure([]),/1–40 panels/);
});
test('power-law fitting recovers known coefficients, scores log R², samples, rejects invalid data',()=>{
  const rows=[1,2,3,5,8,13].map(x=>({x,y:3.7*x**.4}));
  const fit=powerLawRegression(rows);
  assert.ok(Math.abs(fit.coefficient-3.7)<1e-10);
  assert.ok(Math.abs(fit.exponent-.4)<1e-10);
  assert.ok(Math.abs(fit.rSquaredLog-1)<1e-9);
  assert.ok(Math.abs(fit.predict(4)-3.7*4**.4)<1e-10);
  assert.equal(fit.sample(1,5,25).length,25);
  assert.throws(()=>powerLawRegression([{x:0,y:3},{x:1,y:4},{x:2,y:5}]),/positive/);
  assert.throws(()=>powerLawRegression([{x:1,y:1},{x:1,y:2},{x:1,y:3}]),/variance/);
});

test('fractional observations retain truthful independent radial scaling and auto label density',()=>{
  const fractional=[{metric:'Small',condition:'A',material:'X',value:.2},{metric:'Small',condition:'B',material:'X',value:.4}];
  const frame=compile(fractional,{...layer,low:undefined,high:undefined}).frame;
  const bars=sectors(frame);
  assert.ok(Math.abs((bars[0].outerRadius-bars[0].innerRadius)/(bars[1].outerRadius-bars[1].innerRadius)-.5)<1e-9);
  const dense=compile().frame;
  assert.ok(dense.nodes.some(n=>n.id==='facet:group:0'));
  assert.ok(compile(observations,{...layer,showCategoryLabels:false}).frame.nodes.find(n=>n.id==='radial-facet:marks').children.every(n=>!n.id.startsWith('facet:item:')));
});

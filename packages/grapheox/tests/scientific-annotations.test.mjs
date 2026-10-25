import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';
import {composeSvgFigure} from '../dist/figure/index.js';
import {validateAnnotations,validateLegend} from '../dist/scientific/index.js';
const measure=(text)=>({width:text.length*7,ascent:10,descent:3});
const size={width:640,height:410,dpr:1};
const data=[{time:0,efficiency:10,capacity:110},{time:2,efficiency:45,capacity:440},{time:4,efficiency:81,capacity:810}];
const base={layers:[{id:'efficiency',type:'line',x:'time',y:'efficiency',label:'Efficiency'},{id:'capacity',type:'line',x:'time',y:'capacity',yAxis:'right',label:'Capacity'}],
  axes:{x:{scale:{type:'linear'},title:'Time'},y:{scale:{type:'linear'},title:'Efficiency',unit:'%'},yRight:{scale:{type:'linear'},title:'Capacity',unit:'mg/g'}},theme:'light'};
const compile=(spec=base,rows=data)=>{const e=createEngine();try{return e.compile(spec,{main:rows},{size,measureText:measure});}finally{e.dispose()}};
const ref={id:'limit',type:'reference-line',axis:'y',value:50,text:'Threshold < 50',dashed:true,color:'#c54a2c'};
const annotation={id:'fit',type:'equation',at:{space:'data',x:2,y:45},text:'y = 3.70x⁰·⁴; R² = 0.94'};
class FakeCanvas {save(){}restore(){}setTransform(){}clearRect(){}fillRect(){}strokeRect(){}beginPath(){}moveTo(){}arc(){}lineTo(){}closePath(){}fill(){}stroke(){}fillText(){}translate(){}rotate(){}setLineDash(){}rect(){}clip(){}}

test('reference lines, equations, significance letters and arrows compile into renderer-neutral scene nodes',()=>{
  const model=compile({...base,annotations:[ref,annotation,
    {id:'sig',type:'significance',at:{space:'data',x:4,y:81},text:'ab',color:'#8b5cf6',offsetY:-12},
    {id:'arrow',type:'arrow',from:{space:'data',x:0,y:10},to:{space:'data',x:2,y:45},text:'Change',headSize:10}]});
  const scene=model.frame.nodes,axis=model.coordinates.y.mapping,plot=model.coordinates.plot;
  const line=scene.find(n=>n.id==='annotation:limit');
  assert.equal(line.kind,'path');assert.deepEqual(line.dash,[5,4]);
  assert.match(line.d,new RegExp(String(axis.map(50)).slice(0,5).replace('.','\\.')));
  assert.ok(model.frame.nodes.some(n=>n.id==='annotation:fit'&&n.value.includes('R²')));
  assert.ok(model.frame.nodes.some(n=>n.id==='annotation:sig'&&n.value==='ab'));
  assert.ok(model.frame.nodes.some(n=>n.id==='annotation:arrow'&&n.d.includes(' L')));
  const svg=renderSvgToString(model.frame,{idPrefix:'test'});
  assert.match(svg,/stroke-dasharray="5,4"/);assert.match(svg,/Threshold &lt; 50/);
  assert.doesNotThrow(()=>renderCanvasFrame(new FakeCanvas(),model.frame));
  assert.ok(plot.width>0);
});

test('right-axis reference line uses right mapping, not left units',()=>{
  const model=compile({...base,annotations:[{id:'capacity',type:'reference-line',axis:'yRight',value:440}]});
  const node=model.frame.nodes.find(n=>n.id==='annotation:capacity');
  assert.equal(node.kind,'path');
  assert.ok(node.d.includes(String(model.coordinates.yRight.mapping.map(440))));
  assert.ok(!node.d.includes('NaN'));
});

test('screen annotations work for radial plots; invalid polar data coordinates fail explicitly',()=>{
  const radial={layers:[{id:'s',type:'donut',category:'name',value:'value'}],theme:'light'};
  const rows=[{name:'A',value:4},{name:'B',value:2}];
  const e=createEngine();try{
    const m=e.compile({...radial,annotations:[{id:'label',type:'text',at:{space:'screen',x:320,y:190},text:'a'}]},{main:rows},{size,measureText:measure});
    assert.ok(m.frame.nodes.some(n=>n.id==='annotation:label'));
    assert.throws(()=>e.compile({...radial,annotations:[ref]},{main:rows},{size,measureText:measure}),/screen-space annotations/);
  }finally{e.dispose()}
});

test('unsafe annotation inputs and malformed numerical or categorical coordinates reject',()=>{
  assert.throws(()=>validateAnnotations([{id:'s',type:'text',at:{space:'screen',x:'bad',y:10},text:'x'}]),/Screen coordinates/);
  assert.throws(()=>validateAnnotations([{id:'x',type:'text',at:{space:'screen',x:1,y:1},text:'x',color:'url(javascript:evil)'}]),/color/);
  assert.throws(()=>validateAnnotations([{id:'same',type:'text',at:{space:'screen',x:1,y:1},text:'x'},{id:'same',type:'text',at:{space:'screen',x:1,y:1},text:'x'}]),/unique/);
  assert.throws(()=>compile({...base,annotations:[{id:'a',type:'reference-line',axis:'x',value:'unknown'}]}),/finite/);
  assert.throws(()=>compile({...base,annotations:[{id:'a',type:'arrow',from:{space:'screen',x:5,y:5},to:{space:'screen',x:5,y:5}}]}),/distinct/);
});

test('custom chart legend produces styled nodes and reserves layout space',()=>{
  const legend={title:'Experiment',position:'top',boxed:true,columns:2,items:[
    {group:'Treatment',label:'MP',color:'#3b82f6',symbol:'line'},
    {group:'Treatment',label:'NT',color:'#dc2626',symbol:'diamond'},
    {group:'Control',label:'CK',color:'#0f766e',symbol:'circle'}]};
  const model=compile({...base,legend});
  assert.ok(model.coordinates.plot.y>65,'custom legend must not overlap plot');
  assert.ok(model.frame.nodes.some(n=>n.id==='chart:publication-legend:frame'));
  assert.ok(model.frame.nodes.some(n=>n.id==='chart:publication-legend:item:1:symbol'&&n.kind==='point-batch'));
  assert.match(renderSvgToString(model.frame),/Treatment: NT/);
  assert.doesNotThrow(()=>renderCanvasFrame(new FakeCanvas(),model.frame));
  const bottom=compile({...base,legend:{...legend,position:'bottom'}});
  assert.ok(bottom.coordinates.plot.height<compile(base).coordinates.plot.height);
});

test('chart legend enforces bounded entries and safe colors',()=>{
  assert.throws(()=>validateLegend({items:[{label:'bad',color:'url(#secret)'}]}),/Invalid legend/);
  assert.throws(()=>validateLegend({items:[],columns:0}),/columns/);
  assert.doesNotThrow(()=>compile({...base,legend:{items:[{label:'x',color:'rgb(2, 4, 8)',symbol:'line'}]}}));
});

test('figure legend and panel labels are escaped, grouped and reserve extra page space',()=>{
  const panel={panelLabel:'(a)',title:'Experiment < A',data,spec:base};
  const plain=composeSvgFigure([panel],{columns:1,panelWidth:640});
  const withLegend=composeSvgFigure([panel],{columns:1,panelWidth:640,title:'Study & results',
    legend:{title:'Treatments & conditions',boxed:true,columns:2,items:[{group:'MP',label:'Control <1',color:'#2669bf',symbol:'line'},{group:'NT',label:'Treatment',color:'#cf4139',symbol:'circle'}]}});
  assert.match(withLegend,/Study &amp; results/);
  assert.match(withLegend,/Experiment &lt; A/);
  assert.match(withLegend,/Control &lt;1/);
  assert.match(withLegend,/\(a\)/);
  assert.match(withLegend,/figure:publication-legend/);
  const h=svg=>Number(/height="([\d.]+)"/.exec(svg)?.[1]);
  assert.ok(h(withLegend)>h(plain));
});

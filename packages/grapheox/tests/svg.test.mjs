import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine,simpleSpec} from '../dist/core/index.js';
import {renderSvgToString,createSvgRenderer} from '../dist/renderers/index.js';
import {createChart} from '../dist/index.js';
const options={size:{width:460,height:270,dpr:2},measureText:t=>({width:t.length*7,ascent:10,descent:4})};
const compile=(spec,data)=>{const engine=createEngine();const result=engine.compile(spec,{main:data},options).frame;engine.dispose();return result;};
const plotMarks=frame=>frame.nodes.find(n=>n.id==='plot:marks').children;

test('SVG string export works headlessly with ticks, grid, titles, plotting clip and themes',()=>{
  const frame=compile({layers:[{id:'line',type:'line',x:'time',y:'value'}],theme:'scientific',axes:{x:{scale:{type:'linear'},title:'Elapsed',unit:'s'},y:{scale:{type:'linear'},title:'Voltage',unit:'mV'}}},[{time:0,value:2},{time:1,value:5},{time:2,value:3}]);
  const svg=renderSvgToString(frame,{ariaLabel:'Experiment',idPrefix:'experiment-A'});
  assert.match(svg,/role="img" aria-label="Experiment"/);
  assert.match(svg,/clipPath id="experiment-A-clip-0"/);
  assert.match(svg,/data-gox-node="axis:x"/);
  assert.match(svg,/data-gox-node="grid:y:/);
  assert.match(svg,/Elapsed \(s\)/);
  assert.match(svg,/Voltage \(mV\)/);
  assert.match(svg,/fill="#111c25"/);
  assert.ok(svg.includes('text-anchor="middle"'));
  assert.ok(svg.includes('font-family="system-ui, sans-serif"'));
});

test('SVG export escapes hostile tick labels',()=>{
  const data=[{name:'<script>evil</script>"',count:5},{name:'&<image onload=alert(1)>',count:7}];
  const frame=compile(simpleSpec('bar','name','count'),data);
  const svg=renderSvgToString(frame);
  assert.doesNotMatch(svg,/<script>/);
  assert.doesNotMatch(svg,/<image onload=/);
  assert.match(svg,/&lt;script&gt;/);
  assert.match(svg,/&amp;&lt;image/);
  assert.equal((svg.match(/<svg\b/g)||[]).length,1);
});

test('M1 scene indices preserve original row IDs through nonfinite gaps',()=>{
  const frame=compile(simpleSpec('line','t','v'),[{t:0,v:1},{t:1,v:2},{t:2,v:null},{t:3,v:4},{t:4,v:5}]);
  const lines=plotMarks(frame).filter(n=>n.kind==='polyline');
  assert.equal(lines.length,2);
  assert.deepEqual([...lines[0].indices],[0,1]);
  assert.deepEqual([...lines[1].indices],[3,4]);
});

test('zero data and small views yield complete nonnegative SVG with no NaN geometry',()=>{
  const frame=compile(simpleSpec('scatter','x','y'),[]);
  const svg=renderSvgToString(frame);
  assert.match(svg,/<svg/);assert.doesNotMatch(svg,/NaN|Infinity/);
  assert.equal(plotMarks(frame).length,0);
});

test('SVG renderer declares text/export/picking capabilities without DOM at import time',()=>{
  const renderer=createSvgRenderer();
  assert.equal(renderer.capabilities.vectorExport,true);
  assert.equal(renderer.capabilities.interactionPicking,true);
  assert.equal(typeof createChart,'function');
});

test('auto domains pad extremes without changing scientific source data',()=>{
  const frame=compile(simpleSpec('line','t','v'),[{t:0,v:2},{t:1,v:10}]);
  const plot=frame.nodes.find(n=>n.id==='plot:marks').clip;
  const line=plotMarks(frame).find(n=>n.kind==='polyline');
  assert.ok(line.xy[1]>plot.y,'max value leaves headroom');
  assert.ok(line.xy[3]<plot.y+plot.height,'min value leaves footroom');
});

test('multilayer charts receive named legend entries and respect legend=false',()=>{
  const spec={layers:[{id:'observed',label:'Observed',type:'scatter',x:'t',y:'v',color:'#f20'},{id:'predicted',label:'Predicted',type:'line',x:'t',y:'v'}]};
  const yes=compile(spec,[{t:1,v:2},{t:2,v:3}]);
  assert.ok(yes.nodes.some(n=>n.id==='legend:text:0'&&n.value==='Observed'));
  assert.ok(yes.nodes.some(n=>n.id==='legend:swatch:0'&&n.fill==='#f20'));
  const no=compile({...spec,legend:false},[{t:1,v:2},{t:2,v:3}]);
  assert.equal(no.nodes.some(n=>n.id.startsWith('legend:')),false);
  assert.ok(no.nodes.find(n=>n.id==='plot:marks').clip.y<yes.nodes.find(n=>n.id==='plot:marks').clip.y);
});

test('numeric grid ticks remain useful for ordinary small-range line charts',()=>{
  const frame=compile(simpleSpec('line','t','v'),[{t:0,v:15},{t:1,v:89}]);
  assert.ok(frame.nodes.filter(n=>n.id.startsWith('label:y:')).length>=3);
});

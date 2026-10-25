import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {composeSvgFigure,getPublicationPreset,publicationPresetNames,inspectPublicationSvg,assertPublicationSvg} from '../dist/figure/index.js';
import {validateAnnotations} from '../dist/scientific/index.js';
const measure=(text,font)=>{const size=Number.parseFloat(font)||12;return {width:text.length*size*.56,ascent:size*.8,descent:size*.2};};
const rows=[{time:0,control:6,treatment:8},{time:2,control:8,treatment:12},{time:4,control:11,treatment:17}];
const base={layers:[{id:'control',type:'line',x:'time',y:'control'},{id:'treatment',type:'line',x:'time',y:'treatment'}],axes:{x:{scale:{type:'linear'},title:'Time',unit:'h'},y:{scale:{type:'linear'},title:'Concentration',unit:'mg/L'}},theme:'light'};
const panel={spec:base,data:rows,title:'Experimental group',panelLabel:'(a)'};
const chart=(annotations)=>{const engine=createEngine();try{return engine.compile({...base,annotations},{main:rows},{size:{width:580,height:410,dpr:1},measureText:measure});}finally{engine.dispose();}};
const rect=n=>({left:n.at.x-n.value.length*12*.56/2,right:n.at.x+n.value.length*12*.56/2,top:n.at.y-12*.8,bottom:n.at.y+12*.2});
const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));

test('publication presets are immutable, independent and offer four documented formats',()=>{
  assert.deepEqual(publicationPresetNames,['journal-single','journal-double','thesis','presentation']);
  const one=getPublicationPreset('journal-single'),two=getPublicationPreset('journal-double');
  assert.equal(one.columns,1);assert.equal(two.columns,2);
  assert.ok(Object.isFrozen(one)&&Object.isFrozen(one.theme)&&Object.isFrozen(one.theme.palette));
  assert.equal(one.background,'#ffffff');
  assert.throws(()=>getPublicationPreset('missing'),/Unknown publication preset/);
});

test('preset composes accessible SVG and preserves consistent print-oriented typography',()=>{
  const svg=composeSvgFigure([panel,{...panel,panelLabel:'(b)'}],{preset:'journal-double',title:'A & B',description:'Controlled study',legend:{items:[{label:'Control',color:'#205ba1',symbol:'line'}]}});
  assert.match(svg,/A &amp; B/);assert.match(svg,/Controlled study/);assert.match(svg,/font-family="Arial, sans-serif"/);
  const report=assertPublicationSvg(svg);
  assert.equal(report.panelCount,2);assert.ok(report.width>1000&&report.height>250);
  assert.equal(report.issues.length,0);
});

test('explicit panel dimension overrides preset without changing source data',()=>{
  const before=JSON.stringify(rows);
  const fig=composeSvgFigure([panel],{preset:'thesis',panelWidth:610,panelHeight:400,columns:1});
  const report=assertPublicationSvg(fig);
  assert.equal(report.width,610+2*28);assert.equal(JSON.stringify(rows),before);
  assert.match(fig,/Georgia, serif/);
  assert.equal(fig,composeSvgFigure([panel],{preset:'thesis',panelWidth:610,panelHeight:400,columns:1}));
});

test('auto-placed screen labels are kept inside chart bounds and separated',()=>{
  const marks=[{id:'a',type:'text',at:{space:'screen',x:4,y:5},text:'First label',fontSize:12,placement:'auto'},
    {id:'b',type:'text',at:{space:'screen',x:4,y:5},text:'Second label',fontSize:12,placement:'auto'}];
  const model=chart(marks),a=model.frame.nodes.find(n=>n.id==='annotation:a'),b=model.frame.nodes.find(n=>n.id==='annotation:b');
  assert.ok(a&&b);
  const aRect=rect(a),bRect=rect(b);
  assert.ok(aRect.left>=0&&aRect.top>=0&&bRect.top>=0);
  assert.equal(overlap(aRect,bRect),0);
  assert.equal(renderSvgToString(model.frame).includes('Second label'),true);
});

test('fixed placement remains unchanged and auto data labels stay within the plotting region',()=>{
  const model=chart([{id:'fixed',type:'text',at:{space:'screen',x:5,y:5},text:'Fixed'},
    {id:'auto',type:'significance',at:{space:'data',x:0,y:17},text:'ab',fontSize:12,placement:'auto'}]);
  const fixed=model.frame.nodes.find(n=>n.id==='annotation:fixed'),auto=model.frame.nodes.find(n=>n.id==='annotation:auto');
  assert.deepEqual(fixed.at,{x:5,y:5});
  const r=rect(auto),p=model.coordinates.plot;
  assert.ok(r.left>=p.x-1&&r.right<=p.x+p.width+1&&r.top>=p.y-1&&r.bottom<=p.y+p.height+1);
});

test('reference-line and arrow label auto-placement works without changing numerical path geometry',()=>{
  const annotations=[{id:'ref',type:'reference-line',axis:'y',value:8,text:'Limit',labelPlacement:'auto'},
    {id:'a',type:'arrow',from:{space:'data',x:0,y:6},to:{space:'data',x:2,y:12},text:'Response',labelPlacement:'auto'}];
  const model=chart(annotations);
  assert.ok(model.frame.nodes.some(n=>n.id==='annotation:ref:label'));
  assert.ok(model.frame.nodes.some(n=>n.id==='annotation:a:label'));
  const reference=model.frame.nodes.find(n=>n.id==='annotation:ref');
  assert.ok(reference.d.includes(String(model.coordinates.y.mapping.map(8))));
});

test('unknown auto placement and rotated auto text fail explicitly',()=>{
  assert.throws(()=>validateAnnotations([{id:'bad',type:'text',at:{space:'screen',x:20,y:20},text:'hi',placement:'magic'}]),/placement/);
  assert.throws(()=>validateAnnotations([{id:'bad',type:'text',at:{space:'screen',x:20,y:20},text:'hi',placement:'auto',rotate:10}]),/rotated/);
});

test('SVG publication checks report malformed dimensions, active content and geometry',()=>{
  const svg=composeSvgFigure([panel],{preset:'journal-single'});
  assert.equal(inspectPublicationSvg(svg).passed,true);
  assert.equal(inspectPublicationSvg(svg.replace('width="556"','width="NaN"')).passed,false);
  assert.equal(inspectPublicationSvg(svg+'<script>alert(1)</script>').passed,false);
  assert.throws(()=>assertPublicationSvg('<svg width="NaN" height="10"><script/></svg>'),/check failed/);
  assert.throws(()=>inspectPublicationSvg('x'.repeat(32_000_001)),/up to 32 MB/);
});

test('legacy figure output does not change when no preset is selected',()=>{
  const fig=composeSvgFigure([panel]);
  const report=inspectPublicationSvg(fig);
  assert.equal(report.passed,true);
  assert.equal(report.width,490+2*22);
  assert.match(fig,/fill="#ffffff"/);
});

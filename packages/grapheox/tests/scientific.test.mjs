import test from 'node:test';
import assert from 'node:assert/strict';
import {describe,quantile,boxStatistics,histogram,linearRegression,regressionLine} from '../dist/scientific/index.js';
import {createEngine} from '../dist/core/index.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {renderCanvasFrame} from '../dist/renderers/canvas.js';

const options={size:{width:620,height:350,dpr:1},measureText:t=>({width:t.length*7,ascent:9,descent:3})};
const marks=frame=>frame.nodes.find(n=>n.id==='plot:marks').children;
const scientificRows=[
  {group:'Control',x:1,y:8.3,low:7.9,high:8.8,q1:7.1,median:8.3,q3:9,whiskerLow:6.4,whiskerHigh:9.7},
  {group:'Treatment',x:2,y:11.1,low:10.6,high:11.7,q1:9.6,median:11.1,q3:12.8,whiskerLow:8.4,whiskerHigh:13.9},
];

test('description uses sample variance (Bessel correction), handles singletons',()=>{
  const result=describe([1,2,3,4,5]);
  assert.deepEqual(result,{count:5,min:1,max:5,mean:3,variance:2.5,standardDeviation:Math.sqrt(2.5)});
  assert.equal(describe([8]).variance,null);
  assert.equal(describe([7,7,7]).variance,0);
  assert.throws(()=>describe([]),/nonempty/);
  assert.throws(()=>describe([1,Infinity]),/Nonfinite/);
});

test('type-7 quantiles preserve endpoints and interpolation',()=>{
  assert.equal(quantile([5,1,3,2,4],.25),2);
  assert.equal(quantile([1,2,3,4],.5),2.5);
  assert.equal(quantile([5,1,3],0),1);
  assert.equal(quantile([5,1,3],1),5);
  assert.throws(()=>quantile([1],1.1),/\[0,1\]/);
});

test('Tukey box statistics return observed whiskers and distinct outliers',()=>{
  const result=boxStatistics([1,2,3,4,5,6,7,8,100]);
  assert.equal(result.median,5);
  assert.equal(result.q1,3);
  assert.equal(result.q3,7);
  assert.equal(result.whiskerLow,1);
  assert.equal(result.whiskerHigh,8);
  assert.deepEqual(result.outliers,[100]);
  const all=boxStatistics([1,2,3,100],{whiskers:'minmax'});
  assert.equal(all.whiskerHigh,100);
  assert.throws(()=>boxStatistics([1],{iqrFactor:-1}),/IQR/);
});

test('histogram bin edges are left inclusive, last is right inclusive, normalizes density',()=>{
  const bins=histogram([0,1,2,3,4],{bins:2,domain:[0,4]});
  assert.deepEqual(bins.map(b=>b.count),[2,3]);
  assert.equal(bins.reduce((sum,b)=>sum+b.density*(b.x1-b.x0),0),1);
  assert.deepEqual(histogram([-5,0,1,2,10],{bins:[0,1,2]}).map(b=>b.count),[1,2]);
  const singleton=histogram([7,7,7],{bins:3});
  assert.equal(singleton.reduce((acc,b)=>acc+b.count,0),3);
  assert.throws(()=>histogram([1,2],{bins:[1,1,2]}),/strictly increasing/);
  assert.throws(()=>histogram([1],{bins:0}),/Bin count/);
});

test('OLS coefficients and R² match independent known exact line; rejects degenerate x',()=>{
  const fit=linearRegression([{x:0,y:1},{x:1,y:3},{x:2,y:5},{x:3,y:7}]);
  assert.ok(Math.abs(fit.slope-2)<1e-12);
  assert.ok(Math.abs(fit.intercept-1)<1e-12);
  assert.equal(fit.rSquared,1);
  assert.equal(fit.predict(5),11);
  assert.deepEqual(regressionLine([{x:0,y:1},{x:1,y:3},{x:2,y:5}]),[{x:0,y:1},{x:2,y:5}]);
  assert.throws(()=>linearRegression([{x:1,y:2},{x:1,y:3}]),/distinct/);
  assert.throws(()=>linearRegression([{x:0,y:2}]),/at least two/);
});

test('errorbar and boxplot compile as shared paths and rectangles with correct y domains',()=>{
  const engine=createEngine();
  const result=engine.compile({layers:[
    {id:'errors',type:'errorbar',x:'x',y:'y',low:'low',high:'high'},
    {id:'boxes',type:'boxplot',x:'x',q1:'q1',median:'median',q3:'q3',whiskerLow:'whiskerLow',whiskerHigh:'whiskerHigh'}
  ]},{main:scientificRows},options);
  const nodes=marks(result.frame);
  assert.equal(nodes.filter(n=>n.id.startsWith('errors:error:')).length,2);
  assert.equal(nodes.filter(n=>n.id.startsWith('boxes:box:')).length,2);
  assert.ok(nodes.some(n=>n.id.startsWith('boxes:whiskers:')));
  assert.ok(nodes.find(n=>n.id==='errors:centers').indices instanceof Uint32Array);
  assert.equal(result.coordinates.y.mapping.map(6.4)<=result.snapshot.viewport.y+result.snapshot.viewport.height,true);
  assert.ok(renderSvgToString(result.frame).includes('boxes:box:'));
  const xy=nodes.find(n=>n.id==='errors:centers').xy;
  const picking=createPickIndex(result.frame).hitTest({x:xy[0],y:xy[1]});
  // Later layers are on top: a box overlays the error center and wins picking.
  assert.equal(picking.layerId,'boxes');assert.equal(picking.datumIndex,0);
  const errorsOnly=engine.compile({layers:[{id:'errors',type:'errorbar',x:'x',y:'y',low:'low',high:'high'}]},{main:scientificRows},options).frame;
  const ownXY=marks(errorsOnly).find(n=>n.id==='errors:centers').xy;
  assert.equal(createPickIndex(errorsOnly).hitTest({x:ownXY[0],y:ownXY[1]}).layerId,'errors');
  engine.dispose();
});

test('scientific marks preserve gaps, skip incomplete tuples, validate reversed intervals',()=>{
  const e=createEngine();
  const layers=[{id:'e',type:'errorbar',x:'x',y:'y',low:'low',high:'high'}];
  const good=[scientificRows[0],{...scientificRows[1],high:null}];
  assert.equal(marks(e.compile({layers},{main:good},options).frame).filter(n=>n.id.startsWith('e:error:')).length,1);
  assert.throws(()=>e.compile({layers},{main:[{x:1,y:4,low:5,high:6}]},options),/Invalid errorbar/);
  assert.throws(()=>e.compile({layers:[{id:'b',type:'boxplot',x:'x',q1:'q1',median:'median',q3:'q3',whiskerLow:'whiskerLow',whiskerHigh:'whiskerHigh'}]},{main:[{x:1,q1:3,median:2,q3:4,whiskerLow:1,whiskerHigh:5}]},options),/Invalid boxplot/);
  assert.throws(()=>e.compile({layers:[{id:'e',type:'errorbar',x:'x',y:'y',low:'low'}]},{main:scientificRows},options),/Invalid field high/);
  e.dispose();
});

test('scientific marks render via Canvas adapter primitives without changing headless engine',()=>{
  const engine=createEngine(),frame=engine.compile({layers:[{id:'err',type:'errorbar',x:'x',y:'y',low:'low',high:'high'},{id:'box',type:'boxplot',x:'x',q1:'q1',median:'median',q3:'q3',whiskerLow:'whiskerLow',whiskerHigh:'whiskerHigh'}]},{main:scientificRows},options).frame;
  const calls=[];
  const ctx=new Proxy({globalAlpha:1},{get(t,p){if(p in t)return t[p];return (...args)=>{calls.push([p,...args]);};},set(t,p,v){t[p]=v;return true;}});
  renderCanvasFrame(ctx,frame);
  assert.ok(calls.some(c=>c[0]==='stroke'));
  assert.ok(calls.some(c=>c[0]==='fillRect'));
  assert.ok(calls.some(c=>c[0]==='strokeRect'));
  engine.dispose();
});

test('histogram handles large numeric datasets without spread-argument failures',()=>{
  const values=Array.from({length:125000},(_,i)=>i/100);
  const bins=histogram(values,{bins:25});
  assert.equal(bins.reduce((sum,b)=>sum+b.count,0),values.length);
  assert.equal(bins.length,25);
});

test('scientific results are input-order invariant and frozen',()=>{
  const a=[8,12,5,17,11,3,9],b=[...a].reverse();
  assert.equal(boxStatistics(a).median,boxStatistics(b).median);
  assert.deepEqual(histogram(a,{bins:[0,5,10,15,20]}),histogram(b,{bins:[0,5,10,15,20]}));
  assert.equal(Object.isFrozen(histogram(a)),true);
  assert.equal(Object.isFrozen(boxStatistics(a).outliers),true);
});

test('uppercase valid hex palette works in both SVG and Canvas without opening unsafe paint',()=>{
  const engine=createEngine();
  const frame=engine.compile({layers:[{id:'high',type:'errorbar',x:'x',y:'y',low:'low',high:'high',color:'#F0BC6D'}]},{main:scientificRows},options).frame;
  const output=renderSvgToString(frame);
  assert.ok(output.includes('#F0BC6D'));
  const calls=[];
  const ctx=new Proxy({globalAlpha:1},{get(target,k){return k in target?target[k]:(...args)=>calls.push(k);},set(target,k,v){target[k]=v;return true;}});
  renderCanvasFrame(ctx,frame);
  assert.ok(calls.includes('stroke'));
  engine.dispose();
});

test('scientific utility samples accept typed arrays without altering input',()=>{
  const input=new Float64Array([1,2,3,4]);
  assert.equal(quantile(input,.5),2.5);
  assert.equal(describe(input).mean,2.5);
  assert.deepEqual(histogram(input,{bins:2}).map(b=>b.count),[2,2]);
  assert.deepEqual([...input],[1,2,3,4]);
});

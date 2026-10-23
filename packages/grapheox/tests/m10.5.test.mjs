import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareData,readPath,filterRows,sortRows,aggregateRows,pivotRows,unpivotRows,joinRows,projectRows} from '../dist/data/index.js';
import {createEngine} from '../dist/core/index.js';
import {dataView} from '../dist/data/view.js';
import {renderSvgToString} from '../dist/renderers/svg.js';
const cfg={size:{width:640,height:380,dpr:1},measureText:s=>({width:s.length*7,ascent:9,descent:3})};
const api={status:'ok',data:{monthly:[{month:'Jan',metrics:{sales:'125.5',costs:75},event:{at:'2026-01-01T08:00:00+08:00'}},{month:'Feb',metrics:{sales:'160',costs:91},event:{at:'2026-02-01T08:00:00+08:00'}}]}};
const fields={month:'month',revenue:{path:'metrics.sales',type:'number',required:true},costs:'metrics.costs',time:{path:'event.at',type:'date-ms'}};
test('nested REST JSON explicitly maps scalar columns and zoned dates',()=>{
 const rows=prepareData(api,{dataId:'finance',rows:'data.monthly',fields});
 assert.equal(rows.length,2);assert.equal(rows[0].revenue,125.5);assert.equal(rows[1].month,'Feb');
 assert.equal(rows[0].time,Date.parse('2026-01-01T08:00:00+08:00'));
 assert.equal(readPath(api,['data','monthly',0,'metrics','sales']),'125.5');
 assert.ok(Object.isFrozen(rows[0]));
 const engine=createEngine();try{
 const spec={layers:[{id:'income',type:'line',x:'month',y:'revenue'},{id:'expense',type:'line',x:'month',y:'costs'}]};
 const svg=renderSvgToString(engine.compile(spec,{main:rows},cfg).frame);
 assert.ok(svg.includes('<svg')&&!svg.includes('NaN'));
 }finally{engine.dispose();}
});
test('paths reject prototype traversal, getters, missing required values and non-scalar nested objects',()=>{
 assert.throws(()=>readPath({},'constructor.prototype'),/Unsafe/);
 assert.throws(()=>readPath({},['__proto__']),/Unsafe/);
 assert.throws(()=>prepareData(api,{rows:'data.monthly',fields:{bad:{path:'metrics.unknown',required:true}}}),/row 0 field bad/);
 assert.throws(()=>prepareData(api,{rows:'data.monthly',fields:{bad:'metrics'}}),/field bad/);
 assert.throws(()=>prepareData(api,{rows:'data.monthly',fields:{bad:{path:'month',type:'number'}}}),/expected a finite number/);
 assert.throws(()=>prepareData(api,{rows:'data.missing',fields:{month:'month'}}),/rows path/);
 assert.throws(()=>prepareData({rows:[{bad:{get injected(){throw Error('run');}}}]},{rows:'rows',fields:{bad:'bad.injected'}}),/Accessor properties/);
});
test('deterministic filtering sorting aggregation, pivot and joins operate without mutating input',()=>{
 const rows=[{group:'A',month:'Jan',revenue:2},{group:'B',month:'Jan',revenue:3},{group:'A',month:'Feb',revenue:5}];
 const filtered=filterRows(rows,r=>r.group==='A');assert.deepEqual(filtered.map(r=>r.revenue),[2,5]);
 assert.deepEqual(sortRows(rows,'revenue','desc').map(r=>r.revenue),[5,3,2]);
 assert.equal(aggregateRows(rows,['group'],{sum:{field:'revenue',op:'sum'}})[0].sum,7);
 const wide=pivotRows(rows,'group','month','revenue');assert.equal(wide[0].Feb,5);
 assert.equal(unpivotRows([{x:'A',a:4,b:7}],['a','b']).length,2);
 assert.equal(joinRows([{id:1,a:4}],[{id:1,b:7}], 'id','id')[0].b,7);
 assert.deepEqual(projectRows(rows.slice(0,1),{x:'month',y:'revenue'})[0],{x:'Jan',y:2});
 assert.equal(rows.length,3);
});
test('engine transforms run sequentially per dataId before layout, with isolated plugin scopes',()=>{
 let invoked=0;
 const plugin={id:'m105:transform',version:'1',apiVersion:1,setup(r){r.registerTransform('plugin:multiply',(view,params)=>{
  invoked++;const factor=Number(params.factor);const rows=[];
  for(let i=0;i<view.length;i++)rows.push({x:view.get(i,'x'),y:view.getNumeric(i,'y')*factor});
  return dataView(rows);
 },{validateOptions(o){if(typeof o.factor!=='number'||o.factor<=0)throw new Error('invalid factor');}});}};
 const spec={transforms:[{type:'plugin:multiply',options:{factor:3}}],layers:[{id:'a',type:'line',x:'x',y:'y'}]};
 const a=createEngine({plugins:[plugin]});const b=createEngine();
 try{
 const frame=a.compile(spec,{main:[{x:0,y:1},{x:1,y:2}]},cfg).frame;
 assert.equal(invoked,1);assert.ok(frame.nodes.some(n=>n.id==='plot:marks'));
 assert.throws(()=>b.compile(spec,{main:[{x:0,y:1}]},cfg),/Unregistered transform/);
 assert.throws(()=>a.compile({...spec,transforms:[{type:'plugin:multiply',options:{factor:-3}}]},{main:[{x:0,y:1}]},cfg),/invalid factor/);
 }finally{a.dispose();b.dispose();}
});
test('registered interaction controllers receive dispatchable lifecycle and dispose',()=>{
 let made=0,disposed=0;
 const plugin={id:'m105:interaction',version:'1',apiVersion:1,setup(reg){reg.registerInteraction('plugin:cursor',ctx=>{made++;ctx.dispatch({type:'datachange',revision:1,dataId:'main'});return {onKey(){},dispose(){disposed++;}};});}};
 const engine=createEngine({plugins:[plugin]});const observed=[];
 const controllers=engine.createInteractionControllers({layers:[{id:'a',type:'line',x:'x',y:'y'}],pluginInteractions:[{type:'plugin:cursor'}]}, {chartId:'test',readViewport:()=>({x:0,y:0,width:100,height:100}),dispatch:e=>observed.push(e)});
 assert.equal(controllers.length,1);assert.equal(made,1);assert.equal(observed[0].type,'datachange');controllers[0].dispose();engine.dispose();assert.equal(disposed,1);
});
class El{
 constructor(tag,doc,ns='http://www.w3.org/1999/xhtml'){this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=ns;this.childNodes=[];this.children=this.childNodes;this.attributes=new Map();this.style={position:''};this.handlers=new Map();this.clientWidth=640;this.clientHeight=360;}
 setAttribute(k,v){this.attributes.set(k,v)}getAttribute(k){return this.attributes.get(k)??null}removeAttribute(k){this.attributes.delete(k)}
 appendChild(c){c.parent=this;this.childNodes.push(c);return c}replaceChildren(...kids){this.childNodes=kids;this.children=kids;for(const k of kids)k.parent=this}
 addEventListener(k,f){this.handlers.set(k,f)}removeEventListener(k){this.handlers.delete(k)}
 remove(){if(this.parent)this.parent.childNodes=this.parent.childNodes.filter(c=>c!==this)}
 querySelector(query){if(query==='svg[data-grapheox]')return this.childNodes.find(c=>c.tagName==='svg')??null;return null}
 getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight}}
}
test('mounted chart changes line to bar and three series atomically, retaining DOM and subscribers',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const prev=globalThis.window;
 globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 try{
  const doc={createElementNS(ns,tag){return new El(tag,doc,ns)},createElement(tag){return new El(tag,doc)}};
  const host=new El('div',doc),data=[{month:'Jan',sales:120,costs:75,profit:45},{month:'Feb',sales:200,costs:130,profit:70}];
  const chart=createChart(host,{type:'line',x:'month',y:'sales',data,theme:'dark',renderer:'svg',animation:false});
  const surface=chart.element;let renders=0;const unsub=chart.on('render',()=>{renders++});
  chart.setSpec({type:'bar',x:'month',y:'costs'});
  assert.equal(chart.element,surface);assert.match(chart.toSVG(),/svg/);
  chart.setSpec({type:'line',x:'month',series:['sales','costs','profit']});
  assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.length,3);
  const revision=chart.frame.revision;
  assert.throws(()=>chart.setSpec({type:'bar',x:'month',y:''}),/Invalid field/);
  assert.equal(chart.frame.revision,revision);
  assert.equal(chart.frame.nodes.find(n=>n.id==='plot:marks').children.length,3);
  chart.update({data:[{month:'Mar',sales:300,costs:170,profit:130}],theme:'light'});
  assert.equal(chart.accessibleData().totalRows,1);assert.ok(renders>=3);
  unsub();chart.destroy();assert.equal(chart.destroyed,true);assert.equal(host.childNodes.length,0);
 }finally{globalThis.window=prev;}
});
test('browser plugin controllers receive pointer and key events, and transformed CSV reflects plotted values',async()=>{
 const {createChart}=await import('../dist/browser/index.js');const prior=globalThis.window;
 globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
 let pointer=0,key=0,dispose=0;
 const plugin={id:'m105:browser',version:'1',apiVersion:1,setup(reg){
  reg.registerInteraction('plugin:observe',()=>({onPointer(){pointer++;},onKey(){key++;},dispose(){dispose++;}}));
  reg.registerTransform('plugin:double',view=>dataView(Array.from({length:view.length},(_,i)=>({x:view.get(i,'x'),y:view.getNumeric(i,'y')*2}))));
 }};
 const spec={layers:[{id:'a',type:'line',x:'x',y:'y'}],pluginInteractions:[{type:'plugin:observe'}],transforms:[{type:'plugin:double'}]};
 try{
  const doc={createElementNS(ns,tag){return new El(tag,doc,ns)},createElement(tag){return new El(tag,doc)}};
  const host=new El('div',doc),chart=createChart(host,{...spec,data:[{x:0,y:8},{x:1,y:12}],plugins:[plugin],renderer:'svg',animation:false});
  chart.element.handlers.get('pointermove')({clientX:10,clientY:12,pointerId:1});
  chart.element.handlers.get('keydown')({key:'Enter',preventDefault(){}});
  assert.equal(pointer,1);assert.equal(key,1);
  assert.equal(chart.accessibleData().rows[0].values[1],16);
  assert.match(chart.toCSV(),/16/);
  chart.setSpec({layers:[{id:'a',type:'bar',x:'x',y:'y'}]});
  assert.equal(dispose,1);
  chart.destroy();assert.equal(dispose,1);
 }finally{globalThis.window=prior;}
});

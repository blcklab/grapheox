import test from 'node:test';
import assert from 'node:assert/strict';
import {createEngine,simpleSpec} from '../dist/core/index.js';
import {createCanvasRenderer,renderCanvasFrame} from '../dist/renderers/canvas.js';
import {createSvgRenderer,renderSvgToString} from '../dist/renderers/svg.js';
import {createPickIndex} from '../dist/renderers/picking.js';
import {createChart} from '../dist/browser/index.js';
import {sceneFrame} from '../dist/scene/scene.js';

class ContextFake {
  ops=[];globalAlpha=1;
  save(){this.ops.push(['save']);} restore(){this.ops.push(['restore']);}
  setTransform(...a){this.ops.push(['setTransform',...a]);}
  clearRect(...a){this.ops.push(['clearRect',...a]);}
  fillRect(...a){this.ops.push(['fillRect',...a]);}
  strokeRect(...a){this.ops.push(['strokeRect',...a]);}
  beginPath(){this.ops.push(['beginPath']);}
  rect(...a){this.ops.push(['rect',...a]);}
  clip(){this.ops.push(['clip']);}
  moveTo(...a){this.ops.push(['moveTo',...a]);}
  lineTo(...a){this.ops.push(['lineTo',...a]);}
  closePath(){this.ops.push(['closePath']);}
  arc(...a){this.ops.push(['arc',...a]);}
  fill(){this.ops.push(['fill']);}
  stroke(){this.ops.push(['stroke']);}
  translate(...a){this.ops.push(['translate',...a]);}
  rotate(...a){this.ops.push(['rotate',...a]);}
  fillText(...a){this.ops.push(['fillText',...a]);}
}
class ElementFake {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',width:'',height:'',cssText:''};
    this.clientWidth=480;this.clientHeight=300;this.textContent='';this.width=0;this.height=0;
    this.context=tag==='canvas'?new ContextFake():null;
  }
  getContext(name){return name==='2d'?this.context:null;}
  setAttribute(k,v){this.attributes.set(k,v);}
  removeAttribute(k){this.attributes.delete(k);}
  getAttribute(k){return this.attributes.get(k)??null;}
  appendChild(child){child.parent=this;this.children.push(child);return child;}
  replaceChildren(...kids){this.children=kids;this.childNodes=kids;for(const child of kids)child.parent=this;}
  remove(){if(this.parent){this.parent.children=this.parent.children.filter(c=>c!==this);this.parent.childNodes=this.parent.children;}}
  addEventListener(k,fn){this.handlers.set(k,fn);}
  removeEventListener(k){this.handlers.delete(k);}
  querySelector(sel){if(sel==='svg[data-grapheox]')return this.children.find(c=>c.tagName==='svg');if(sel==='canvas[data-grapheox]')return this.children.find(c=>c.tagName==='canvas');return null;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
}
function makeHost(tag='div'){
  const doc={createElementNS(ns,tag){return new ElementFake(tag,doc,ns);},createElement(tag){return new ElementFake(tag,doc);}};
  return new ElementFake(tag,doc);
}
const measure=text=>({width:text.length*7,ascent:9,descent:3});
function compile(type,data){const engine=createEngine();try{return engine.compile(simpleSpec(type,'x','y'),{main:data},{size:{width:480,height:300,dpr:2},measureText:measure}).frame;}finally{engine.dispose();}}
const chartData=[{x:0,y:1},{x:1,y:3},{x:2,y:null},{x:3,y:2}];

test('Canvas draws SVG-equivalent scene structure with DPR scaling, nested clipping and all M2 built-in marks',()=>{
  for(const type of ['line','bar','area','scatter']){
    const frame=compile(type,chartData);
    const ctx=new ContextFake();renderCanvasFrame(ctx,frame);
    assert.deepEqual(ctx.ops.find(x=>x[0]==='setTransform'),['setTransform',2,0,0,2,0,0]);
    assert.ok(ctx.ops.some(x=>x[0]==='clip'),`missing plot clip for ${type}`);
    assert.ok(ctx.ops.some(x=>x[0]==='fillText'),`missing labels for ${type}`);
    assert.ok(ctx.ops.some(x=>x[0]==='fillRect'),`missing rectangles for ${type}`);
    const svg=renderSvgToString(frame);
    assert.match(svg,/<svg/);
    assert.equal(svg.includes('clipPath'),true);
    if(type==='scatter')assert.ok(ctx.ops.some(x=>x[0]==='arc'));
  }
});

test('Canvas renderer mounts, sizes bitmap using DPR and handles teardown',()=>{
  const host=makeHost();const adapter=createCanvasRenderer({ariaLabel:'Signal plot'});
  assert.equal(adapter.capabilities.pixelExport,true);
  const session=adapter.mount(host,{width:480,height:300,dpr:2});
  const canvas=host.children[0];
  assert.equal(canvas.width,960);assert.equal(canvas.height,600);
  assert.equal(canvas.style.width,'480px');assert.equal(canvas.getAttribute('role'),'img');
  session.render(compile('scatter',chartData));
  assert.ok(canvas.context.ops.some(x=>x[0]==='arc'));
  session.resize({width:240,height:100,dpr:1.5});
  assert.equal(canvas.width,360);assert.equal(canvas.height,150);
  session.dispose();session.dispose();
  assert.equal(host.children.length,0);
  assert.throws(()=>session.render(compile('line',chartData)),/disposed/);
});

test('SVG and Canvas sessions share exactly the same original-data picking contract',()=>{
  const frame=compile('scatter',chartData);
  const svgHost=makeHost(),canvasHost=makeHost();
  const svg=createSvgRenderer().mount(svgHost,frame.size);
  const canvas=createCanvasRenderer().mount(canvasHost,frame.size);
  svg.render(frame);canvas.render(frame);
  const batch=frame.nodes.find(n=>n.kind==='group').children.find(n=>n.kind==='point-batch');
  assert.deepEqual([...batch.indices],[0,1,3]);
  for(let i=0;i<batch.xy.length;i+=2){
    const point={x:batch.xy[i],y:batch.xy[i+1]};
    assert.deepEqual(canvas.hitTest(point),svg.hitTest(point));
    assert.equal(canvas.hitTest(point).datumIndex,batch.indices[i/2]);
  }
  assert.equal(canvas.hitTest({x:-100,y:-100}),null);
  svg.dispose();canvas.dispose();
});

test('spatial index preserves clipping boundaries and nearest sample selection',()=>{
  const frame=sceneFrame(1,{width:100,height:100,dpr:1},[
    {kind:'group',id:'plot:marks',clip:{x:10,y:10,width:50,height:50},children:[
      {kind:'point-batch',id:'measure:points',xy:new Float32Array([10,15,30,15,70,20]),indices:new Uint32Array([2,3,4]),radius:3,fill:'#fff'}
    ]}
  ],new Map([['measure',{dataId:'main'}]]));
  const index=createPickIndex(frame);
  assert.equal(index.candidates,3);
  assert.equal(index.hitTest({x:30,y:15}).datumIndex,3);
  assert.equal(index.hitTest({x:7,y:15}),null,'outside clip should not hit nearby point');
  assert.equal(index.hitTest({x:70,y:20}),null,'clipped point should not activate');
  assert.equal(index.hitTest({x:11,y:15}).datumIndex,2);
});

test('M3 browser chart supports Canvas selection, tooltip picking, resize and SVG export',()=>{
  const previousWindow=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const host=makeHost(),chart=createChart(host,{type:'scatter',data:chartData,x:'x',y:'y',renderer:'canvas',theme:'scientific'});
    assert.equal(chart.renderer,'canvas');assert.equal(chart.element.tagName,'canvas');
    assert.ok(chart.toSVG().includes('<svg'));
    const pts=chart.frame.nodes.find(n=>n.kind==='group').children.find(n=>n.kind==='point-batch');
    const hits=[];chart.on('pointactivate',event=>hits.push(event.hit.datumIndex));
    chart.element.handlers.get('click')({clientX:pts.xy[4],clientY:pts.xy[5]});
    assert.deepEqual(hits,[3]);
    const oldRev=chart.frame.revision;
    chart.setTheme('light');chart.setData([{x:1,y:3},{x:2,y:5}]);chart.resize();
    assert.ok(chart.frame.revision>oldRev);
    chart.destroy();chart.destroy();
    assert.equal(host.children.length,0);
    assert.throws(()=>chart.render(),/destroyed/);
  }finally{globalThis.window=previousWindow;}
});

test('automatic renderer selection is stable for the lifetime of a chart',()=>{
  const previousWindow=globalThis.window;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const small=createChart(makeHost(),{type:'scatter',x:'x',y:'y',data:chartData,renderer:'auto'});
    assert.equal(small.renderer,'svg');small.destroy();
    const highDensity=Array.from({length:2500},(_,i)=>({x:i,y:Math.sin(i/40)}));
    const large=createChart(makeHost(),{type:'scatter',x:'x',y:'y',data:highDensity,renderer:'auto'});
    assert.equal(large.renderer,'canvas');
    large.setData(chartData);
    assert.equal(large.renderer,'canvas','auto selection must not switch after initial render');
    large.destroy();
  }finally{globalThis.window=previousWindow;}
});

test('Canvas host validation does not corrupt headless library or leak mounted nodes',()=>{
  const host=makeHost('canvas');const frame=compile('line',chartData);
  const adapter=createCanvasRenderer(),session=adapter.mount(host,frame.size);
  assert.equal(host.width,960);
  session.render(frame);session.dispose();
  assert.equal(host.width,0);assert.equal(host.height,0);
});

test('bars use original datum indices with shared renderer picking and clipped hit regions',()=>{
  const frame=compile('bar',chartData);
  const bars=frame.nodes.find(n=>n.kind==='group').children.filter(n=>n.kind==='rect');
  assert.deepEqual(bars.map(n=>n.id.split(':').at(-1)),['0','1','3']);
  const host=makeHost(),session=createCanvasRenderer().mount(host,frame.size);
  session.render(frame);
  for(const bar of bars){
    const point={x:bar.rect.x+bar.rect.width/2,y:bar.rect.y+bar.rect.height/2};
    assert.equal(session.hitTest(point)?.datumIndex,Number(bar.id.split(':').at(-1)));
  }
  session.dispose();
});

test('Canvas renderer rejects unsafe plugin paint values and restores context state',()=>{
  const frame=sceneFrame(1,{width:100,height:100,dpr:1},[
    {kind:'rect',id:'unsafe',rect:{x:0,y:0,width:10,height:10},fill:'url(javascript:alert(1))'}
  ]);
  const ctx=new ContextFake();
  assert.throws(()=>renderCanvasFrame(ctx,frame),/Unsafe or invalid Canvas color/);
  assert.equal(ctx.ops.filter(op=>op[0]==='save').length,ctx.ops.filter(op=>op[0]==='restore').length);
});

test('M4 browser gestures, crosshair and keyboard navigation work across SVG and Canvas',()=>{
  const original=globalThis.window;
  const pending=new Map();let counter=0;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    requestAnimationFrame(cb){const id=++counter;pending.set(id,cb);return id;},cancelAnimationFrame(id){pending.delete(id);}};
  try{
    for(const renderer of ['svg','canvas']){
      const host=makeHost();const chart=createChart(host,{type:'scatter',x:'x',y:'y',data:[{x:0,y:0},{x:10,y:10},{x:20,y:20}],renderer,
        interactions:{zoom:true,pan:true,crosshair:true},animation:{duration:100,easing:'linear'}});
      const surface=chart.element,p=chart.frame.nodes.find(n=>n.id==='plot:surface').rect;
      const point={x:p.x+p.width/2,y:p.y+p.height/2};
      const old=chart.viewport.x;
      assert.ok(old[1]>old[0]);
      const cross=[];chart.on('crosshairmove',event=>cross.push(event.data));
      const regions=[];chart.on('viewportchange',event=>regions.push(event.domains));
      surface.handlers.get('pointermove')({clientX:point.x,clientY:point.y,pointerId:10});
      assert.ok(cross.length>0);
      const wheel={clientX:point.x,clientY:point.y,deltaY:-140,preventDefault(){this.prevented=true;}};
      surface.handlers.get('wheel')(wheel);
      assert.equal(wheel.prevented,true);
      assert.ok(chart.viewport.x[1]-chart.viewport.x[0]<old[1]-old[0]);
      surface.handlers.get('pointerdown')({button:0,pointerId:10,clientX:point.x,clientY:point.y});
      const before=chart.viewport.x;
      surface.handlers.get('pointermove')({pointerId:10,clientX:point.x+24,clientY:point.y});
      surface.handlers.get('pointerup')({pointerId:10});
      assert.ok(chart.viewport.x[0]<before[0]);
      const key={key:'+',preventDefault(){this.prevented=true;}};
      surface.handlers.get('keydown')(key);assert.ok(key.prevented);
      assert.ok(regions.length>=3);
      const value=chart.screenToData(point),pixel=chart.dataToScreen(value);
      assert.ok(Math.abs(pixel.x-point.x)<1e-5);
      chart.resetZoom();assert.ok(Math.abs(chart.viewport.x[0]-old[0])<1e-6);
      chart.setData([{x:0,y:1},{x:10,y:3},{x:20,y:2}]);
      assert.equal(chart.animating,true);
      for(const t of [0,50,100]){
        const queued=[...pending.values()];pending.clear();for(const cb of queued)cb(t);
      }
      assert.equal(chart.animating,false);
      assert.equal(pending.size,0);
      assert.ok(chart.toSVG().includes('<svg'));
      chart.destroy();assert.equal(surface.handlers.size,0);assert.equal(host.style.position,'');
    }
  }finally{globalThis.window=original;}
});

test('M4 reduced-motion setting disables data-transition animation',()=>{
  const original=globalThis.window;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},
    matchMedia:query=>({matches:query.includes('reduced-motion'),addEventListener(){},removeEventListener(){}}),
    requestAnimationFrame(){throw new Error('reduced motion should not schedule frames');},cancelAnimationFrame(){}};
  try{
    const chart=createChart(makeHost(),{type:'line',x:'x',y:'y',data:[{x:0,y:1},{x:1,y:2}],animation:true});
    chart.setData([{x:0,y:2},{x:1,y:3}]);assert.equal(chart.animating,false);chart.destroy();
  }finally{globalThis.window=original;}
});

test('M4 transitions suppress stale hit indices, and reject invalid animation configuration',()=>{
  const original=globalThis.window;let rafId=0;const ticks=new Map();
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},
    matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    requestAnimationFrame(cb){const id=++rafId;ticks.set(id,cb);return id;},cancelAnimationFrame(id){ticks.delete(id);}};
  try{
    assert.throws(()=>createChart(makeHost(),{type:'scatter',x:'x',y:'y',data:[{x:0,y:1}],animation:{duration:100,easing:'strange'}}),/easing/);
    const chart=createChart(makeHost(),{type:'scatter',x:'x',y:'y',data:[{x:0,y:0},{x:10,y:10},{x:20,y:20}],animation:{duration:100}});
    const oldPoints=chart.frame.nodes.find(n=>n.kind==='group').children.find(n=>n.kind==='point-batch').xy;
    chart.setData([{x:5,y:2}]);
    assert.equal(chart.animating,true);
    const first=[...ticks.values()];ticks.clear();for(const cb of first)cb(0);
    assert.equal(chart.animating,true);
    // Without picking suppression, this would reference an old datumIndex 2 against one new sample.
    chart.element.handlers.get('pointermove')({clientX:oldPoints[4],clientY:oldPoints[5]});
    assert.equal(chart.element.handlers.has('pointermove'),true);
    for(const t of [50,100]){const queued=[...ticks.values()];ticks.clear();for(const cb of queued)cb(t);}
    assert.equal(chart.animating,false);
    chart.setData([{x:3,y:6}]);chart.destroy();assert.equal(ticks.size,0);
  }finally{globalThis.window=original;}
});

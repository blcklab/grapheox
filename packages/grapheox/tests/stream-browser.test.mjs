import test from 'node:test';
import assert from 'node:assert/strict';
import {createChart} from '../dist/browser/index.js';

class FakeContext {
  save(){} restore(){} setTransform(){} clearRect(){} fillRect(){} strokeRect(){} beginPath(){}
  rect(){} clip(){} moveTo(){} lineTo(){} closePath(){} arc(){} fill(){}
  stroke(){} translate(){} rotate(){} fillText(){}
}
class FakeNode {
  constructor(tag,doc,ns='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=ns;this.children=[];this.childNodes=this.children;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',width:'',height:'',cssText:''};
    this.clientWidth=480;this.clientHeight=320;this.width=0;this.height=0;this.textContent='';
    this.ctx=tag==='canvas'?new FakeContext():null;
  }
  setAttribute(k,v){this.attributes.set(k,v);} removeAttribute(k){this.attributes.delete(k);}
  getAttribute(k){return this.attributes.get(k)??null;} getContext(){return this.ctx;}
  appendChild(child){child.parent=this;this.children.push(child);return child;}
  replaceChildren(...kids){this.children=kids;this.childNodes=kids;for(const c of kids)c.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  addEventListener(k,fn){this.handlers.set(k,fn);}removeEventListener(k){this.handlers.delete(k);}
  querySelector(sel){if(sel==='svg[data-grapheox]')return this.children.find(n=>n.tagName==='svg');if(sel==='canvas[data-grapheox]')return this.children.find(n=>n.tagName==='canvas');return null;}
  getBoundingClientRect(){return {left:0,top:0,width:480,height:320};}
}
function host(){const d={createElementNS:(ns,tag)=>new FakeNode(tag,d,ns),createElement:tag=>new FakeNode(tag,d)};return new FakeNode('div',d);}
function environment(){
  const prev=globalThis.window;let id=0;const scheduled=new Map();
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),
    requestAnimationFrame:fn=>{const key=++id;scheduled.set(key,fn);return key;},cancelAnimationFrame:key=>scheduled.delete(key)};
  return {get pending(){return scheduled.size;},tick(){const fns=[...scheduled.values()];scheduled.clear();fns.forEach(f=>f(0));},restore(){globalThis.window=prev;}};
}
for(const renderer of ['svg','canvas']){
  test(`streaming ${renderer} chart coalesces samples, bounds retention and repaints after flush`,()=>{
    const env=environment();
    try{
      const chart=createChart(host(),{renderer,type:'scatter',x:'at',y:'v',theme:'dark',data:[{at:0,v:2}],streaming:{maxPoints:3,maxFPS:60}});
      const original=chart.frame.revision, events=[];
      chart.on('streamappend',e=>events.push(e));
      const batch=chart.appendBatch([{at:1,v:3},{at:2,v:4},{at:3,v:5},{at:4,v:6}]);
      assert.deepEqual(batch,{appended:4,evicted:2,length:3});
      assert.equal(chart.frame.revision,original,'ingestion must not force synchronous redraw');
      assert.equal(env.pending,1,'one requestAnimationFrame for many points');
      assert.equal(chart.streamStats().length,3);
      assert.equal(events.length,1);assert.equal(events[0].evicted,2);
      chart.flushStream();assert.ok(chart.frame.revision>original);assert.equal(env.pending,0);
      const points=chart.frame.nodes.find(n=>n.id==='plot:marks').children.find(n=>n.kind==='point-batch');
      assert.deepEqual([...points.indices],[0,1,2]);
      chart.pauseStream();chart.appendData({at:5,v:7});assert.equal(env.pending,0);
      const rev=chart.frame.revision;chart.resumeStream();assert.equal(env.pending,1);
      chart.flushStream();assert.ok(chart.frame.revision>rev);
      const swapped=[{at:20,v:21},{at:21,v:22}];chart.setData(swapped);
      assert.equal(chart.streamStats().length,2);
      assert.ok(chart.toSVG().includes('<svg'));
      chart.appendData({at:22,v:23});assert.equal(env.pending,1);
      chart.destroy();assert.equal(env.pending,0);
      assert.throws(()=>chart.appendData({at:30,v:31}),/destroyed/);
    }finally{env.restore();}
  });
}
test('streaming API is opt-in and invalid input never schedules a draw',()=>{
  const env=environment();try{
    const plain=createChart(host(),{type:'line',x:'at',y:'v',data:[{at:1,v:1}]});
    assert.throws(()=>plain.appendData({at:2,v:2}),/Enable streaming/);plain.destroy();
    const chart=createChart(host(),{type:'line',x:'at',y:'v',data:[],streaming:{maxPoints:3,timeField:'at',windowMs:100}});
    assert.throws(()=>chart.appendBatch([{at:1,v:1},{at:0,v:2}]),/nondecreasing/);
    assert.equal(env.pending,0);assert.equal(chart.streamStats().length,0);
    assert.throws(()=>chart.appendData({at:1,v:1},'unknown'),/Unknown streaming dataId/);
    chart.destroy();
  }finally{env.restore();}
});

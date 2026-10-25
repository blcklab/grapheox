import test from 'node:test';
import assert from 'node:assert/strict';
import {createChart} from '../dist/browser/index.js';

/** An isolated DOM contract fake, not a replacement for cross-browser visual tests. */
class ElementFake {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;this.children=[];this.childNodes=this.children;
    this.attributes=new Map();this.handlers=new Map();this.style={position:'',cssText:''};this.clientWidth=480;this.clientHeight=300;this.textContent='';
  }
  setAttribute(key,value){this.attributes.set(key,value);}
  removeAttribute(key){this.attributes.delete(key);}
  getAttribute(key){return this.attributes.get(key)??null;}
  appendChild(child){child.parent=this;this.children.push(child);return child;}
  replaceChildren(...kids){this.children=kids;this.childNodes=this.children;for(const child of kids)child.parent=this;}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);}
  addEventListener(name,callback){this.handlers.set(name,callback);}
  removeEventListener(name){this.handlers.delete(name);}
  querySelector(query){if(query==='svg[data-grapheox]')return this.children.find(c=>c.tagName==='svg');return null;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
}
const makeHost=()=>{
  const doc={createElementNS(namespaceURI,tag){return new ElementFake(tag,doc,namespaceURI);},createElement(tag){if(tag==='canvas')return {getContext(){return null;}};return new ElementFake(tag,doc);}};
  return new ElementFake('div',doc);
};

test('browser chart mounts and redraws, picks original data and tears down event listeners',()=>{
  const previousWindow=globalThis.window;
  globalThis.window={devicePixelRatio:2,getComputedStyle:()=>({position:'static'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const host=makeHost();
    const chart=createChart(host,{type:'scatter',x:'t',y:'v',data:[{t:0,v:1},{t:1,v:null},{t:2,v:3}],theme:'scientific'});
    assert.equal(host.children.some(n=>n.tagName==='svg'),true);
    assert.equal(chart.frame.size.width,480);
    assert.equal(chart.frame.size.height,300);
    assert.equal(chart.frame.size.dpr,2);
    assert.ok(chart.toSVG().includes('<svg'));
    const pts=chart.frame.nodes.at(-1).children.find(n=>n.kind==='point-batch');
    assert.deepEqual([...pts.indices],[0,2]);
    const hits=[];const stop=chart.on('pointactivate',e=>hits.push(e.hit.datumIndex));
    const svg=chart.element;
    svg.handlers.get('click')({clientX:pts.xy[2],clientY:pts.xy[3]});
    assert.deepEqual(hits,[2]);stop();
    const revision=chart.frame.revision;
    chart.setData([{t:0,v:20},{t:1,v:30}]);
    assert.ok(chart.frame.revision>revision);
    chart.setTheme('light');chart.resize();
    chart.destroy();chart.destroy();
    assert.equal(chart.destroyed,true);
    assert.equal(host.children.some(n=>n.tagName==='svg'),false);
    assert.equal(host.style.position,'');
    assert.throws(()=>chart.render(),/destroyed/);
  }finally{globalThis.window=previousWindow;}
});

test('unknown theme throws instead of silently falling back to light',()=>{
  const previousWindow=globalThis.window;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    assert.throws(()=>createChart(makeHost(),{type:'line',data:[{x:1,y:2}],x:'x',y:'y',theme:'not-real'}),/Unknown theme/);
  }finally{globalThis.window=previousWindow;}
});

test('scientific annotations update in place and disappear when omitted from next specification',()=>{
  const previousWindow=globalThis.window;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}})};
  try{
    const chart=createChart(makeHost(),{type:'line',x:'t',y:'v',data:[{t:0,v:10},{t:1,v:20}],
      annotations:[{id:'ref',type:'reference-line',axis:'y',value:15,dashed:true}],theme:'light'});
    const node=()=>chart.frame.nodes.find(n=>n.id==='annotation:ref');
    assert.equal(node()?.kind,'path');
    const element=chart.element;
    chart.setSpec({type:'line',x:'t',y:'v'});
    assert.equal(node(),undefined,'setSpec without annotations must remove old annotations');
    chart.setSpec({layers:[{id:'s',type:'line',x:'t',y:'v'}],annotations:[{id:'note',type:'text',at:{space:'data',x:1,y:20},text:'Success'}]});
    assert.ok(chart.frame.nodes.some(n=>n.id==='annotation:note'));
    assert.equal(chart.element,element,'structure changes should reuse mounted renderer');
    const revision=chart.frame.revision;
    assert.throws(()=>chart.setSpec({layers:[{id:'s',type:'line',x:'t',y:'v'}],annotations:[{id:'x',type:'text',at:{space:'screen',x:'bad',y:1},text:'wrong'}]}),/Screen coordinates/);
    assert.ok(chart.frame.nodes.some(n=>n.id==='annotation:note'));
    assert.equal(chart.frame.revision,revision);
    chart.destroy();
  }finally{globalThis.window=previousWindow;}
});

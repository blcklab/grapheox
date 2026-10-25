import test from 'node:test';
import assert from 'node:assert/strict';
import {createChart} from '../dist/browser/index.js';
import {mountScientificGallery,bindScientificGallery,disposeScientificGallery} from '../../../examples/showcase/scientific-gallery.js';

class Element {
  constructor(tag,doc,namespaceURI='http://www.w3.org/1999/xhtml'){
    this.tagName=tag;this.ownerDocument=doc;this.namespaceURI=namespaceURI;
    this.children=[];this.childNodes=this.children;this.attributes=new Map();this.handlers=new Map();
    this.style={position:'',cssText:''};this.clientWidth=660;this.clientHeight=420;this.textContent='';this.value='';this.src='';
  }
  setAttribute(k,v){this.attributes.set(k,v);}getAttribute(k){return this.attributes.get(k)??null;}
  removeAttribute(k){this.attributes.delete(k);}remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);}
  appendChild(x){x.parent=this;this.children.push(x);return x;}
  replaceChildren(...xs){this.children=xs;this.childNodes=this.children;if(xs.some(x=>x.tagName==='option'))this.value=(xs.find(x=>x.selected)??xs[0]).value;}
  addEventListener(k,f){this.handlers.set(k,f);}removeEventListener(k){this.handlers.delete(k);}
  querySelector(q){return q==='svg[data-grapheox]'?this.children.find(x=>x.tagName==='svg'):null;}
  getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth,height:this.clientHeight};}
  click(){this.clicked=true;}
  fire(kind){const handler=this.handlers.get(kind);assert.ok(handler,`Missing ${kind} on ${this.tagName}`);return handler({currentTarget:this});}
}

test('Scientific 6 gallery charts mount, update, change spec, and export a publication figure',async()=>{
  const oldWindow=globalThis.window,oldDocument=globalThis.document;
  const elements=new Map();
  const doc={createElementNS(ns,tag){return new Element(tag,doc,ns);},createElement(tag){if(tag==='canvas')return {getContext(){return null;}};return new Element(tag,doc);},
    getElementById(id){if(!elements.has(id))elements.set(id,new Element('div',doc));return elements.get(id);},
    body:new Element('body',null)};
  globalThis.document=doc;
  globalThis.window={devicePixelRatio:1,getComputedStyle:()=>({position:'relative'}),matchMedia:()=>({matches:false,addEventListener(){},removeEventListener(){}}),addEventListener(){},removeEventListener(){}};
  const charts=new Map(),errors=[];
  try{
    mountScientificGallery((id,opts)=>charts.set(id,createChart(doc.getElementById(id),{renderer:'svg',...opts})));
    assert.equal(charts.size,4);
    for(const [id,chart] of charts){assert.match(chart.toSVG(),/<svg/);assert.ok(chart.frame.nodes.length>3,id);}
    assert.match(doc.getElementById('publication-status').textContent,/4 research panels.*0 validation issues/);
    bindScientificGallery(id=>charts.get(id),error=>errors.push(error));
    const first=charts.get('publication-radial').element;
    doc.getElementById('publication-scale').fire('click');
    assert.equal(charts.get('publication-radial').element,first,'scale toggling must not remount');
    assert.match(doc.getElementById('publication-scale').textContent,/shared/);
    doc.getElementById('publication-annotations').fire('click');
    assert.ok(!charts.get('publication-fit').frame.nodes.some(n=>n.id==='annotation:equation'));
    doc.getElementById('publication-refresh').fire('click');
    const view=doc.getElementById('publication-view');view.value='comparison';view.fire('change');
    assert.match(doc.getElementById('publication-status').textContent,/2 aligned panels.*0 validation issues/);
    assert.equal(doc.getElementById('publication-share').disabled,false);
    const preset=doc.getElementById('publication-preset');preset.value='thesis';preset.fire('change');
    assert.match(doc.getElementById('publication-status').textContent,/thesis/);
    doc.getElementById('publication-export-svg').fire('click');
    assert.deepEqual(errors,[]);
  }finally{
    disposeScientificGallery();for(const chart of charts.values())chart.destroy();
    globalThis.window=oldWindow;globalThis.document=oldDocument;
  }
});

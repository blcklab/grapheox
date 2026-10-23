import test from 'node:test';
import assert from 'node:assert/strict';
import {createScale} from '../dist/scales/scales.js';
import {screenToData,dataToScreen,zoomDomains,panDomains,inPlot} from '../dist/interactions/index.js';
const coords=(xspec={type:'linear',domain:[0,100]},yspec={type:'linear',domain:[0,200]})=>({
  plot:{x:10,y:20,width:200,height:100},
  x:{mapping:createScale(xspec,[],[10,210]),spec:xspec},
  y:{mapping:createScale(yspec,[],[120,20]),spec:yspec}
});
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,`${x} != ${y}`);
test('screen/data coordinate conversions invert on x and y, including reversed y range',()=>{
  const c=coords(),screen=dataToScreen({x:25,y:80},c);near(screen.x,60);near(screen.y,80);
  const actual=screenToData(screen,c);near(actual.x,25);near(actual.y,80);
  assert.equal(inPlot({x:10,y:20},c.plot),true);assert.equal(inPlot({x:9,y:20},c.plot),false);
});
test('zoom anchors pointer data and pans in expected screen direction',()=>{
  const c=coords(),anchor={x:60,y:70};
  const result=zoomDomains(c,anchor,2);
  near(result.x[0],12.5);near(result.x[1],62.5);near(result.y[0],50);near(result.y[1],150);
  const moved=panDomains(c,20,10);
  near(moved.x[0],-10);near(moved.x[1],90);near(moved.y[0],20);near(moved.y[1],220);
  assert.equal(zoomDomains(c,anchor,2,'x').y,undefined);
  assert.throws(()=>zoomDomains(c,anchor,0),/Zoom factor/);
});
test('log and symlog interactions use transformed screen axes, categorical axes stay untouched',()=>{
  const log=coords({type:'log',domain:[1,1000]});
  const p={x:110,y:70},anchor=screenToData(p,log).x;
  const zoom=zoomDomains(log,p,2,'x');
  const next=coords({type:'log',domain:zoom.x});near(next.x.mapping.map(anchor),p.x);
  const sym=coords({type:'symlog',domain:[-100,100]});
  const newDomain=panDomains(sym,30,0,'x');assert.ok(newDomain.x[0]<-100);
  const band=coords({type:'band',domain:['a','b','c']});
  assert.equal(zoomDomains(band,p,2,'x'),null);
  assert.equal(panDomains(band,10,0,'x'),null);
});

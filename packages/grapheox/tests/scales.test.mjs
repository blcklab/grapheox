import test from 'node:test';
import assert from 'node:assert/strict';
import {createScale,domainForNumeric} from '../dist/core/index.js';
const close=(actual,expected,atol=1e-9,rtol=1e-10)=>assert.ok(Math.abs(actual-expected)<=atol+rtol*Math.abs(expected),`${actual} != ${expected}`);

test('linear and time numeric reference values and reverse ranges',()=>{
  const linear=createScale({type:'linear',domain:[-10,30]},[],[100,500]);
  close(linear.map(10),300);close(linear.invert(300),10);
  const time=createScale({type:'time',domain:[1700000000000,1700000001000]},[],[900,100]);
  close(time.map(1700000000500),500);close(time.invert(500),1700000000500,0.0001);
});

test('log and signed symlog reference values and domain validation',()=>{
  const log=createScale({type:'log',domain:[1,1000]},[],[0,300]);
  close(log.map(10),100);close(log.map(100),200);close(log.invert(200),100);
  assert.ok(Number.isNaN(log.map(0)));
  assert.throws(()=>createScale({type:'log',domain:[-1,9]},[],[0,10]),/positive/);
  const symlog=createScale({type:'symlog',constant:2,domain:[-100,100]},[],[0,400]);
  close(symlog.map(0),200);close(symlog.invert(symlog.map(-12)),-12);
  assert.throws(()=>createScale({type:'symlog',constant:0,domain:[-1,1]},[],[0,1]),/positive/);
});

test('band domain auto-inference, unknowns and bounds',()=>{
  const b=createScale({type:'band',padding:0},['A','B','A'],[0,300]);
  close(b.map('A'),75);close(b.map('B'),225);
  assert.equal(b.invert(225),'B');assert.ok(Number.isNaN(b.map('missing')));
  assert.throws(()=>createScale({type:'band',padding:1},['a'],[0,100]),/padding/);
});

test('constant domains and intentionally empty numeric data',()=>{
  const c=createScale({type:'linear',domain:[4,4]},[],[0,100]);
  close(c.map(4),50);close(c.invert(50),4);
  assert.throws(()=>createScale({type:'linear'},[],[0,100]),/Cannot infer/);
  assert.deepEqual(domainForNumeric([Number.NaN,3,4],true),[0,4]);
});

test('seeded numerical round-trip properties',()=>{
  let state=1234567;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  for(let trial=0;trial<2000;trial++){
    const a=(rand()-.5)*1e5,b=a+1+rand()*1e4,v=a+rand()*(b-a);
    const s=createScale({type:'linear',domain:[a,b]},[],[20,850]);
    close(s.invert(s.map(v)),v,1e-7,1e-10);
  }
});

test('large-magnitude and flat-output range scale behavior',()=>{
  const extreme=createScale({type:'linear',domain:[-1e308,1e308]},[],[0,100]);
  close(extreme.map(0),50);
  assert.ok(Number.isFinite(extreme.invert(50)));
  const flat=createScale({type:'linear',domain:[0,10]},[],[23,23]);
  close(flat.map(5),23);close(flat.invert(23),5);
  assert.deepEqual(domainForNumeric(Array(250000).fill(3),true),[0,3]);
});

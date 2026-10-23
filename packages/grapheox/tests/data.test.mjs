import test from 'node:test';
import assert from 'node:assert/strict';
import { dataView, DataStore } from '../dist/core/index.js';

test('row and columnar inputs produce equivalent data views', () => {
  const rows=[{t:0,v:2.5,label:'A'},{t:1,v:3.25,label:'B'}];
  const cols={kind:'columns',length:2,columns:{t:new Float64Array([0,1]),v:new Float64Array([2.5,3.25]),label:['A','B']}};
  const a=dataView(rows),b=dataView(cols);
  for(const key of ['t','v','label'])for(let i=0;i<2;i++)assert.equal(a.get(i,key),b.get(i,key));
  assert.equal(b.getNumeric(0,'label'),null);
  assert.equal(b.get(0,'missing'),null);
});

test('normalization isolates caller mutations, sanitizes nonfinite numerics',()=>{
  const src=new Float32Array([3,7]);
  const view=dataView({kind:'columns',length:2,columns:{v:src}});
  src[0]=99;
  assert.equal(view.getNumeric(0,'v'),3);
  const rows=[{v:2}];const rowView=dataView(rows);rows[0].v=800;
  assert.equal(rowView.get(0,'v'),2);
  assert.equal(dataView([{v:NaN},{v:Infinity}]).getNumeric(0,'v'),null);
  assert.equal(dataView([{v:NaN},{v:Infinity}]).getNumeric(1,'v'),null);
});

test('data validation rejects shape, length and invalid index',()=>{
  assert.throws(()=>dataView({kind:'columns',length:4,columns:{x:new Int32Array(2)}}),/expected length/);
  assert.throws(()=>dataView({kind:'columns',length:-1,columns:{}}),/nonnegative/);
  assert.throws(()=>dataView([{x:[] }]),/Data cells/);
  assert.throws(()=>dataView([{x:1}]).get(2,'x'),/out of bounds/);
  assert.throws(()=>dataView({kind:'columns',length:1,columns:{x:new DataView(new ArrayBuffer(8))}}),/Invalid column/);
});

test('DataStore replaces data atomically and revisions advance',()=>{
  const store=new DataStore();
  store.replace({main:[{x:1}]});const rev=store.revision;
  assert.throws(()=>store.replace({main:{kind:'columns',length:3,columns:{x:[1]}}}),/expected length/);
  assert.equal(store.revision,rev);assert.equal(store.get('main').get(0,'x'),1);
  store.replace({next:[{x:5}]});assert.throws(()=>store.get('main'),/Unknown/);
  assert.equal(store.get('next').get(0,'x'),5);assert.equal(store.revision,rev+1);
  store.clear();assert.throws(()=>store.get('next'),/Unknown/);
});

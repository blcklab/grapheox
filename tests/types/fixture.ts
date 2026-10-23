import {createEngine, simpleSpec, type ChartSpec, type DataInput, type ChartPlugin} from '../../packages/grapheox/dist/core/index.js';
interface Measurement {time:number;signal:number;lo:number;hi:number}
const rows:readonly Measurement[]=[{time:0,signal:1,lo:0.8,hi:1.2}];
const cols:DataInput<Measurement>={kind:'columns',length:1,columns:{time:new Float64Array([0]),signal:new Float64Array([1]),lo:new Float32Array([0.8]),hi:new Float32Array([1.2])}};
const spec:ChartSpec<Measurement>={layers:[{id:'series',type:'line',x:'time',y:'signal'},{id:'band',type:'band',x:'time',y0:'lo',y1:'hi'}]};
const p:ChartPlugin={id:'example',version:'1',apiVersion:1,setup(r){r.registerMark('plugin:custom',()=>[]);}};
const e=createEngine({plugins:[p]});
const out=e.compile(spec,{main:cols},{size:{width:500,height:250,dpr:1},measureText:t=>({width:t.length*6,ascent:10,descent:3})});
const rev:number=out.frame.revision;
void rev;void rows;e.dispose();
const sugar:ChartSpec<Measurement>=simpleSpec('line','time','signal');
void sugar;
// @ts-expect-error missing field names should fail at compile time
simpleSpec<Measurement>('line','time','does-not-exist');
// @ts-expect-error wrong band field should fail
const bad:ChartSpec<Measurement>={layers:[{id:'x',type:'band',x:'time',y0:'lo',y1:'bad'}]};
void bad;

// M5 scientific types remain headless and preserve field-name checking.
import {describe, boxStatistics, histogram, linearRegression} from '../../packages/grapheox/dist/scientific/index.js';
const stats=describe([1,2,3]);const quartiles=boxStatistics([1,2,3,4]);const hist=histogram([1,2,3],{bins:2});
const slope=linearRegression([{x:0,y:1},{x:1,y:2}]).slope;
void stats;void quartiles;void hist;void slope;
const errors:ChartSpec<Measurement>={layers:[{id:'error',type:'errorbar',x:'time',y:'signal',low:'lo',high:'hi'}]};
void errors;
// @ts-expect-error the high endpoint must exist in Measurement
const errorInvalid:ChartSpec<Measurement>={layers:[{id:'error',type:'errorbar',x:'time',y:'signal',low:'lo',high:'not-a-field'}]};
void errorInvalid;

const floatMean:number=describe(new Float64Array([1,2,3])).mean;
void floatMean;

import {StreamBuffer} from '../../packages/grapheox/dist/streaming/index.js';
const liveBuffer=new StreamBuffer({maxPoints:10});liveBuffer.append({x:1,y:2});
void liveBuffer.stats;

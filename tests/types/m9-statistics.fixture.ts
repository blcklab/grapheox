import type {ChartSpec} from '../../packages/grapheox/dist/core/index.js';
import type {BrowserChartOptions} from '../../packages/grapheox/dist/browser/index.js';
import {kernelDensity,normalQQ} from '../../packages/grapheox/dist/statistics/index.js';
type Measure={group:string;value:number};
const rows:Measure[]=[{group:'Control',value:3}];
const violin:BrowserChartOptions<Measure>={type:'violin',x:'group',y:'value',data:rows,bandwidth:1,theme:'scientific'};
const swarm:BrowserChartOptions<Measure>={type:'beeswarm',x:'group',y:'value',radius:2.5,data:rows};
const ridge:BrowserChartOptions<Measure>={type:'ridgeline',group:'group',value:'value',data:rows};
const density:BrowserChartOptions<Measure>={type:'density',value:'value',data:rows};
const ecdf:BrowserChartOptions<Measure>={type:'ecdf',value:'value',data:rows};
const qq:BrowserChartOptions<Measure>={type:'qq',value:'value',data:rows};
const multi:ChartSpec<Measure>={layers:[{id:'density',type:'density',value:'value',dataId:'control'},{id:'qq',type:'qq',value:'value',dataId:'treatment'}]};
void violin;void swarm;void ridge;void density;void ecdf;void qq;void multi;
void kernelDensity(new Float64Array([1,2,3]));void normalQQ([1,2,3]);
// @ts-expect-error invalid field must be rejected
const bad:BrowserChartOptions<Measure>={type:'violin',x:'missing',y:'value',data:rows};void bad;
// @ts-expect-error ridgeline requires value field
const badRidge:ChartSpec<Measure>={layers:[{id:'ridge',type:'ridgeline',group:'group'}]};void badRidge;

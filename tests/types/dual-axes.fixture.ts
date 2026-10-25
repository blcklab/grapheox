import {createEngine,type ChartSpec} from '../../packages/grapheox/dist/core/index.js';
import {composeSvgFigure} from '../../packages/grapheox/dist/figure/index.js';
type Sample={time:number;efficiency:number;capacity:number};
const spec:ChartSpec<Sample>={
 layers:[{id:'e',type:'line',x:'time',y:'efficiency'}, {id:'c',type:'line',x:'time',y:'capacity',yAxis:'right'}],
 axes:{x:{scale:{type:'linear'}},y:{scale:{type:'linear'},unit:'%'},yRight:{scale:{type:'linear'},unit:'mg/g'}}
};
const engine=createEngine();const data=[{time:0,efficiency:5,capacity:30}];
const model=engine.compile(spec,{main:data},{size:{width:500,height:300,dpr:1},measureText:s=>({width:s.length*7,ascent:10,descent:3})});
const rightMapping=model.coordinates.yRight?.mapping;
void rightMapping;engine.dispose();
composeSvgFigure([{spec,data}],{sharedDomains:{x:true,yRight:true}});
// @ts-expect-error unknown Y axis name must be rejected
const invalid:ChartSpec<Sample>={layers:[{id:'b',type:'line',x:'time',y:'capacity',yAxis:'other'}]};
void invalid;

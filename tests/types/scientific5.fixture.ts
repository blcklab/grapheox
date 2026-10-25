import {createEngine,type ChartSpec} from '../../packages/grapheox/dist/core/index.js';
import type {ScientificAnnotation,PublicationLegend} from '../../packages/grapheox/dist/scientific/index.js';
import {composeSvgFigure} from '../../packages/grapheox/dist/figure/index.js';
type Sample={time:number;efficiency:number;capacity:number};
const annotations:ScientificAnnotation[]=[
 {id:'reference',type:'reference-line',axis:'yRight',value:200,dashed:true},
 {id:'equation',type:'equation',at:{space:'data',x:2,y:45,yAxis:'left'},text:'y = 3.70x⁰·⁴'},
 {id:'significance',type:'significance',at:{space:'screen',x:120,y:30},text:'ab'},
 {id:'arrow',type:'arrow',from:{space:'screen',x:100,y:100},to:{space:'screen',x:120,y:110}},
];
const legend:PublicationLegend={items:[{group:'MP',label:'Treatment',color:'#3366cc',symbol:'line'}],boxed:true,columns:1};
const spec:ChartSpec<Sample>={layers:[{id:'e',type:'line',x:'time',y:'efficiency'},{id:'c',type:'line',x:'time',y:'capacity',yAxis:'right'}],
 axes:{x:{scale:{type:'linear'}},y:{scale:{type:'linear'}},yRight:{scale:{type:'linear'}}},annotations,legend};
const data=[{time:0,efficiency:5,capacity:120}];
const engine=createEngine(); engine.compile(spec,{main:data},{size:{width:540,height:350,dpr:1},measureText:t=>({width:t.length*6,ascent:10,descent:3})});engine.dispose();
composeSvgFigure([{spec,data,panelLabel:'(a)'}],{legend});
// @ts-expect-error bad annotation kind
const invalid:ScientificAnnotation={id:'bad',type:'unsupported',text:'a'};
// @ts-expect-error publication legend symbol is validated at type level
const invalidLegend:PublicationLegend={items:[{label:'a',color:'#ffffff',symbol:'star'}]};
void invalid;void invalidLegend;

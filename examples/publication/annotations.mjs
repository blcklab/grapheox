/** Scientific 5 demo. Synthetic measurements, not a reproduction of published studies. */
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
import {composeSvgFigure} from '../../packages/grapheox/dist/figure/index.js';
import {powerLawRegression} from '../../packages/grapheox/dist/scientific/index.js';

const times=Array.from({length:11},(_,i)=>i*10);
const removal=times.map(t=>({time:t,removal:12+77*(1-Math.exp(-t/27)),capacity:65+620*(1-Math.exp(-t/34))}));
const fitSamples=Array.from({length:14},(_,i)=>i+1);
const measurements=fitSamples.map(x=>({x,y:3.7*x**0.4+((x%3)-1)*.08}));
const fit=powerLawRegression(measurements);
const regression=measurements.map(d=>({...d,prediction:fit.predict(d.x)}));
const pores=[
  {group:'Surface',category:'Control',value:33},
  {group:'Surface',category:'MP',value:46},
  {group:'Surface',category:'NT',value:39},
  {group:'Deep',category:'Control',value:18},
  {group:'Deep',category:'MP',value:29},
  {group:'Deep',category:'NT',value:23},
];
const panels=[
  {panelLabel:'A',title:'Dynamic uptake over time',subtitle:'Left: removal (%) · right: capacity (mg/g)',data:removal,
    spec:{layers:[{id:'removal',type:'line',x:'time',y:'removal',color:'#2669bf'},
      {id:'capacity',type:'line',x:'time',y:'capacity',yAxis:'right',color:'#e05e44'}],
      axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},y:{scale:{type:'linear',domain:[0,100]},title:'Removal',unit:'%'},yRight:{scale:{type:'linear',domain:[0,800]},title:'Capacity',unit:'mg/g'}},
      theme:'light',legend:false,
      annotations:[{id:'target',type:'reference-line',axis:'y',value:75,color:'#6b7280',dashed:true,text:'Target 75%'},
        {id:'arrow',type:'arrow',from:{space:'data',x:37,y:80},to:{space:'data',x:50,y:77},color:'#475569',text:'Uptake plateau'},
        {id:'significance',type:'significance',at:{space:'data',x:88,y:89},text:'a',color:'#2669bf',offsetY:-11}]}}
  ,{panelLabel:'B',title:'Power-law fit & observed values',subtitle:'Synthetic adsorption dataset',data:regression,
    spec:{layers:[{id:'observations',type:'scatter',x:'x',y:'y',color:'#647ee9',symbol:'diamond'},
      {id:'prediction',type:'line',x:'x',y:'prediction',color:'#0f766e'}],theme:'light',legend:false,
      axes:{x:{scale:{type:'linear'},title:'Normalized exposure'},y:{scale:{type:'linear'},title:'Response'}},
      annotations:[{id:'equation',type:'equation',at:{space:'screen',x:430,y:76},text:`y = ${fit.coefficient.toFixed(2)} · x^${fit.exponent.toFixed(2)}`,color:'#0f766e',anchor:'start'},
        {id:'fitQuality',type:'text',at:{space:'screen',x:430,y:100},text:`R² = ${fit.rSquaredOriginal.toFixed(3)}`,color:'#334155',anchor:'start'}]}}
  ,{panelLabel:'C',title:'Radial pore group comparison',subtitle:'Independent sector scales, synthetic data',data:pores,
    spec:{layers:[{id:'radial',type:'radial-faceted-bar',group:'group',category:'category',value:'value',colorBy:'category',scaleMode:'independent',centerLabel:'Pore profile'}],theme:'light',legend:false,
      annotations:[{id:'a',type:'significance',at:{space:'screen',x:412,y:134},text:'a',color:'#dc2626'},
        {id:'b',type:'significance',at:{space:'screen',x:205,y:270},text:'b',color:'#2669bf'}]}}
];
const svg=composeSvgFigure(panels,{columns:2,panelWidth:640,panelHeight:430,title:'Grapheox · Scientific publication figure',description:'Illustrative experimental data, not a research result',
  legend:{title:'Measurement and treatment keys',position:'bottom',boxed:true,columns:3,items:[
    {group:'Panel A',label:'Removal',color:'#2669bf',symbol:'line'},
    {group:'Panel A',label:'Capacity',color:'#e05e44',symbol:'line'},
    {group:'Panel B',label:'Observations',color:'#647ee9',symbol:'diamond'},
    {group:'Panel B',label:'Fitted curve',color:'#0f766e',symbol:'line'},
    {group:'Panel C',label:'Group a',color:'#dc2626',symbol:'square'},
    {group:'Panel C',label:'Group b',color:'#2669bf',symbol:'square'},
  ]}});
const dest=resolve(dirname(fileURLToPath(import.meta.url)),'../../.internal/scientific5-publication.svg');
writeFileSync(dest,svg);
console.log(`Wrote ${dest}`);

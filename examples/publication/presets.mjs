/** Run: node examples/publication/presets.mjs */
import {mkdir,writeFile} from 'node:fs/promises';
import {composeSvgFigure,assertPublicationSvg} from '../../packages/grapheox/dist/figure/index.js';
const radial=[
  {property:'Porosity',depth:'0–5 cm',treatment:'MP',value:36,low:34,high:38},
  {property:'Porosity',depth:'0–5 cm',treatment:'NT',value:28,low:26,high:30},
  {property:'Porosity',depth:'5–10 cm',treatment:'MP',value:43,low:40,high:46},
  {property:'Porosity',depth:'5–10 cm',treatment:'NT',value:32,low:29,high:34},
  {property:'Connectivity',depth:'0–5 cm',treatment:'MP',value:5.2,low:4.9,high:5.6},
  {property:'Connectivity',depth:'0–5 cm',treatment:'NT',value:3.7,low:3.5,high:3.9},
  {property:'Connectivity',depth:'5–10 cm',treatment:'MP',value:6.3,low:6.1,high:6.5},
  {property:'Connectivity',depth:'5–10 cm',treatment:'NT',value:4.5,low:4.3,high:4.7},
];
const kinetics=Array.from({length:13},(_,i)=>({time:i*5,removal:88*(1-Math.exp(-i/3)),capacity:125*(1-Math.exp(-i/3.6))}));
const concentrations=Array.from({length:13},(_,i)=>({t:i*5,observed:2.7*(i+1)**.42+(i%3-1)*.28,predicted:2.7*(i+1)**.42}));
const seasons=[{season:'Spring',control:12,treatment:18},{season:'Summer',control:19,treatment:28},{season:'Autumn',control:16,treatment:24},{season:'Winter',control:10,treatment:14}];
const panels=[
  {panelLabel:'A',title:'Soil pore profiles',data:radial,spec:{layers:[{id:'pore',type:'radial-faceted-bar',group:'property',category:'depth',series:'treatment',value:'value',low:'low',high:'high',scaleMode:'independent',centerLabel:'Pore',showCategoryLabels:false}],legend:false}},
  {panelLabel:'B',title:'Dual-axis kinetics',data:kinetics,spec:{layers:[{id:'removal',type:'line',x:'time',y:'removal',color:'#255da8'},{id:'capacity',type:'line',x:'time',y:'capacity',yAxis:'right',color:'#c74734'}],axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},y:{scale:{type:'linear'},title:'Removal',unit:'%'},yRight:{scale:{type:'linear'},title:'Capacity',unit:'mg/g'}},legend:false,annotations:[{id:'target',type:'reference-line',axis:'y',value:60,text:'60% threshold',dashed:true,labelPlacement:'auto'}]}},
  {panelLabel:'C',title:'Fitted response',data:concentrations,spec:{layers:[{id:'observations',type:'scatter',x:'t',y:'observed',radius:3,color:'#c74734'},{id:'fit',type:'line',x:'t',y:'predicted',color:'#255da8'}],axes:{x:{scale:{type:'linear'},title:'Elapsed',unit:'min'},y:{scale:{type:'linear'},title:'Response',unit:'a.u.'}},legend:false,annotations:[{id:'equation',type:'equation',at:{space:'screen',x:135,y:85},text:'y = 2.7(t/5 + 1)⁰·⁴²',fontSize:12,placement:'auto'},{id:'sig',type:'significance',at:{space:'data',x:20,y:5.1},text:'ab',fontSize:12,placement:'auto'}]}},
  {panelLabel:'D',title:'Seasonal comparison',data:seasons,spec:{layers:[{id:'groups',type:'grouped-bar',x:'season',series:['control','treatment']}],axes:{x:{scale:{type:'band'},title:'Season'},y:{scale:{type:'linear'},title:'Mean yield',unit:'g'}},legend:false}},
];
const svg=composeSvgFigure(panels,{preset:'journal-double',title:'Grapheox • Research figure demonstration',description:'Synthetic data in four publication panels',legend:{position:'bottom',columns:3,boxed:true,title:'Visual encodings',items:[{label:'Group 1',color:'#255da8',symbol:'line'},{label:'Group 2',color:'#c74734',symbol:'square'},{label:'Significance groups are illustrative',color:'#25836c',symbol:'diamond'}]}});
const report=assertPublicationSvg(svg);
await mkdir('.internal/scientific6',{recursive:true});
await writeFile('.internal/scientific6/scientific6-figure.svg',svg,'utf8');
console.log(`Scientific 6 SVG saved: ${report.width} × ${report.height} pixels, ${report.panelCount} panels, ${report.issues.length} issues`);

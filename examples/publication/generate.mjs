/** Build an example publication figure from real Grapheox core modules. Data are illustrative. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {composeSvgFigure,powerLawRegression} from '../../packages/grapheox/dist/index.js';

const groups=['Porosity','Connectivity','Micropores','Macropores'];
const values=groups.map((metric,gi)=>['0–5 cm','5–10 cm','10–20 cm','20–40 cm'].flatMap((depth,di)=>['MP','NT'].map((material,si)=>{
  const value=(gi===0?10:gi===1?2:gi===2?4:3)*(1+.18*di)*(si===0?1.15:.85);
  return {metric,depth,material,value,low:value*.91,high:value*1.09};
}))).flat();
const nutrients=['N','P','K','Ca','Mg','Mn'];
const concentrations=nutrients.flatMap((nutrient,gi)=>['Soil','Root','Stem','Leaf'].flatMap((sample,si)=>
  ['Control','Low','High'].map((treatment,ti)=>({nutrient,treatment,sample,value:(gi+1)*5*(1+.18*si)*(1+.27*ti)}))));
const seriesRows=Array.from({length:16},(_,i)=>({x:i+1,y:3.7*(i+1)**.4*(1+.05*Math.sin(i*3))}));
const fit=powerLawRegression(seriesRows);
const regression=fit.sample(1,18,60);
const signal=Array.from({length:24},(_,i)=>({time:i,control:8+4*Math.sin(i/3)+i/5,treatment:13+5*Math.sin(i/3+.55)+i/8}));
const error=signal.map(r=>({...r,low:r.control-1.2,high:r.control+1.2}));
const panels=[
  {title:'(a) Pore characteristics',subtitle:'Grouped radial bars · independent scale per quadrant',spec:{theme:'light',layers:[{id:'pores',type:'radial-faceted-bar',group:'metric',category:'depth',series:'material',value:'value',low:'low',high:'high',scaleMode:'independent',innerRadius:.23,centerLabel:'Pore study'}]},data:values},
  {title:'(b) Nutrient profiles',subtitle:'Radial sectors for nutrient × material × treatment',spec:{theme:'light',layers:[{id:'nutrient',type:'radial-faceted-bar',group:'nutrient',category:'treatment',series:'sample',value:'value',scaleMode:'independent',innerRadius:.24,centerLabel:'Nutrients'}]},data:concentrations},
  {title:'(c) Scientific power-law regression',subtitle:`y = ${fit.coefficient.toFixed(2)} x ^ ${fit.exponent.toFixed(2)}    R² = ${fit.rSquaredOriginal.toFixed(3)} (original space)`,spec:{theme:'light',layers:[
    {id:'study',type:'scatter',dataId:'obs',x:'x',y:'y',radius:4,color:'#5475e7',symbol:'diamond',label:'Observations'},
    {id:'fit',type:'line',dataId:'fit',x:'x',y:'y',color:'#e97740',label:'Fitted curve'}],axes:{x:{scale:{type:'linear'},title:'Measurement X'},y:{scale:{type:'linear'},title:'Measurement Y'}}},data:{obs:seriesRows,fit:regression}},
  {title:'(d) Time-series experiment',subtitle:'Two series, error intervals and independently addressable data',spec:{theme:'light',layers:[
    {id:'treat',type:'line',x:'time',y:'treatment',color:'#5475e7',label:'Treatment'},
    {id:'ctrl',type:'line',x:'time',y:'control',color:'#e97740',label:'Control'},
    {id:'err',type:'errorbar',dataId:'errors',x:'time',y:'control',low:'low',high:'high',color:'#e97740',label:'Uncertainty'}],axes:{x:{scale:{type:'linear'},title:'Time (min)'},y:{scale:{type:'linear'},title:'Concentration (mg/L)'}}},data:{main:signal,errors:error}},
];
const svg=composeSvgFigure(panels,{columns:2,panelWidth:650,panelHeight:525,gap:32,title:'Grapheox — Scientific Publication Figure',description:'Four illustrative scientific visualizations, all rendered using the independent Grapheox core'});
mkdirSync('.internal',{recursive:true});writeFileSync('.internal/publication-preview.svg',svg);
console.log('Generated .internal/publication-preview.svg');

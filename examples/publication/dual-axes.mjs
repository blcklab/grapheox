/** Dual-axis publication figure. All values are synthetic examples. */
import {mkdirSync,writeFileSync} from 'node:fs';
import {createEngine,composeSvgFigure,renderSvgToString} from '../../packages/grapheox/dist/index.js';
const fmt=(x)=>Number(x.toFixed(3));
const data=Array.from({length:20},(_,i)=>({
  minute:i*5,
  removal:fmt(18+75*(1-Math.exp(-i/6))),
  uptake:fmt(36+640*(1-Math.exp(-i/7))),
  control:fmt(10+65*(1-Math.exp(-i/9))),
}));
const dual={theme:'light',layers:[
  {id:'removal',type:'line',x:'minute',y:'removal',label:'Removal efficiency',color:'#2669bf'},
  {id:'uptake',type:'line',x:'minute',y:'uptake',yAxis:'right',label:'Adsorption capacity',color:'#e05e44'},
],axes:{
  x:{scale:{type:'linear'},title:'Elapsed time',unit:'min'},
  y:{scale:{type:'linear',domain:[0,100]},title:'Removal',unit:'%'},
  yRight:{scale:{type:'linear',domain:[0,800]},title:'Uptake',unit:'mg/g'},
}};
const single=(field,title)=>({theme:'light',layers:[{id:field,type:'line',x:'minute',y:field,color:field==='control'?'#24a18a':'#2669bf'}],axes:{
  x:{scale:{type:'linear'},title:'Elapsed time',unit:'min'},
  y:{scale:{type:'linear'},title,unit:'%'},
}});
const figure=composeSvgFigure([
  {title:'(a) Dual-axis adsorption study',subtitle:'Independent scales: efficiency (%) and capacity (mg/g)',spec:dual,data},
  {title:'(b) Removal efficiency',subtitle:'Shares the time and percent domain with panel (c)',spec:single('removal','Removal'),data},
  {title:'(c) Experimental control',subtitle:'Same display domain: direct visual comparison',spec:single('control','Removal'),data},
],{columns:2,panelWidth:610,panelHeight:430,gap:25,title:'Grapheox — Publication Axes',sharedDomains:{x:true,y:true},description:'Synthetic data showcasing independent right-side Y axes and shared time domains'});
// Grouped Y domains are shared independently from the dual-axis panel to avoid mixing unrelated magnitudes.
const comparisons=composeSvgFigure([
  {title:'Removal',spec:single('removal','Removal'),data},
  {title:'Control',spec:single('control','Removal'),data},
],{columns:2,panelWidth:610,panelHeight:430,gap:25,title:'Comparable scientific panels',sharedDomains:{x:true,y:true}});
const engine=createEngine();
const chart=engine.compile(dual,{main:data},{size:{width:750,height:430,dpr:1},measureText:t=>({width:t.length*7,ascent:10,descent:3})});
mkdirSync('.internal',{recursive:true});
writeFileSync('.internal/scientific4-dual-axis.svg',renderSvgToString(chart.frame));
writeFileSync('.internal/scientific4-figure.svg',figure);
writeFileSync('.internal/scientific4-shared-domains.svg',comparisons);
engine.dispose();
console.log('Wrote Scientific 4 publication SVG examples (synthetic data)');

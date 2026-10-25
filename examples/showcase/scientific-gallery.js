/** Interactive Scientific & Publication Gallery.
 * Synthetic data only. This module depends solely on Grapheox public entrypoints.
 * SVG figure composition is export-only; individual charts keep SVG/Canvas interaction.
 */
import {composeSvgFigure,assertPublicationSvg,publicationPresetNames} from '../../packages/grapheox/dist/figure/index.js';
import {powerLawRegression} from '../../packages/grapheox/dist/scientific/index.js';

const initialPores=Object.freeze([
  ['Porosity','0–5 cm','MP',37,2.2],['Porosity','0–5 cm','NT',29,1.8],
  ['Porosity','5–10 cm','MP',42,2.1],['Porosity','5–10 cm','NT',31,1.9],
  ['Connectivity','0–5 cm','MP',5.3,.38],['Connectivity','0–5 cm','NT',3.9,.31],
  ['Connectivity','5–10 cm','MP',6.1,.42],['Connectivity','5–10 cm','NT',4.4,.3],
  ['Bioporosity','0–5 cm','MP',.32,.026],['Bioporosity','0–5 cm','NT',.24,.022],
  ['Bioporosity','5–10 cm','MP',.27,.024],['Bioporosity','5–10 cm','NT',.2,.019]
].map(([property,depth,treatment,value,sem])=>({property,depth,treatment,value,low:value-sem,high:value+sem})));
const nutrientKinds=['Nitrogen','Phosphorus','Potassium','Magnesium'];
const tissueKinds=['Soil','Root','Stem','Leaf'];
const initialNutrients=Object.freeze(nutrientKinds.flatMap((nutrient,i)=>tissueKinds.map((tissue,j)=>({
  nutrient,tissue,value:Math.round([260,85,40,130][i]*[1,.65,.4,.83][j])
}))));
const initialKinetics=Object.freeze(Array.from({length:16},(_,i)=>{
  const time=i*6;
  return {time,removal:9+80*(1-Math.exp(-time/21)),capacity:40+620*(1-Math.exp(-time/35))};
}));
const initialObservations=Object.freeze(Array.from({length:22},(_,i)=>{
  const x=i+1;return {x,y:3.7*x**.4*(1+.045*Math.sin(x*1.23))};
}));
const seasons=[{season:'Spring',control:12,treatment:18},{season:'Summer',control:19,treatment:28},{season:'Autumn',control:16,treatment:24},{season:'Winter',control:10,treatment:14}];

let revisions=0;
let pores=[...initialPores],nutrients=[...initialNutrients],kinetics=[...initialKinetics],observations=[...initialObservations];
let radialScale='independent',showAnnotations=true;
let figurePreset='journal-double',figureView='research',shareComparisonDomains=true;
let composedSvg='',previewUrl=null,disposed=false;
const el=id=>document.getElementById(id);
const labelStatus=text=>{if(el('publication-status'))el('publication-status').textContent=text;};
const file=(blob,name)=>{
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2500);
};

function radialSpec(){return {
  type:'radial-faceted-bar',group:'property',category:'depth',series:'treatment',value:'value',low:'low',high:'high',
  scaleMode:radialScale,colorBy:'series',centerLabel:'Pore metrics',gapAngle:7,
  showCategoryLabels:false,theme:'scientific',ariaLabel:'Faceted soil pore measurements with measurement intervals'
};}
function nutrientSpec(){return {type:'radial-faceted-bar',group:'nutrient',category:'tissue',value:'value',
  scaleMode:'independent',colorBy:'category',showCategoryLabels:'auto',centerLabel:'Nutrients',
  theme:'scientific',ariaLabel:'Grouped radial soil and tissue nutrient comparisons'};}
function dualSpec(){return {
  layers:[
    {id:'removal',type:'line',x:'time',y:'removal',color:'#2a70c1',label:'Removal (%)'},
    {id:'capacity',type:'line',x:'time',y:'capacity',yAxis:'right',color:'#e17754',label:'Capacity (mg/g)'}],
  axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},
    y:{scale:{type:'linear',domain:[0,100]},title:'Removal',unit:'%'},
    yRight:{scale:{type:'linear',domain:[0,800]},title:'Uptake',unit:'mg/g'}},
  annotations:showAnnotations?[{id:'threshold',type:'reference-line',axis:'y',value:75,text:'75% threshold',dashed:true,labelPlacement:'auto'},
    {id:'plateau',type:'arrow',from:{space:'data',x:46,y:89},to:{space:'data',x:65,y:88},text:'Plateau',color:'#dba979',placement:'auto'}]:[],
  theme:'scientific',ariaLabel:'Adsorption removal and capacity plotted on independently scaled Y axes'
};}
function fitted(){const fit=powerLawRegression(observations);return {fit,rows:observations.map(row=>({...row,predicted:fit.predict(row.x)}))};}
function fitSpec(fit){return {
  layers:[{id:'observed',type:'scatter',x:'x',y:'y',color:'#8ea8ff',radius:4,symbol:'diamond',label:'Observations'},
    {id:'fitted',type:'line',x:'x',y:'predicted',color:'#4ec9b0',label:'Power-law fit'}],
  axes:{x:{scale:{type:'linear'},title:'Exposure',unit:'a.u.'},y:{scale:{type:'linear'},title:'Response',unit:'a.u.'}},
  annotations:showAnnotations?[{id:'equation',type:'equation',at:{space:'screen',x:135,y:64},
    text:`y = ${fit.coefficient.toFixed(2)} · x^${fit.exponent.toFixed(2)}`,placement:'auto',color:'#c0ece3'},
    {id:'r2',type:'text',at:{space:'screen',x:135,y:85},text:`R² (original) = ${fit.rSquaredOriginal.toFixed(3)}`,placement:'auto',color:'#d4e0ef'},
    {id:'sig',type:'significance',at:{space:'data',x:15,y:10.5},text:'ab',placement:'auto',color:'#f2b57b'}]:[],
  theme:'scientific',ariaLabel:'Positive observations and logarithmic-space power law fit'
};}
function researchPanels(){const {fit,rows}=fitted();const {type:radialType,...radialMark}=radialSpec();return [
  {panelLabel:'A',title:'Soil pore comparison',data:pores,spec:{layers:[{id:'pore',type:radialType,...radialMark}],legend:false}},
  {panelLabel:'B',title:'Dual-axis uptake',data:kinetics,spec:{...dualSpec(),legend:false,theme:'light'}},
  {panelLabel:'C',title:'Fitted response',data:rows,spec:{...fitSpec(fit),legend:false,theme:'light',
    annotations:showAnnotations?[{id:'equation',type:'equation',at:{space:'screen',x:135,y:70},text:`y = ${fit.coefficient.toFixed(2)}x^${fit.exponent.toFixed(2)}`,placement:'auto'}]:[]}},
  {panelLabel:'D',title:'Seasonal comparisons',data:seasons,spec:{layers:[{id:'groups',type:'grouped-bar',x:'season',series:['control','treatment']}],legend:false}}
];}
function comparisonPanels(){return [
  {panelLabel:'A',title:'Control removal',data:kinetics.map(row=>({time:row.time,removal:row.removal*.83})),
    spec:{layers:[{id:'response',type:'line',x:'time',y:'removal'}],axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},y:{scale:{type:'linear'},title:'Removal',unit:'%'}},legend:false}},
  {panelLabel:'B',title:'Treatment removal',data:kinetics.map(row=>({time:row.time,removal:row.removal})),
    spec:{layers:[{id:'response',type:'line',x:'time',y:'removal'}],axes:{x:{scale:{type:'linear'},title:'Time',unit:'min'},y:{scale:{type:'linear'},title:'Removal',unit:'%'}},legend:false}}
];}
export function renderPublicationPreview(){
  if(disposed)return;
  const comparison=figureView==='comparison';
  const svg=composeSvgFigure(comparison?comparisonPanels():researchPanels(),{
    preset:figurePreset,columns:comparison?2:undefined,
    title:comparison?'Comparable experimental response':'Grapheox • Scientific research figure',
    description:'Synthetic demonstration measurements. Not a published scientific finding.',
    ...(comparison&&shareComparisonDomains?{sharedDomains:{y:true}}:{}),
    legend:{title:'Illustrative encodings',position:'bottom',columns:3,boxed:true,
      items:comparison?[{label:'Control',color:'#255da8',symbol:'line'},{label:'Treatment',color:'#c74734',symbol:'line'}]:[
        {group:'Radial',label:'MP',color:'#255da8',symbol:'square'},
        {group:'Radial',label:'NT',color:'#c74734',symbol:'square'},
        {group:'Kinetics',label:'Removal',color:'#255da8',symbol:'line'},
        {group:'Kinetics',label:'Capacity',color:'#c74734',symbol:'line'},
        {group:'Research',label:'Synthetic values',color:'#25836c',symbol:'diamond'}]}
  });
  const result=assertPublicationSvg(svg);
  composedSvg=svg;
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  const image=el('publication-preview');
  if(image){const previous=previewUrl;previewUrl=url;image.src=url;if(previous)URL.revokeObjectURL(previous);}
  else URL.revokeObjectURL(url);
  labelStatus(`${comparison?'2 aligned panels':'4 research panels'} · ${result.width} × ${result.height} SVG · ${result.issues.length} validation issues · ${figurePreset}`);
}
export function mountScientificGallery(make){
  disposed=false;
  make('publication-radial',{...radialSpec(),data:pores,animation:{duration:280}});
  make('publication-nutrients',{...nutrientSpec(),data:nutrients});
  make('publication-dual',{...dualSpec(),data:kinetics,interactions:{zoom:true,pan:true,crosshair:true}});
  const {fit,rows}=fitted();make('publication-fit',{...fitSpec(fit),data:rows});
  renderPublicationPreview();
}
function updateAll(getChart){
  revisions++;
  pores=initialPores.map((p,i)=>{const factor=1+Math.sin(revisions*.8+i*.67)*.065;
    const value=p.value*factor,delta=(p.high-p.low)/2;return {...p,value,low:Math.max(0,value-delta),high:value+delta};});
  nutrients=initialNutrients.map((p,i)=>({...p,value:Math.max(0,Math.round(p.value*(1+Math.sin(revisions*.5+i)*.14)))}));
  kinetics=initialKinetics.map((p,i)=>({...p,removal:Math.max(0,Math.min(100,p.removal+Math.sin(revisions+i*.37)*3)),
    capacity:Math.max(0,p.capacity+Math.sin(revisions*.8+i*.29)*20)}));
  observations=initialObservations.map((p,i)=>({...p,y:p.y*(1+.05*Math.sin(revisions*.5+i*.83))}));
  getChart('publication-radial')?.setData(pores);
  getChart('publication-nutrients')?.setData(nutrients);
  getChart('publication-dual')?.setData(kinetics);
  const {fit,rows}=fitted();getChart('publication-fit')?.update({data:rows,spec:fitSpec(fit)});
  renderPublicationPreview();
}
const safe=(fn,onError)=>()=>{try{fn();}catch(error){onError(error);}};
export function bindScientificGallery(getChart,onError){
  const attach=(id,fn)=>{const element=el(id);if(!element)throw new Error(`Missing scientific gallery control: ${id}`);element.addEventListener('click',safe(fn,onError));};
  attach('publication-refresh',()=>updateAll(getChart));
  attach('publication-radial-update',()=>updateAll(getChart));
  attach('publication-scale',()=>{
    radialScale=radialScale==='independent'?'shared':'independent';
    getChart('publication-radial')?.setSpec(radialSpec());
    el('publication-scale').textContent=`Scale: ${radialScale}`;
    renderPublicationPreview();
  });
  attach('publication-annotations',()=>{
    showAnnotations=!showAnnotations;
    getChart('publication-dual')?.setSpec(dualSpec());
    getChart('publication-fit')?.setSpec(fitSpec(fitted().fit));
    el('publication-annotations').textContent=`Annotations: ${showAnnotations?'on':'off'}`;
    renderPublicationPreview();
  });
  for(const id of ['publication-preset','publication-view']){
    el(id).addEventListener('change',safe(()=>{
      figurePreset=el('publication-preset').value;
      figureView=el('publication-view').value;
      el('publication-share').disabled=figureView!=='comparison';
      renderPublicationPreview();
    },onError));
  }
  el('publication-preset').replaceChildren(...publicationPresetNames.map(name=>{
    const option=document.createElement('option');option.value=name;option.textContent=name;option.selected=name===figurePreset;return option;
  }));
  el('publication-share').addEventListener('change',safe(()=>{shareComparisonDomains=el('publication-share').checked;renderPublicationPreview();},onError));
  attach('publication-export-svg',()=>{
    if(!composedSvg)throw new Error('No SVG figure generated');
    file(new Blob([composedSvg],{type:'image/svg+xml;charset=utf-8'}),'grapheox-scientific-figure.svg');
  });
  el('publication-export-png').addEventListener('click',async()=>{
    try{
      if(!composedSvg)throw new Error('No SVG figure generated');
      const {width,height}=assertPublicationSvg(composedSvg),scale=Math.min(2,Math.sqrt(16_000_000/(width*height)));
      const canvas=document.createElement('canvas');canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
      const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D unavailable');
      const url=URL.createObjectURL(new Blob([composedSvg],{type:'image/svg+xml;charset=utf-8'}));
      try{
        const img=new Image();img.decoding='async';img.src=url;
        await img.decode();ctx.drawImage(img,0,0,canvas.width,canvas.height);
        const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('PNG encoding failed')),'image/png'));
        file(blob,'grapheox-scientific-figure.png');
      }finally{URL.revokeObjectURL(url);canvas.width=0;canvas.height=0;}
    }catch(error){onError(error);}
  });
  const close=()=>disposeScientificGallery();window.addEventListener('pagehide',close,{once:true});
}
export function disposeScientificGallery(){disposed=true;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}}

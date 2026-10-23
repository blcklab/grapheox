/** Renderer-independent polar chart compilation for the M8.1 pie/donut families. */
import type {ChartSpec,DataView,MarkSpec,Rect,SceneNode,Size,TextMeasurer,ThemeTokens,JsonValue} from '../core/types.js';
import {TAU} from './geometry.js';

type PieMark=Extract<MarkSpec,{type:'pie'|'donut'}>;
export function polarChart(spec:ChartSpec,data:DataView,size:Size,theme:ThemeTokens,measure:TextMeasurer):{
  nodes:SceneNode[]; plot:Rect; pick:Map<string,JsonValue>
}{
  if(![size.width,size.height,size.dpr].every(Number.isFinite)||size.width<0||size.height<0||size.dpr<=0)
    throw new RangeError('Polar chart size must be finite and nonnegative with positive DPR');
  if(spec.layers.length!==1 || (spec.layers[0]?.type!=='pie'&&spec.layers[0]?.type!=='donut'))
    throw new TypeError('M8.1 polar charts accept exactly one pie or donut layer');
  if(spec.axes)throw new TypeError('Pie and donut charts do not accept Cartesian axes');
  if(spec.interactions?.zoom||spec.interactions?.pan||spec.interactions?.crosshair)
    throw new TypeError('Cartesian zoom, pan and crosshair are not supported for pie/donut; use slice activation');
  const mark=spec.layers[0] as PieMark;
  const innerRatio=mark.innerRadius??(mark.type==='donut'?.61:0);
  const padDegrees=mark.padAngle??1.5;
  const startDegrees=mark.startAngle??-90;
  if(!Number.isFinite(innerRatio)||innerRatio<0||innerRatio>=.9||mark.type==='pie'&&innerRatio!==0)
    throw new RangeError('innerRadius must be 0 for pie, or in [0,0.9) for donut');
  if(!Number.isFinite(padDegrees)||padDegrees<0||padDegrees>10)throw new RangeError('padAngle must be 0–10 degrees');
  if(!Number.isFinite(startDegrees)||Math.abs(startDegrees)>36000)throw new RangeError('startAngle must be finite and <= 36000 degrees');
  const rows:Array<{i:number;name:string;value:number}>=[];
  let max=0;
  for(let i=0;i<data.length;i++){
    const value=data.get(i,mark.value);
    if(value===null)continue; // Missing values do not create slices.
    if(typeof value!=='number'||!Number.isFinite(value))throw new TypeError(`Polar value at row ${i} must be a finite number`);
    if(value<0)throw new RangeError(`Negative pie/donut value at row ${i} is not supported`);
    if(value===0)continue;
    const category=data.get(i,mark.category);
    const name=category===null?'(unlabeled)':String(category);
    rows.push({i,name,value});max=Math.max(max,value);
  }
  const scaledTotal=rows.reduce((sum,r)=>sum+r.value/max,0);
  const wide=size.width>=470;
  const legendOn=spec.legend!==false;
  const reserved=legendOn&&rows.length>0&&wide?Math.min(210,Math.max(130,size.width*.31)):0;
  const legendAtBottom=legendOn&&rows.length>0&&!wide;
  const plot:Rect={x:0,y:0,width:size.width,height:size.height};
  const cx=(size.width-reserved)*.5, cy=(size.height-(legendAtBottom?42:0))*.5;
  const radius=Math.max(0,Math.min(size.width-reserved-48,size.height-(legendAtBottom?72:0)-48)/2);
  const nodes:SceneNode[]=[
    {kind:'rect',id:'surface',rect:plot,fill:theme.surface},
    {kind:'rect',id:'plot:surface',rect:plot,fill:theme.plotSurface}
  ];
  const arcs:SceneNode[]=[];
  const pick=new Map<string,JsonValue>([[mark.id,{dataId:mark.dataId??'main',length:data.length}]]);
  const font=`${theme.fontSize}px ${theme.fontFamily}`;
  const sample=measure('0000',font);
  if(![sample.width,sample.ascent,sample.descent].every(Number.isFinite)||sample.width<0||sample.ascent<0||sample.descent<0)
    throw new RangeError('TextMeasurer returned invalid metrics');
  const direction=mark.clockwise===false?-1:1;
  let cursor=startDegrees*Math.PI/180;
  let index=0;
  for(const r of rows){
    const sweep=TAU*(r.value/max)/scaledTotal;
    const gap=rows.length===1?0:Math.min(sweep*.35,padDegrees*Math.PI/180);
    const start=cursor+direction*gap/2;
    const end=cursor+direction*(sweep-gap/2);
    const color=theme.palette[index%theme.palette.length]!;
    if(radius>0&&Math.abs(end-start)>1e-10){
      arcs.push({kind:'sector',id:`${mark.id}:sector:${r.i}`,
        center:{x:cx,y:cy},innerRadius:radius*innerRatio,outerRadius:radius,
        startAngle:start,endAngle:end,datumIndex:r.i,fill:color});
    }
    cursor+=direction*sweep;index++;
  }
  nodes.push({kind:'group',id:'polar:marks',children:arcs});
  if(!rows.length||radius<=0){
    nodes.push({kind:'text',id:'polar:empty',at:{x:cx,y:cy+theme.fontSize*.3},value:'No data',fontToken:font,fill:theme.mutedForeground,anchor:'middle'});
  }else if(mark.type==='donut'&&(mark.showTotal??true)&&radius*innerRatio>28){
    // Scaled ratio summation prevents Infinity for otherwise valid large data values.
    const total=scaledTotal*max;
    const label=Number.isFinite(total)?Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:1}).format(total):'Total';
    nodes.push({kind:'text',id:'polar:total',at:{x:cx,y:cy+theme.fontSize*.22},value:label,fontToken:`${Math.min(24,theme.fontSize*1.7)}px ${theme.fontFamily}`,fill:theme.foreground,anchor:'middle'});
    nodes.push({kind:'text',id:'polar:caption',at:{x:cx,y:cy+theme.fontSize*1.55},value:'TOTAL',fontToken:`${Math.max(9,theme.fontSize*.8)}px ${theme.fontFamily}`,fill:theme.mutedForeground,anchor:'middle'});
  }
  if(legendOn&&rows.length){
    const maxItems=wide?Math.max(1,Math.floor((size.height-40)/23)):Math.min(rows.length,3);
    const labelX=wide?size.width-reserved+12:12;
    const labelY=wide?Math.max(22,(size.height-Math.min(rows.length,maxItems)*23)/2):size.height-47;
    let x=labelX,y=labelY;
    for(const [j,r] of rows.entries()){
      if(j>=maxItems)break;
      const percent=(r.value/max)/scaledTotal*100;
      const pct=`${percent<1?percent.toFixed(1):Math.round(percent)}%`;
      let label=`${r.name} · ${pct}`;
      if(!wide){
        const limit=Math.floor((size.width-20)/Math.min(3,rows.length));
        if(j>0)x+=limit;
        if(measure(label,font).width>limit-21){const maxChars=Math.max(4,Math.floor((limit-21)/(theme.fontSize*.55)));label=label.slice(0,maxChars-1)+'…';}
      }else if(measure(label,font).width>reserved-34){
        while(label.length>5&&measure(label,font).width>reserved-34)label=label.slice(0,-2)+'…';
      }
      nodes.push({kind:'rect',id:`polar:legend:swatch:${j}`,rect:{x,y:y-9,width:10,height:10},fill:theme.palette[j%theme.palette.length]!});
      nodes.push({kind:'text',id:`polar:legend:text:${j}`,at:{x:x+15,y},value:label,fontToken:font,fill:theme.foreground});
      if(wide)y+=23;
    }
    if(wide&&rows.length>maxItems)nodes.push({kind:'text',id:'polar:legend:more',at:{x:labelX,y:y+3},value:`+ ${rows.length-maxItems} more`,fontToken:font,fill:theme.mutedForeground});
  }
  return {nodes,plot,pick};
}

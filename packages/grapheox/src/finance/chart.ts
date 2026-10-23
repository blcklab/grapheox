/** M8.6: one renderer-neutral financial coordinate model shared by SVG and Canvas. */
import type {ChartSpec,DataView,JsonValue,MarkSpec,Rect,ScaleMapping,ScaleSpec,SceneNode,Size,TextMeasurer,ThemeTokens} from '../core/types.js';
import {createScale} from '../scales/scales.js';
import {buildMark} from '../marks/builtins.js';
export type FinancialMark=Extract<MarkSpec,{type:'candlestick'|'ohlc'|'volume'}>;
export const isFinancialMark=(type:string):boolean=>type==='candlestick'||type==='ohlc'||type==='volume';
function validField(value:unknown,name:string):void{if(typeof value!=='string'||!value.trim())throw new TypeError(`Financial ${name} field is required`);}
function validPaint(value:unknown,name:string):void{if(value!==undefined&&(typeof value!=='string'||!/^(#[a-f\d]{3,8}|[a-zA-Z]{2,24}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.%\s,+-]+\))$/i.test(value)))throw new TypeError(`Invalid financial ${name}`);}
export function validateFinancialMark(mark:MarkSpec):void{
  if(!isFinancialMark(mark.type))throw new TypeError('Not a financial mark');
  const m=mark as FinancialMark;validField(m.x,'x');
  if(m.type==='volume'){validField(m.volume,'volume');if(m.open!==undefined)validField(m.open,'open');if(m.close!==undefined)validField(m.close,'close');}
  else for(const field of ['open','high','low','close'] as const)validField(m[field],field);
  for(const name of ['upColor','downColor','flatColor'] as const)validPaint(m[name],name);
}
const getLabel=(value:number|string)=>String(value);
const font=(theme:ThemeTokens)=>`${theme.fontSize}px ${theme.fontFamily}`;
const nice=(v:number)=>Number.isFinite(v)?Number(v.toPrecision(5)).toString():'—';
/** Ordered rows preserve original indices, including gaps caused by null values. */
function timeRows(mark:FinancialMark,view:DataView):readonly {key:string;index:number}[]{
  const result:{key:string;index:number}[]=[];const seen=new Set<string>();
  for(let i=0;i<view.length;i++){
    const value=view.get(i,mark.x);if(typeof value!=='string'&&typeof value!=='number')continue;
    if(typeof value==='number'&&!Number.isFinite(value))continue;
    const key=getLabel(value);if(seen.has(key))throw new RangeError(`Duplicate financial time/category: ${key}`);
    seen.add(key);result.push({key,index:i});
  }
  return result;
}
export function financialChart(spec:ChartSpec,getView:(id:string)=>DataView,size:Size,theme:ThemeTokens,measure:TextMeasurer):{
  nodes:SceneNode[];pick:Map<string,JsonValue>;plot:Rect;x:ScaleMapping;y:ScaleMapping;xSpec:ScaleSpec;ySpec:ScaleSpec
}{
  const financial=spec.layers.filter(m=>isFinancialMark(m.type)) as FinancialMark[];
  const prices=financial.filter(m=>m.type!=='volume');const volumes=financial.filter(m=>m.type==='volume');
  if(prices.length>1||volumes.length>1)throw new TypeError('M8.6 allows one price and one volume layer per financial chart');
  if(financial.some(m=>m.x!==financial[0]!.x))throw new TypeError('Financial layers must share the same x field');
  for(const mark of financial)validateFinancialMark(mark);
  const source=prices[0]??volumes[0]!;
  const view=getView(source.dataId??'main');
  const time=timeRows(source,view);const categories=time.map(p=>p.key);
  const lookupCache=new Map<string,Map<string,number>>();
  const find=(mark:FinancialMark,key:string):number=>{
    const id=`${mark.dataId??'main'}\u0000${mark.x}`;
    let map=lookupCache.get(id);
    if(!map){map=new Map<string,number>();const data=getView(mark.dataId??'main');
      for(let i=0;i<data.length;i++){const v=data.get(i,mark.x);
        if(typeof v==='string'||typeof v==='number'&&Number.isFinite(v)){
          const k=String(v);if(map.has(k))throw new RangeError(`Duplicate financial time/category: ${k}`);map.set(k,i);
        }
      }lookupCache.set(id,map);
    }
    return map.get(key)??-1;
  };
  const plotsHaveVolume=volumes.length>0&&prices.length>0;
  const left=69,right=24,top=47,bottom=54,gap=21;
  const usable=Math.max(0,size.height-top-bottom-(plotsHaveVolume?gap:0));
  const priceHeight=plotsHaveVolume?usable*.72:usable;
  const plot:Rect={x:left,y:top,width:Math.max(0,size.width-left-right),height:priceHeight};
  const volPlot:Rect=plotsHaveVolume?{x:left,y:top+priceHeight+gap,width:plot.width,height:usable-priceHeight}:plot;
  const xSpec:ScaleSpec={type:'band',domain:categories,padding:.15};
  if(spec.axes?.x?.scale&&spec.axes.x.scale.type!=='band')throw new TypeError('Financial x-axis is categorical; use a band scale');
  const x=createScale(xSpec,categories,[plot.x,plot.x+plot.width]);
  let low=Infinity,high=-Infinity,volumeMax=0;
  for(const mark of financial){
    const data=getView(mark.dataId??'main');
    for(const row of time){
      const matching=mark===source?row.index:find(mark,row.key);
      if(matching<0)continue;
      if(mark.type==='volume'){
        const v=data.getNumeric(matching,mark.volume);
        if(v!==null){if(v<0)throw new RangeError('Volume must not be negative');volumeMax=Math.max(volumeMax,v);}
      }else{
        const parsed=candle(mark,data,matching);
        if(parsed){low=Math.min(low,parsed.low);high=Math.max(high,parsed.high);}
      }
    }
  }
  // Line overlays contribute to the price domain only.
  for(const mark of spec.layers){if(mark.type!=='line'&&mark.type!=='spline'&&mark.type!=='step-line')continue;
    if(mark.x!==source.x)throw new TypeError('Financial line overlays must share the financial x field');
    const data=getView(mark.dataId??'main');for(let i=0;i<data.length;i++){
      const v=data.getNumeric(i,mark.y);if(v!==null){low=Math.min(low,v);high=Math.max(high,v);}
    }
  }
  if(!prices.length){low=0;high=volumeMax||1;}
  if(!Number.isFinite(low)){low=0;high=1;}
  const span=high-low||Math.max(Math.abs(high)*.02,1);
  const explicit=spec.axes?.y?.scale;
  if(explicit&&explicit.type!=='linear'&&explicit.type!=='symlog')throw new TypeError('Financial price scale must be linear or symlog');
  const ySpec:ScaleSpec=explicit??{type:'linear',domain:[low-span*.07,high+span*.07]};
  const y=createScale(ySpec,[low,high],[plot.y+plot.height,plot.y]);
  const volumeY=createScale({type:'linear',domain:[0,Math.max(volumeMax,1)*1.04]},[0,volumeMax],[volPlot.y+volPlot.height,volPlot.y]);
  const nodes:SceneNode[]=[{kind:'rect',id:'surface',rect:{x:0,y:0,width:size.width,height:size.height},fill:theme.surface},
    {kind:'rect',id:'price:surface',rect:plot,fill:theme.plotSurface}];
  if(plotsHaveVolume)nodes.push({kind:'rect',id:'volume:surface',rect:volPlot,fill:theme.plotSurface});
  const f=font(theme);
  const txt=(id:string,xp:number,yp:number,value:string,anchor:'start'|'middle'|'end'='start',fill=theme.mutedForeground):SceneNode=>({kind:'text',id,at:{x:xp,y:yp},value,fontToken:f,fill,anchor});
  const tickDomain=ySpec.type==='linear'&&ySpec.domain?ySpec.domain:[low,high] as const;
  for(let j=0;j<=4;j++){
    const v=tickDomain[0]+(tickDomain[1]-tickDomain[0])*j/4,yp=y.map(v);
    nodes.push({kind:'path',id:`finance:grid:${j}`,d:`M${plot.x},${yp} L${plot.x+plot.width},${yp}`,stroke:theme.grid});
    nodes.push(txt(`finance:price-tick:${j}`,plot.x-9,yp+4,nice(v),'end'));
  }
  const step=Math.max(1,Math.ceil(categories.length/Math.max(1,Math.floor(plot.width/78))));
  for(let i=0;i<categories.length;i+=step)nodes.push(txt(`finance:time-label:${i}`,x.map(categories[i]!),volPlot.y+volPlot.height+20,categories[i]!.length>13?categories[i]!.slice(0,13):categories[i]!,'middle'));
  if(volumes.length){nodes.push(txt('finance:volume-label',plot.x+4,volPlot.y+13,'Volume','start',theme.mutedForeground));}
  if(spec.axes?.y?.title)nodes.push(txt('finance:price-title',plot.x+4,plot.y-13,spec.axes.y.title));
  if(spec.legend!==false){let lx=plot.x;for(const [i,mark] of spec.layers.entries()){
    const label=mark.label??mark.type;
    const width=measure(label,f).width+38;if(lx+width>size.width-15)break;
    const clr=(mark.type==='candlestick'||mark.type==='ohlc'||mark.type==='volume'?mark.upColor:('color'in mark?mark.color:undefined))??theme.palette[i%theme.palette.length]!;
    nodes.push({kind:'rect',id:`finance:legend:${i}`,rect:{x:lx,y:15,width:11,height:11},fill:clr});
    nodes.push(txt(`finance:legend-text:${i}`,lx+17,25,label,'start',theme.foreground));lx+=width;
  }}
  const priceNodes:SceneNode[]=[],volumeNodes:SceneNode[]=[];
  const pick=new Map<string,JsonValue>();
  const candleWidth=Math.min(16,Math.max(.65,plot.width/Math.max(categories.length,1)*.36));
  for(const mark of spec.layers){
    const data=getView(mark.dataId??'main');pick.set(mark.id,{dataId:mark.dataId??'main',length:data.length});
    if(mark.type==='candlestick'||mark.type==='ohlc'){
      const c:number[]=[],indices:number[]=[];
      for(const row of time){const index=mark===source?row.index:find(mark,row.key);if(index<0)continue;
        const p=candle(mark,data,index);if(!p)continue;
        const cx=x.map(row.key);c.push(cx,y.map(p.high),y.map(p.low),y.map(p.open),y.map(p.close),candleWidth);indices.push(index);
      }
      priceNodes.push({kind:'financial-batch',id:`${mark.id}:candles`,style:mark.type,coordinates:new Float32Array(c),indices:new Uint32Array(indices),upColor:mark.upColor??'#43C8A0',downColor:mark.downColor??'#F07C82',flatColor:mark.flatColor??theme.mutedForeground});
    }else if(mark.type==='volume'){
      const rects:number[]=[],colors:string[]=[],indices:number[]=[];
      for(const row of time){const index=mark===source?row.index:find(mark,row.key);if(index<0)continue;
        const v=data.getNumeric(index,mark.volume);if(v===null)continue;if(v<0)throw new RangeError('Volume must not be negative');
        const open=mark.open?data.getNumeric(index,mark.open):null,close=mark.close?data.getNumeric(index,mark.close):null;
        const color=open===null||close===null?mark.flatColor??theme.mutedForeground:close>open?mark.upColor??'#43C8A0':close<open?mark.downColor??'#F07C82':mark.flatColor??theme.mutedForeground;
        const cx=x.map(row.key),yTop=volumeY.map(v);rects.push(cx-candleWidth,yTop,candleWidth*2,Math.max(0,volPlot.y+volPlot.height-yTop));colors.push(color);indices.push(index);
      }
      volumeNodes.push({kind:'cell-batch',id:`${mark.id}:volumes`,rectangles:new Float32Array(rects),indices:new Uint32Array(indices),colors});
    }else if(mark.type==='line'||mark.type==='spline'||mark.type==='step-line')priceNodes.push(...buildMark(mark,data,plot,x,y,theme,spec.layers.indexOf(mark)));
  }
  nodes.push({kind:'group',id:'price:marks',clip:plot,children:priceNodes});
  if(volumes.length)nodes.push({kind:'group',id:'volume:marks',clip:volPlot,children:volumeNodes});
  return {nodes,pick,plot,x,y,xSpec,ySpec};
}
function candle(mark:Extract<FinancialMark,{type:'candlestick'|'ohlc'}>,data:DataView,index:number):{open:number;high:number;low:number;close:number}|null{
  const o=data.getNumeric(index,mark.open),h=data.getNumeric(index,mark.high),l=data.getNumeric(index,mark.low),c=data.getNumeric(index,mark.close);
  if(o===null||h===null||l===null||c===null)return null;
  if(l>Math.min(o,c)||h<Math.max(o,c)||l>h)throw new RangeError(`Invalid OHLC values at row ${index}: low <= open/close <= high required`);
  return {open:o,high:h,low:l,close:c};
}

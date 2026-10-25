/** Browser-only entry point; safe to import on a server. DOM use begins in createChart(). */
import type {ChartEvent,ChartModel,ChartPlugin,ChartSpec,DataInput,HitResult,InteractionController,RendererSession,Row,SceneFrame,SceneNode,SimpleChartSpec,Size,TextMeasurer,ThemeTokens,Vec2} from '../core/types.js';
import {createEngine,simpleSpec} from '../core/engine.js';
import {isAdvancedBar} from '../bars/layout.js';
import {dataView} from '../data/view.js';
import {createDataTable,serializeDataTableCSV,type DataTableSnapshot} from '../accessibility/data-table.js';
import {frameToPNG,type PngOptions} from '../export/png.js';
import {StreamBuffer,type StreamOptions,type StreamStats,type AppendResult} from '../streaming/buffer.js';
import {createFrameBatcher} from '../streaming/scheduler.js';
import {builtInThemes} from '../themes/index.js';
import {createSvgRenderer,renderSvgToString} from '../renderers/svg.js';
import {createCanvasRenderer} from '../renderers/canvas.js';
import {createAnimationRunner,type AnimationOptions,type FrameClock} from '../motion/timeline.js';
import {dataToScreen,inPlot,panDomains,screenToData,zoomDomains,type AxisSelection,type ChartCoordinates,type ViewDomains} from '../interactions/viewport.js';

export type DataSet<T extends object>=DataInput<T>|Readonly<Record<string,DataInput<T>>>;
export type BrowserChartOptions<T extends object=Row>=Readonly<{
  data:DataSet<T>;
  responsive?:boolean;height?:number;theme?:string|ThemeTokens;
  plugins?:readonly ChartPlugin[];ariaLabel?:string;tooltip?:boolean;legend?:ChartSpec<T>['legend'];
  annotations?:ChartSpec<T>['annotations'];
  renderer?:'svg'|'canvas'|'auto';
  interactions?:ChartSpec<T>['interactions'];
  pluginInteractions?:ChartSpec<T>['pluginInteractions'];
  transforms?:ChartSpec<T>['transforms'];
  animation?:boolean|AnimationOptions;
  /** Assistive data table is enabled by default; at most 40 latest rows per update. */
  accessibility?:Readonly<{table?:boolean;maxRows?:number;description?:string}>;
  /** Enable bounded live ingestion and coalesced redraws; disabled by default. */
  streaming?:StreamOptions;
}> & (SimpleChartSpec<T>|ChartSpec<T>);
export interface ChartHandle<T extends object=Row>{
  readonly element:SVGSVGElement|HTMLCanvasElement;
  readonly renderer:'svg'|'canvas';
  readonly frame:SceneFrame;
  readonly destroyed:boolean;
  readonly animating:boolean;
  /** Current visible numeric domains for continuous axes. Band axes are omitted. */
  readonly viewport:ViewDomains;
  setData(data:DataSet<T>):void;
  /** Atomically replace chart type, layers, axes and interactions without remounting. */
  setSpec(spec:SimpleChartSpec<T>|ChartSpec<T>):void;
  /** Replace any combination of spec, datasets and theme in one compilation. */
  update(next:Readonly<{spec?:SimpleChartSpec<T>|ChartSpec<T>;data?:DataSet<T>;theme?:string|ThemeTokens}>):void;
  /** Append one sample, O(1) ingestion; rendering is scheduled separately. */
  appendData(row:T,dataId?:string):AppendResult;
  appendBatch(rows:readonly T[],dataId?:string):AppendResult;
  pauseStream():void;resumeStream():void;flushStream():void;
  streamStats(dataId?:string):StreamStats;
  setTheme(theme:string|ThemeTokens):void;
  /** Scale domains about a screen-space point, expressed in chart CSS pixels. */
  zoomAt(factor:number,point?:Vec2,axes?:AxisSelection):boolean;
  /** Pan by CSS pixels, positive dx moving marks to the right. */
  panBy(dx:number,dy:number,axes?:AxisSelection):boolean;
  resetZoom():void;
  screenToData(point:Vec2):Readonly<{x:number|string;y:number|string}>|null;
  dataToScreen(data:Readonly<{x:number|string;y:number|string}>):Vec2|null;
  resize():void;render():void;toSVG():string;
  toPNG(options?:PngOptions):Promise<Blob>;
  /** CSV is complete or throws when the configured row limit is exceeded. */
  toCSV(options?:Readonly<{maxRows?:number}>):string;
  accessibleData(maxRows?:number):DataTableSnapshot;
  on<E extends ChartEvent['type']>(type:E,listener:(event:Extract<ChartEvent,{type:E}>)=>void):()=>void;
  destroy():void;
}
const isDataInput=(value:DataSet<object>):value is DataInput<object>=>Array.isArray(value)||Boolean(value&&typeof value==='object'&&'kind'in value&&value.kind==='columns');
const resolveData=<T extends object>(data:DataSet<T>):Readonly<Record<string,DataInput<T>>>=>isDataInput(data as DataSet<object>)?{main:data as DataInput<T>}:data as Readonly<Record<string,DataInput<T>>>;
const normalizeBase=<T extends object>(options:BrowserChartOptions<T>):ChartSpec<T>=>{
  const interactions={...(options.interactions?{interactions:options.interactions}:{}),
    ...(options.pluginInteractions?{pluginInteractions:options.pluginInteractions}:{}),
    ...(options.transforms?{transforms:options.transforms}:{})};
  if('layers'in options)return {layers:options.layers,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{}),...interactions,...(options.pluginInteractions?{pluginInteractions:options.pluginInteractions}:{}),...(typeof options.theme==='string'&&options.theme!=='auto'?{theme:options.theme}:{})};
  const theme=typeof options.theme==='string'&&options.theme!=='auto'?options.theme:undefined;
  if(!('layers'in options)&&['treemap','tree','sankey','timeline'].includes(options.type)){
    const opt=options as unknown as Record<string,unknown>;
    const mark:Record<string,unknown>={id:'series-0',type:options.type};
    const fields=options.type==='treemap'||options.type==='tree'?['idField','parent','value']:options.type==='sankey'?['source','target','value']:['lane','start','end','itemLabel'];
    const defaults:Record<string,string>={idField:'id',parent:'parent',value:'value',source:'source',target:'target',lane:'lane',start:'start',end:'end',itemLabel:'label'};
    for(const f of fields)if(f!=='value'||options.type==='sankey'||opt[f]!==undefined)mark[f]=opt[f]??defaults[f];
    return {layers:[mark as ChartSpec<T>['layers'][number]],...(theme?{theme}:{}),...interactions,...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&['violin','beeswarm' ,'density','ecdf','qq','ridgeline'].includes(options.type)){
    const opt=options as unknown as Record<string,unknown>;
    const mark:Record<string,unknown>={id:'series-0',type:options.type};
    for(const field of options.type==='violin'||options.type==='beeswarm'?['x','y']:
      options.type==='ridgeline'?['group','value']:['value'])mark[field]=opt[field]??(field==='x'?'group':field==='y'?'value':field);
    for(const field of ['bandwidth','resolution','radius','overlap'])if(opt[field]!==undefined)mark[field]=opt[field];
    return {layers:[mark as ChartSpec<T>['layers'][number]],...(theme?{theme}:{}),...interactions,
      ...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&(options.type==='heatmap'||options.type==='matrix')){
    return {layers:[{id:'series-0',type:options.type,x:options.x??'x',y:options.y??'y',value:options.value??'value',
      ...(options.colors?{colors:options.colors}:{}),...(options.cellGap!==undefined?{cellGap:options.cellGap}:{}),
      ...(options.showColorLegend!==undefined?{showColorLegend:options.showColorLegend}:{})} as ChartSpec<T>['layers'][number]],
      ...(theme?{theme}:{}),...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&['line','spline','step-line'].includes(options.type)&&'series'in options){
    const items=options.series;
    if(!Array.isArray(items)||!items.length||items.length>64||items.some(k=>typeof k!=='string'||!k.trim())||new Set(items).size!==items.length)
      throw new TypeError('Line series requires 1–64 unique nonempty fields');
    const layers=items.map((y,i)=>({id:`series-${i}`,label:y,type:options.type,x:(options as {x:Extract<keyof T,string>}).x,y,
      ...('stepPosition'in options&&options.stepPosition!==undefined?{stepPosition:options.stepPosition}:{})})) as ChartSpec<T>['layers'];
    return {layers,...(theme?{theme}:{}),...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&['candlestick','ohlc','volume'].includes(options.type)){
    const opt=options as unknown as Record<string,unknown>;
    const mark:Record<string,unknown>={id:'series-0',type:options.type,x:opt.x??'time'};
    if(options.type==='volume'){mark.volume=opt.volume??'volume';}
    else for(const key of ['open','high','low','close'])mark[key]=opt[key]??key;
    for(const key of ['open','close','upColor','downColor','flatColor'])if(opt[key]!==undefined)mark[key]=opt[key];
    return {layers:[mark as unknown as ChartSpec<T>['layers'][number]],...(theme?{theme}:{}),...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  const advancedLine=!('layers'in options)&&['spline','step-line','scatter','bubble','stacked-area'].includes(options.type);
  if(advancedLine){
    const config=options as unknown as Record<string,unknown>;
    const keys=['x','y','size','series','symbol','radius','minRadius','maxRadius','stepPosition'];
    const mark:Record<string,unknown>={id:'series-0',type:options.type};
    for(const key of keys)if(config[key]!==undefined)mark[key]=config[key];
    return {layers:[mark as unknown as ChartSpec<T>['layers'][number]],
      ...(theme?{theme}:{}),...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&options.type==='radial-faceted-bar'){
    const opt=options as unknown as Record<string,unknown>;
    const mark:Record<string,unknown>={id:'series-0',type:options.type};
    for(const field of ['group','category','value','series','low','high','maxValue','scaleMode','colorBy','innerRadius','gapAngle','startAngle','showGrid','centerLabel','valueUnit','showCategoryLabels'])if(opt[field]!==undefined)mark[field]=opt[field];
    return {layers:[mark as ChartSpec<T>['layers'][number]],...(theme?{theme}:{}),...interactions,...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  if(!('layers'in options)&&['radar','polar-area','radial-bar','radial-area'].includes(options.type)){
    const opt=options as unknown as Record<string,unknown>;
    const mark:Record<string,unknown>={id:'series-0',type:options.type};
    if(options.type==='radial-area'){mark.angle=opt.angle??'angle';mark.value=opt.value??'value';}
    else {mark.category=opt.category??'category';mark.value=opt.value??'value';}
    for(const key of ['maxValue','innerRadius','padAngle','startAngle','clockwise','showGrid','closeLoop'])if(opt[key]!==undefined)mark[key]=opt[key];
    return {layers:[mark as unknown as ChartSpec<T>['layers'][number]],
      ...(theme?{theme}:{}),...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
  }
  const base=(!('layers'in options)&&isAdvancedBar(options.type))?{
    layers:[{id:'series-0',type:options.type,x:('x'in options?options.x:'') as Extract<keyof T,string>,
      ...('y'in options&&options.y!==undefined?{y:options.y}:{}),
      ...('series'in options&&options.series!==undefined?{series:options.series}:{}),
      ...('orientation'in options&&options.orientation!==undefined?{orientation:options.orientation}:{}),
      ...('gap'in options&&options.gap!==undefined?{gap:options.gap}:{}),
      ...('total'in options&&options.total!==undefined?{total:options.total}:{})}],
    ...(theme?{theme}:{})
  } as ChartSpec<T>: options.type==='pie'||options.type==='donut'?{
    layers:[{id:'series-0',type:options.type,category:options.category??'name',value:options.value??'value',
      ...('innerRadius'in options&&options.innerRadius!==undefined?{innerRadius:options.innerRadius}:{}),
      ...(options.padAngle!==undefined?{padAngle:options.padAngle}:{}),
      ...(options.startAngle!==undefined?{startAngle:options.startAngle}:{}),
      ...(options.clockwise!==undefined?{clockwise:options.clockwise}:{}),
      ...(options.showTotal!==undefined?{showTotal:options.showTotal}:{})}],
    ...(theme?{theme}:{})
  } as ChartSpec<T>:simpleSpec((options as {type:'line'|'scatter'|'bar'|'area'}).type,(options as {x:Extract<keyof T,string>}).x,(options as {y:Extract<keyof T,string>}).y,theme);
  return {...base,...interactions,...(options.axes?{axes:options.axes}:{}),...(options.legend!==undefined?{legend:options.legend}:{})};
};
/** Keep scientific annotations in both high-level and composable chart configurations. */
const normalize=<T extends object>(options:BrowserChartOptions<T>):ChartSpec<T>=>{
  const spec=normalizeBase(options);
  return options.annotations!==undefined?{...spec,annotations:options.annotations}:spec;
};
const fallbackMeasure:TextMeasurer=(text,token)=>{const fontSize=Number.parseFloat(token)||12;return {width:text.length*fontSize*.55,ascent:fontSize*.8,descent:fontSize*.2};};
const dimension=(n:number|undefined,fallback:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:fallback;
const getHost=(input:string|HTMLElement|SVGSVGElement):HTMLElement|SVGSVGElement=>{
  if(typeof input==='string'){
    if(typeof document==='undefined')throw new Error('createChart requires a browser document');
    const el=document.querySelector(input);
    if(!el)throw new Error(`Grapheox container not found: ${input}`);
    if(!(el instanceof HTMLElement)&&!(el instanceof SVGSVGElement))throw new TypeError('Chart container must be HTMLElement or SVGSVGElement');
    return el;
  }
  return input;
};
function sceneComplexity(nodes:readonly SceneNode[]):number{
  let total=0;for(const n of nodes){if(n.kind==='group')total+=sceneComplexity(n.children);else if(n.kind==='cell-batch'||n.kind==='financial-batch')total+=n.indices.length;else if(n.kind==='point-batch'||n.kind==='polyline')total+=n.xy.length/2;else total++;}return total;
}
function overlay(frame:SceneFrame,at:Vec2,coord:ChartCoordinates,color:string):SceneFrame{
  const p=coord.plot;
  const nodes:SceneNode[]=[...frame.nodes,{kind:'group',id:'interaction:crosshair',clip:p,children:[
    {kind:'path',id:'crosshair:horizontal',d:`M${p.x},${at.y} L${p.x+p.width},${at.y}`,stroke:color,opacity:.65},
    {kind:'path',id:'crosshair:vertical',d:`M${at.x},${p.y} L${at.x},${p.y+p.height}`,stroke:color,opacity:.65},
    {kind:'point-batch',id:'crosshair:cursor',xy:new Float32Array([at.x,at.y]),radius:3.5,fill:color}
  ]}];
  return {...frame,nodes};
}
function validatedAnimation(input:BrowserChartOptions['animation']):AnimationOptions|false{
  if(input===false)return false;
  if(input===true||input===undefined)return {duration:280,easing:'ease-out-cubic'};
  const duration=input.duration??280;
  if(!Number.isFinite(duration)||duration<0||duration>60_000)throw new RangeError('Animation duration must be finite, 0–60000ms');
  if(input.easing!==undefined&&!['linear','ease-out-cubic','ease-in-out-cubic'].includes(input.easing))throw new TypeError('Unknown animation easing');
  return {duration,easing:input.easing??'ease-out-cubic'};
}
let chartSequence=0;
/** Creates an independent SVG or Canvas chart. Neither renderer is imported by the headless core. */
export function createChart<T extends object>(hostInput:string|HTMLElement|SVGSVGElement,options:BrowserChartOptions<T>):ChartHandle<T>{
  const host=getHost(hostInput);let spec=normalize(options);const animation=validatedAnimation(options.animation),engine=createEngine(options.plugins?{plugins:options.plugins}:{});
  let data=resolveData(options.data),disposed=false,themeOverride:string|ThemeTokens=options.theme??'auto';
  const checkedA11yRows=options.accessibility?.maxRows??40;
  if(!Number.isSafeInteger(checkedA11yRows)||checkedA11yRows<1||checkedA11yRows>200)throw new RangeError('Accessibility maxRows must be 1–200');
  const initStreams=(source:Readonly<Record<string,DataInput<T>>>)=>{
    const buffers=new Map<string,StreamBuffer>();
    for(const [id,input] of Object.entries(source))buffers.set(id,StreamBuffer.fromInput(input,options.streaming!));
    return buffers;
  };
  let streamBuffers:Map<string,StreamBuffer>|null=options.streaming?initStreams(data):null;
  const toViews=(source:Readonly<Record<string,DataInput<T>>>)=>Object.fromEntries(Object.entries(source).map(([id,input])=>[id,dataView(input)]));
  let staticViews:Readonly<Record<string,import('../core/types.js').DataView>>|null=streamBuffers?null:toViews(data);
  const dirtyStreamIds=new Set<string>();
  let frame:SceneFrame|null=null,presented:SceneFrame|null=null,coords:ChartCoordinates|null=null;
  let lastHit:HitResult|null=null,crosshair:Vec2|null=null,domains:ViewDomains={};
  const listeners=new Map<ChartEvent['type'],Set<(event:ChartEvent)=>void>>();
  const emit=(event:ChartEvent)=>{for(const callback of listeners.get(event.type)??[]){try{callback(event);}catch(error){queueMicrotask(()=>{throw error;});}}};
  let width=0,height=0;
  const size=():Size=>({width:dimension(host.clientWidth,640)||640,height:dimension(options.height,dimension(host.clientHeight,360))||360,dpr:typeof window==='undefined'?1:window.devicePixelRatio||1});
  const darkQuery=typeof window!=='undefined'&&typeof window.matchMedia==='function'?window.matchMedia('(prefers-color-scheme: dark)'):null;
  const reducedQuery=typeof window!=='undefined'&&typeof window.matchMedia==='function'?window.matchMedia('(prefers-reduced-motion: reduce)'):null;
  const effectiveTheme=():ThemeTokens|undefined=>typeof themeOverride==='string'?builtInThemes[themeOverride==='auto'?(darkQuery?.matches?'dark':'light'):themeOverride]:themeOverride;
  const measure:TextMeasurer=(()=>{
    if(typeof document==='undefined')return fallbackMeasure;
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    if(!ctx)return fallbackMeasure;
    return (text,token)=>{ctx.font=token;const m=ctx.measureText(text);return {width:m.width,ascent:m.actualBoundingBoxAscent||12,descent:m.actualBoundingBoxDescent||3};};
  })();
  const compile=():ChartModel=>{
    if(disposed)throw new Error('Chart has been destroyed');
    const dims=size();width=dims.width;height=dims.height;
    const theme=effectiveTheme();
    const axes=domains.x||domains.y||domains.yRight?{
      x:domains.x?{...spec.axes?.x,scale:{...(coords?.x.spec??spec.axes?.x?.scale??{type:'linear'}),domain:domains.x}}:spec.axes?.x,
      y:domains.y?{...spec.axes?.y,scale:{...(coords?.y.spec??spec.axes?.y?.scale??{type:'linear'}),domain:domains.y}}:spec.axes?.y,
      yRight:domains.yRight?{...spec.axes?.yRight,scale:{...(coords?.yRight?.spec??spec.axes?.yRight?.scale??{type:'linear'}),domain:domains.yRight}}:spec.axes?.yRight,
    }:spec.axes;
    const liveSpec={...spec,...(axes?{axes}:{}),...(!theme&&typeof themeOverride==='string'?{theme:themeOverride}:{})} as ChartSpec<T>;
    const config=theme?{size:dims,measureText:measure,themeOverride:theme}:{size:dims,measureText:measure};
    return engine.compileViews(liveSpec,streamBuffers?Object.fromEntries(streamBuffers):staticViews!,config);
  };
  let first:ChartModel;
  try{first=compile();}catch(error){engine.dispose();throw error;}
  const chosen:'svg'|'canvas'=options.renderer==='auto'||options.renderer===undefined?(sceneComplexity(first.frame.nodes)>2000||(options.streaming!==undefined&&options.streaming.maxPoints>2000)?'canvas':'svg'):options.renderer;
  if(chosen==='canvas'&&host.namespaceURI==='http://www.w3.org/2000/svg'){engine.dispose();throw new TypeError('Canvas renderer requires an HTML host');}
  if(chosen==='svg'&&host.tagName.toLowerCase()==='canvas'){engine.dispose();throw new TypeError('SVG renderer cannot mount inside a canvas element');}
  let session:RendererSession;
  try{session=chosen==='svg'?createSvgRenderer({ariaLabel:options.ariaLabel??'Grapheox data chart'}).mount(host,first.frame.size):createCanvasRenderer({ariaLabel:options.ariaLabel??'Grapheox data chart'}).mount(host as HTMLElement,first.frame.size);}catch(error){engine.dispose();throw error;}
  const surface:SVGSVGElement|HTMLCanvasElement=chosen==='svg'?(host.namespaceURI==='http://www.w3.org/2000/svg'?host as SVGSVGElement:host.querySelector('svg[data-grapheox]') as SVGSVGElement):(host.tagName.toLowerCase()==='canvas'?host as HTMLCanvasElement:host.querySelector('canvas[data-grapheox]') as HTMLCanvasElement);
  if(!surface){session.dispose();engine.dispose();throw new Error(`${chosen} renderer did not mount correctly`);}
  const tooltip=host.ownerDocument.createElement('div');tooltip.setAttribute('data-grapheox-tooltip','');
  tooltip.style.cssText='position:absolute;pointer-events:none;left:0;top:0;z-index:1;display:none;padding:8px 11px;border-radius:8px;background:rgba(25,30,40,.94);color:white;font:12px system-ui,sans-serif;box-shadow:0 6px 22px rgba(0,0,0,.2);white-space:pre-line';
  const canTooltip=host.namespaceURI!=='http://www.w3.org/2000/svg'&&host.tagName.toLowerCase()!=='canvas';
  const wasPosition=host.style.position,shouldPosition=canTooltip&&typeof window!=='undefined'&&window.getComputedStyle(host).position==='static';
  if(shouldPosition)host.style.position='relative';
  if(canTooltip&&options.tooltip!==false)host.appendChild(tooltip);
  const accessibility=options.accessibility??{};
  const a11yMaxRows=checkedA11yRows;
  const accessibleHost=host.namespaceURI!=='http://www.w3.org/2000/svg'&&host.tagName.toLowerCase()!=='canvas';
  const visuallyHidden='position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
  const description=accessibleHost&&accessibility.description?host.ownerDocument.createElement('p'):null;
  const prevDescription=surface.getAttribute('aria-description');
  if(accessibility.description)surface.setAttribute('aria-description',accessibility.description);
  if(description){description.textContent=accessibility.description!;description.style.cssText=visuallyHidden;(host as HTMLElement).appendChild(description);}
  const dataTable=accessibleHost&&accessibility.table!==false?host.ownerDocument.createElement('table'):null;
  if(dataTable){dataTable.setAttribute('data-grapheox-data-table','');dataTable.style.cssText=visuallyHidden;(host as HTMLElement).appendChild(dataTable);}
  let renderedViews:Readonly<Record<string,import('../core/types.js').DataView>>=first.views;
  const currentViews=():Readonly<Record<string,import('../core/types.js').DataView>>=>renderedViews;
  const makeTable=(maxRows:number,latest=true)=>createDataTable(spec,currentViews(),maxRows,latest);
  const refreshTable=()=>{
    if(!dataTable)return;
    const snapshot=makeTable(a11yMaxRows);
    const doc=host.ownerDocument,caption=doc.createElement('caption');
    caption.textContent=`${options.ariaLabel??'Grapheox chart'} data: ${snapshot.rows.length} of ${snapshot.totalRows} rows${snapshot.truncated?' (latest rows)':''}`;
    const head=doc.createElement('thead'),heading=doc.createElement('tr');
    for(const name of ['Dataset','Row',...snapshot.columns]){const cell=doc.createElement('th');cell.textContent=name;heading.appendChild(cell);}
    head.appendChild(heading);
    const body=doc.createElement('tbody');
    for(const row of snapshot.rows){const tr=doc.createElement('tr');for(const value of [row.dataId,row.index,...row.values]){const cell=doc.createElement('td');cell.textContent=value===null?'':String(value);tr.appendChild(cell);}body.appendChild(tr);}
    dataTable.replaceChildren(caption,head,body);
  };
  const showTooltip=(hit:HitResult|null)=>{
    if(!hit||options.tooltip===false||!canTooltip){tooltip.style.display='none';return;}
    const layer=spec.layers.find(l=>l.id===hit.layerId),view=currentViews()[hit.dataId];
    if(!layer||!view){tooltip.style.display='none';return;}
    const lines=[layer.label??layer.id];
    if(layer.type==='pie'||layer.type==='donut'||layer.type==='radar'||layer.type==='polar-area'||layer.type==='radial-bar'||layer.type==='radial-area'){
      const field=layer.type==='radial-area'?layer.angle:layer.category;
      lines.push(`${field}: ${String(view.get(hit.datumIndex,field))}`);
      lines.push(`${layer.value}: ${String(view.get(hit.datumIndex,layer.value))}`);
    }else if('x'in layer){
      lines.push(`${layer.x}: ${String(view.get(hit.datumIndex,layer.x))}`);
      const fields=(layer.type==='heatmap'||layer.type==='matrix')?[layer.y,layer.value]:isAdvancedBar(layer.type)?('series'in layer&&layer.series?.length?layer.series:('y'in layer&&layer.y?[layer.y]:[])):layer.type==='boxplot'?[layer.whiskerLow,layer.q1,layer.median,layer.q3,layer.whiskerHigh]:
        layer.type==='errorbar'?[layer.y,layer.low,layer.high]:
        layer.type==='band'?[layer.y0,layer.y1]:layer.type==='bubble'?[layer.y,layer.size]:layer.type==='stacked-area'?layer.series:('y'in layer?[layer.y]:[]);
      for(const field of fields)lines.push(`${field}: ${String(view.get(hit.datumIndex,field))}`);
    }
    tooltip.textContent=lines.join('\n');tooltip.style.display='block';
    tooltip.style.left=`${Math.min(width-130,Math.max(6,hit.screen.x+12))}px`;
    tooltip.style.top=`${Math.max(6,hit.screen.y-55)}px`;
  };
  const pointFrom=(ev:MouseEvent):Vec2=>{
    const r=surface.getBoundingClientRect();return {x:(ev.clientX-r.left)*width/(r.width||width),y:(ev.clientY-r.top)*height/(r.height||height)};
  };
  const frameClock:FrameClock|null=typeof window!=='undefined'&&typeof window.requestAnimationFrame==='function'&&typeof window.cancelAnimationFrame==='function'?{
    now:()=>performance.now(),request:cb=>window.requestAnimationFrame(cb),cancel:id=>window.cancelAnimationFrame(id)
  }:null;
  const animator=frameClock?createAnimationRunner(frameClock):null;
  const updatePresentation=(next:SceneFrame)=>{
    presented=next;
    const theme=effectiveTheme();
    const composed=crosshair&&coords&&inPlot(crosshair,coords.plot)?overlay(next,crosshair,coords,theme?.focus??'#739bff'):next;
    // Target data is already live during an interpolation. Do not pick old indices until completion.
    session.render(animator?.active?{...composed,pickMetadata:new Map()}:composed);
  };
  const draw=(animate=false)=>{
    const next=compile();const previous=presented;
    frame=next.frame;coords=next.coordinates;renderedViews=next.views;crosshair=null;lastHit=null;showTooltip(null);
    refreshTable();
    animator?.cancel();
    const canAnimate=animate&&animation!==false&&animation.duration!==0&&!reducedQuery?.matches&&previous&&frameClock&&sceneComplexity(next.frame.nodes)<=2000&&sceneComplexity(previous.nodes)<=2000&&previous.size.width===next.frame.size.width&&previous.size.height===next.frame.size.height;
    if(canAnimate)animator!.run(previous,next.frame,animation as AnimationOptions,view=>{
      try{updatePresentation(view);}catch(error){animator?.cancel();emit({type:'error',error:error instanceof Error?error:new Error(String(error)),source:'animation'});}
    });
    else updatePresentation(next.frame);
    emit({type:'render',revision:next.frame.revision});
  };
  const isPolar=()=>spec.layers.some(l=>l.type==='pie'||l.type==='donut'||['radar','polar-area','radial-bar','radial-area','treemap','tree','sankey','timeline'].includes(l.type));
  const currentDomains=():ViewDomains=>isPolar()?{}:coords?panDomains(coords,0,0)??{}:{};
  const applyViewport=(next:ViewDomains|null,cause:'pointer'|'keyboard'|'api'):boolean=>{
    if(!next)return false;
    const prior=domains;domains={...domains,...next};
    try{draw(false);}catch(error){domains=prior;throw error;}
    emit({type:'viewportchange',cause,viewport:coords!.plot,domains:currentDomains()});
    return true;
  };
  const zoom=(factor:number,point:Vec2|undefined,axes:AxisSelection,cause:'pointer'|'keyboard'|'api')=>{
    if(disposed)throw new Error('Chart has been destroyed');
    if(!coords||isPolar())return false;
    const p=coords.plot,at=point??{x:p.x+p.width/2,y:p.y+p.height/2};
    return applyViewport(zoomDomains(coords,at,factor,axes),cause);
  };
  const pan=(dx:number,dy:number,axes:AxisSelection,cause:'pointer'|'keyboard'|'api')=>{
    if(disposed)throw new Error('Chart has been destroyed');
    return coords&&!isPolar()?applyViewport(panDomains(coords,dx,dy,axes),cause):false;
  };
  const reset=(cause:'pointer'|'keyboard'|'api')=>{
    if(disposed)throw new Error('Chart has been destroyed');
    if(!Object.keys(domains).length)return;
    const prior=domains;domains={};try{draw(false);}catch(error){domains=prior;throw error;}
    emit({type:'viewportchange',cause,viewport:coords!.plot,domains:currentDomains()});
  };
  const liveBatcher=streamBuffers?createFrameBatcher({
    now:()=>typeof performance==='undefined'?Date.now():performance.now(),
    request:fn=>typeof window!=='undefined'&&window.requestAnimationFrame?window.requestAnimationFrame(fn):setTimeout(fn,16) as unknown as number,
    cancel:id=>{if(typeof window!=='undefined'&&window.cancelAnimationFrame)window.cancelAnimationFrame(id);else clearTimeout(id);}
  },()=>{
    if(disposed)return;
    try{
      draw(false);
      for(const id of dirtyStreamIds)emit({type:'datachange',revision:frame!.revision,dataId:id});
      dirtyStreamIds.clear();
    }catch(error){emit({type:'error',source:'streaming',error:error instanceof Error?error:new Error(String(error))});}
  },options.streaming?.maxFPS??60):null;
  const getStreamBuffer=(id:string)=>{
    if(disposed)throw new Error('Chart has been destroyed');
    if(!streamBuffers)throw new Error('Enable streaming in chart options before appending');
    const buffer=streamBuffers.get(id);
    if(!buffer)throw new Error(`Unknown streaming dataId: ${id}`);
    return buffer;
  };
  const appendStream=(rows:readonly T[],id:string):AppendResult=>{
    const result=getStreamBuffer(id).appendBatch(rows as readonly Row[]);
    if(result.appended){dirtyStreamIds.add(id);emit({type:'streamappend',dataId:id,...result});liveBatcher!.invalidate();}
    return result;
  };
  let allowZoom=spec.interactions?.zoom===true,allowPan=spec.interactions?.pan===true,allowCrosshair=spec.interactions?.crosshair===true;
  const pluginContext=Object.freeze({chartId:`grapheox-${++chartSequence}`,readViewport:()=>coords?.plot??{x:0,y:0,width:0,height:0},dispatch:(event:ChartEvent)=>emit(event)});
  let pluginControllers:readonly InteractionController[];
  try{pluginControllers=engine.createInteractionControllers(spec as ChartSpec,pluginContext);}catch(error){session.dispose();engine.dispose();throw error;}
  const callPlugins=(action:(controller:InteractionController)=>void)=>{for(const controller of pluginControllers)try{action(controller);}catch(error){emit({type:'error',source:'plugin-interaction',error:error instanceof Error?error:new Error(String(error))});}};
  const priorShortcuts=surface.getAttribute('aria-keyshortcuts');
  if(allowZoom||allowPan)surface.setAttribute('aria-keyshortcuts',['Home','Escape',...(allowZoom?['+','-']:[]),...(allowPan?['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']:[])].join(' '));
  const priorTabindex=surface.getAttribute('tabindex'),priorTouchAction=surface.style.touchAction,priorCursor=surface.style.cursor;
  if(allowZoom||allowPan){if(priorTabindex===null)surface.setAttribute('tabindex','0');surface.style.cursor=allowPan?'grab':'crosshair';}
  if(allowPan)surface.style.touchAction='none';
  let dragging:{id:number;last:Vec2}|null=null;
  const handleMove=(ev:Event)=>{
    if(disposed)return;const event=ev as PointerEvent,p=pointFrom(event);callPlugins(c=>c.onPointer?.(p,'move'));
    if(dragging&&dragging.id===event.pointerId){
      const last=dragging.last;dragging.last=p;
      pan(p.x-last.x,p.y-last.y,'both','pointer');return;
    }
    const contained=coords?inPlot(p,coords.plot):false;
    const hit=contained?session.hitTest?.(p)??null:null;
    if(hit?.layerId!==lastHit?.layerId||hit?.datumIndex!==lastHit?.datumIndex){lastHit=hit;if(hit)emit({type:'pointfocus',hit,cause:'pointer'});showTooltip(hit);}
    if(allowCrosshair){
      crosshair=contained?p:null;
      if(presented)updatePresentation(presented);
      if(contained&&coords){const values=screenToData(p,coords);if(values)emit({type:'crosshairmove',cause:'pointer',screen:p,data:values});}
    }
  };
  const handleLeave=()=>{callPlugins(c=>c.onPointer?.({x:0,y:0},'leave'));if(!dragging){lastHit=null;showTooltip(null);if(crosshair){crosshair=null;if(presented)updatePresentation(presented);}}};
  const handleClick=(ev:Event)=>{if(disposed)return;const p=pointFrom(ev as MouseEvent);if(coords&&inPlot(p,coords.plot)){const hit=session.hitTest?.(p);if(hit)emit({type:'pointactivate',hit,cause:'pointer'});}};
  const handleDown=(ev:Event)=>{
    const e=ev as PointerEvent,p=pointFrom(e);callPlugins(c=>c.onPointer?.(p,'down'));
    if(!allowPan||e.button!==0||!coords||!inPlot(p,coords.plot)||dragging)return;
    dragging={id:e.pointerId,last:p};surface.style.cursor='grabbing';surface.setPointerCapture?.(e.pointerId);
  };
  const handleUp=(ev:Event)=>{
    const e=ev as PointerEvent;callPlugins(c=>c.onPointer?.(pointFrom(e as unknown as MouseEvent),'up'));if(!dragging||e.pointerId!==dragging.id)return;
    dragging=null;surface.style.cursor=allowPan?'grab':priorCursor;
    if(surface.hasPointerCapture?.(e.pointerId))surface.releasePointerCapture?.(e.pointerId);
  };
  const handleWheel=(ev:Event)=>{
    if(!allowZoom||disposed||!coords)return;
    const e=ev as WheelEvent,p=pointFrom(e);
    if(!inPlot(p,coords.plot))return;
    e.preventDefault();
    zoom(Math.exp(-Math.max(-600,Math.min(600,e.deltaY))*.0015),p,'both','pointer');
  };
  const handleKey=(ev:Event)=>{
    const e=ev as KeyboardEvent;if(disposed)return;callPlugins(c=>c.onKey?.(e.key));
    let handled=false;
    if(allowZoom&&(e.key==='+'||e.key==='=')){handled=zoom(1.25,undefined,'both','keyboard');}
    else if(allowZoom&&(e.key==='-'||e.key==='_')){handled=zoom(1/1.25,undefined,'both','keyboard');}
    else if(allowPan&&e.key.startsWith('Arrow')){const shift=e.shiftKey?60:24;handled=pan(e.key==='ArrowLeft'?shift:e.key==='ArrowRight'?-shift:0,e.key==='ArrowUp'?shift:e.key==='ArrowDown'?-shift:0,'both','keyboard');}
    else if((allowPan||allowZoom)&&(e.key==='Escape'||e.key==='Home')){reset('keyboard');handled=true;}
    if(handled)e.preventDefault();
  };
  const events:[string,EventListener,AddEventListenerOptions?][]=[
    ['pointermove',handleMove],['pointerleave',handleLeave],['click',handleClick],
    ['pointerdown',handleDown],['pointerup',handleUp],['pointercancel',handleUp],
    ['wheel',handleWheel,{passive:false}],['keydown',handleKey]
  ];
  for(const [name,listener,opts] of events)surface.addEventListener(name,listener,opts);
  let observer:ResizeObserver|undefined;
  const onWindowResize=()=>{if(!disposed&&(size().width!==width||size().height!==height||size().dpr!==frame?.size.dpr))draw(false);};
  if(options.responsive!==false){
    if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(onWindowResize);observer.observe(host);}
    else if(typeof window!=='undefined')window.addEventListener('resize',onWindowResize);
  }
  const onSchemeChange=()=>{if(themeOverride==='auto'&&!disposed)draw(false);};
  const onReducedChange=()=>{if(reducedQuery?.matches&&animator?.active){animator.cancel();if(frame)updatePresentation(frame);}};
  darkQuery?.addEventListener?.('change',onSchemeChange);reducedQuery?.addEventListener?.('change',onReducedChange);
  const cleanup=()=>{
    animator?.cancel();liveBatcher?.dispose();observer?.disconnect();if(typeof window!=='undefined')window.removeEventListener('resize',onWindowResize);
    darkQuery?.removeEventListener?.('change',onSchemeChange);reducedQuery?.removeEventListener?.('change',onReducedChange);
    for(const [name,listener,opts] of events)surface.removeEventListener(name,listener,opts);
    if(priorTabindex===null)surface.removeAttribute('tabindex');else surface.setAttribute('tabindex',priorTabindex);
    if(priorShortcuts===null)surface.removeAttribute('aria-keyshortcuts');else surface.setAttribute('aria-keyshortcuts',priorShortcuts);
    surface.style.touchAction=priorTouchAction;surface.style.cursor=priorCursor;
    tooltip.remove();dataTable?.remove();description?.remove();
    if(prevDescription===null)surface.removeAttribute('aria-description');else surface.setAttribute('aria-description',prevDescription);
    for(const controller of pluginControllers)controller.dispose();session.dispose();engine.dispose();listeners.clear();if(shouldPosition)host.style.position=wasPosition;
  };
  try{frame=first.frame;coords=first.coordinates;refreshTable();updatePresentation(first.frame);emit({type:'render',revision:first.frame.revision});}
  catch(error){cleanup();disposed=true;throw error;}
  return {
    get element(){return surface;},get renderer(){return chosen;},get frame(){if(!frame)throw new Error('No rendered frame');return frame;},
    get destroyed(){return disposed;},get animating(){return animator?.active??false;},get viewport(){return currentDomains();},
    setSpec(next){this.update({spec:next});},
    update(next){
      if(disposed)throw new Error('Chart has been destroyed');
      const previous={spec,data,streamBuffers,staticViews,themeOverride,domains,pluginControllers};
      const candidateSpec=next.spec?(()=>{
        const candidate={...options,...next.spec,data:next.data??data} as Record<string,unknown>;
        // The new definition, not the old chart's shortcut, owns the layer structure.
        if(!('layers'in next.spec))delete candidate.layers;
        if('layers'in next.spec)delete candidate.type;
        // Do not unintentionally inherit old transforms or plugin controller requests.
        if(!('transforms'in next.spec))delete candidate.transforms;
        if(!('pluginInteractions'in next.spec))delete candidate.pluginInteractions;
        if(!('annotations'in next.spec))delete candidate.annotations;
        return normalize(candidate as BrowserChartOptions<T>);
      })():spec;
      const candidateData=next.data?resolveData(next.data):data;
      const candidateBuffers=next.data&&streamBuffers?initStreams(candidateData):streamBuffers;
      const candidateViews=next.data?(candidateBuffers?null:toViews(candidateData)):staticViews;
      // Validate extension creation before mutating chart state.
      const controllers=next.spec?engine.createInteractionControllers(candidateSpec as ChartSpec,pluginContext):pluginControllers;
      spec=candidateSpec;data=candidateData;streamBuffers=candidateBuffers;staticViews=candidateViews;
      if(next.theme!==undefined)themeOverride=next.theme;
      domains={};
      try{draw(false);}catch(error){
        spec=previous.spec;data=previous.data;streamBuffers=previous.streamBuffers;staticViews=previous.staticViews;
        themeOverride=previous.themeOverride;domains=previous.domains;
        if(controllers!==previous.pluginControllers)for(const controller of controllers)controller.dispose();
        throw error;
      }
      if(controllers!==pluginControllers){for(const controller of pluginControllers)controller.dispose();pluginControllers=controllers;}
      allowZoom=spec.interactions?.zoom===true;allowPan=spec.interactions?.pan===true;allowCrosshair=spec.interactions?.crosshair===true;
      if(allowZoom||allowPan){
        surface.setAttribute('aria-keyshortcuts',['Home','Escape',...(allowZoom?['+','-']:[]),...(allowPan?['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']:[])].join(' '));
        if(surface.getAttribute('tabindex')===null)surface.setAttribute('tabindex','0');
        surface.style.cursor=allowPan?'grab':'crosshair';
      }else{
        if(priorShortcuts===null)surface.removeAttribute('aria-keyshortcuts');else surface.setAttribute('aria-keyshortcuts',priorShortcuts);
        if(priorTabindex===null)surface.removeAttribute('tabindex');else surface.setAttribute('tabindex',priorTabindex);
        surface.style.cursor=priorCursor;
      }
      surface.style.touchAction=allowPan?'none':priorTouchAction;
      if(next.data){dirtyStreamIds.clear();for(const id of Object.keys(data))emit({type:'datachange',revision:frame!.revision,dataId:id});}
    },
    setData(next){
      if(disposed)throw new Error('Chart has been destroyed');
      const before=data,oldBuffers=streamBuffers,oldViews=staticViews;
      const replacement=resolveData(next);
      const nextBuffers=streamBuffers?initStreams(replacement):null;
      const nextViews=nextBuffers?null:toViews(replacement);
      data=replacement;streamBuffers=nextBuffers;staticViews=nextViews;
      try{draw(!streamBuffers);}catch(error){data=before;streamBuffers=oldBuffers;staticViews=oldViews;throw error;}
      dirtyStreamIds.clear();
      for(const id of Object.keys(data))emit({type:'datachange',revision:frame!.revision,dataId:id});
    },
    appendData(row,id='main'){return appendStream([row],id);},
    appendBatch(rows,id='main'){return appendStream(rows,id);},
    pauseStream(){if(!liveBatcher)throw new Error('Streaming is not enabled');liveBatcher.pause();},
    resumeStream(){if(!liveBatcher)throw new Error('Streaming is not enabled');liveBatcher.resume();},
    flushStream(){if(!liveBatcher)throw new Error('Streaming is not enabled');liveBatcher.flush();},
    streamStats(id='main'){return getStreamBuffer(id).stats;},
    setTheme(next){if(disposed)throw new Error('Chart has been destroyed');const before=themeOverride;themeOverride=next;try{draw(true);}catch(error){themeOverride=before;throw error;}},
    zoomAt(factor,point,axes='both'){return zoom(factor,point,axes,'api');},panBy(dx,dy,axes='both'){return pan(dx,dy,axes,'api');},resetZoom(){reset('api');},
    screenToData(point){if(disposed)throw new Error('Chart has been destroyed');return coords&&!isPolar()?screenToData(point,coords):null;},
    dataToScreen(value){if(disposed)throw new Error('Chart has been destroyed');return coords&&!isPolar()?dataToScreen(value,coords):null;},
    resize(){draw(false);},render(){draw(false);},
    toSVG(){if(!frame)throw new Error('No rendered frame');return renderSvgToString(frame,{ariaLabel:options.ariaLabel??'Grapheox data chart'});},
    toPNG(exportOptions){if(disposed||!frame)throw new Error('Chart has been destroyed');return frameToPNG(frame,host.ownerDocument,exportOptions);},
    toCSV(exportOptions){
      if(disposed)throw new Error('Chart has been destroyed');
      const maxRows=exportOptions?.maxRows??100_000;
      const table=makeTable(maxRows,false);
      if(table.truncated)throw new RangeError(`CSV row limit exceeded: ${table.totalRows} rows (limit ${maxRows})`);
      return serializeDataTableCSV(table);
    },
    accessibleData(maxRows=a11yMaxRows){if(disposed)throw new Error('Chart has been destroyed');return makeTable(maxRows);},
    on(type,listener){if(disposed)throw new Error('Chart has been destroyed');const group=listeners.get(type)??new Set();group.add(listener as (event:ChartEvent)=>void);listeners.set(type,group);return ()=>group.delete(listener as (event:ChartEvent)=>void);},
    destroy(){if(disposed)return;disposed=true;cleanup();frame=null;presented=null;coords=null;}
  };
}

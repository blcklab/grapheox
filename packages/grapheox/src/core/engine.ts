import {annotationNodes,validateAnnotations} from '../scientific/annotations.js';
import {publicationLegendNodes,validateLegend} from '../scientific/legends.js';
import type {
  AxisSpec, ChartModel, ChartSpec, CompileOptions, DataInput, DataView,
  EngineOptions, GrapheoxEngine, InteractionContext, InteractionController, JsonValue, MarkSpec, Rect, Row, Scalar,
  ScaleMapping, ScaleSpec, SceneNode, ThemeTokens, TextMeasurer
} from './types.js';
import {DataStore} from '../data/view.js';
import {createLayout} from '../layout/layout.js';
import {buildMark} from '../marks/builtins.js';
import {createScale} from '../scales/scales.js';
import {sceneFrame} from '../scene/scene.js';
import {axisTicks} from '../axes/ticks.js';
import {readableTicks} from '../axes/readable.js';
import {builtInThemes, validateTheme} from '../themes/index.js';
import {EnginePlugins} from './plugins.js';
import {polarChart} from '../polar/compile.js';
import {facetedRadialChart,validateFacetedRadialMark} from '../polar/faceted.js';
import {radialChart, isRadialMark} from '../polar/radial.js';
import {isAdvancedBar,makeBarLayout,barNodes} from '../bars/layout.js';
import {stackedAreaRows,stackedAreaNodes} from '../areas/stacked.js';
import {heatmapDomains,heatmapNodes} from '../heatmap/geometry.js';
import {isFinancialMark, financialChart, validateFinancialMark} from '../finance/chart.js';
import {isStatisticalMark,statisticalDomains,statisticalNodes,validateStatisticalMark} from '../statistics/geometry.js';
import {hierarchyScene,sankeyScene,timelineScene} from '../structures/layout.js';

const secondaryCompatible = new Set(['line','spline','step-line','scatter','bubble','area','band','errorbar','boxplot']);
const builtin = new Set(['line','scatter','bar','area','band','errorbar','boxplot','pie','donut', 'grouped-bar','stacked-bar','stacked-100-bar','horizontal-bar','diverging-bar','waterfall','spline','step-line','bubble','stacked-area','radar','polar-area','radial-bar','radial-area','radial-faceted-bar','heatmap','matrix','candlestick','ohlc','volume','violin','beeswarm','density','ecdf','qq','ridgeline','treemap','tree','sankey','timeline']);
function validateSpec(spec:ChartSpec):void {
  if (!spec || !Array.isArray(spec.layers) || !spec.layers.length) throw new Error('ChartSpec.layers must be nonempty');
  // Spec values must be JSON serializable. Runtime bindings live separately.
  assertJson(spec);
  validateAnnotations(spec.annotations);
  if(spec.legend===null)throw new TypeError('legend must be a boolean or legend definition');
  if(typeof spec.legend==='object'){
    validateLegend(spec.legend);
    if(spec.layers.some(m=>['pie','donut','radar','polar-area','radial-bar','radial-area','radial-faceted-bar','treemap','tree','sankey','timeline','candlestick','ohlc','volume','heatmap','matrix'].includes(m.type)))
      throw new TypeError('Custom chart legends currently support ordinary Cartesian charts; use FigureOptions.legend for other chart families');
  }
  const ids=new Set<string>();
  for(const mark of spec.layers) {
    if (!mark || typeof mark.id!=='string' || !mark.id.trim()) throw new Error('Every layer needs a nonempty ID');
    if(ids.has(mark.id))throw new Error(`Duplicate layer ID: ${mark.id}`);
    ids.add(mark.id);
    if(mark.yAxis!==undefined && !['left','right'].includes(mark.yAxis))throw new TypeError(`Invalid yAxis for ${mark.id}`);
    if(mark.yAxis==='right'&&!secondaryCompatible.has(mark.type))throw new TypeError(`Secondary Y axis unsupported for ${mark.type}`);
    if (!builtin.has(mark.type) && !mark.type.startsWith('plugin:')) throw new Error(`Unsupported mark type: ${mark.type}`);
    if (!mark.type.startsWith('plugin:')) {
      if(isFinancialMark(mark.type)){validateFinancialMark(mark);continue;}
    if(isAdvancedBar(mark.type)){
        if(!('x' in mark)||typeof mark.x!=='string'||!mark.x.trim())throw new TypeError('Advanced bars require x');
        // The fields and option combinations are validated in makeBarLayout().
        continue;
      }
      if(['treemap','tree','sankey','timeline'].includes(mark.type)){
        const fields=mark.type==='treemap'||mark.type==='tree'?['idField','parent']:mark.type==='sankey'?['source','target','value']:['lane','start','end'];
        for(const field of fields){const v=(mark as unknown as Record<string,unknown>)[field];if(typeof v!=='string'||!v.trim())throw new TypeError(`${mark.type} requires ${field}`);}
        continue;
      }
      if(isStatisticalMark(mark.type)){validateStatisticalMark(mark);continue;}
      if(mark.type==='radial-faceted-bar'){validateFacetedRadialMark(mark);continue;}
      if(isRadialMark(mark.type)){
        for(const key of (mark.type==='radial-area'?['angle','value']:['category','value'])){
          const field=(mark as unknown as Record<string,unknown>)[key];
          if(typeof field!=='string'||!field.trim())throw new TypeError(`${mark.type} requires ${key}`);
        }
        continue;
      }
      if(mark.type==='heatmap'||mark.type==='matrix'){
        if(!['x','y','value'].every(k=>typeof (mark as unknown as Record<string,unknown>)[k]==='string' && Boolean((mark as unknown as Record<string,string>)[k]?.trim())))throw new TypeError('Heatmap requires x, y and value field names');
        if(mark.cellGap!==undefined&&(!Number.isFinite(mark.cellGap)||mark.cellGap<0||mark.cellGap>20))throw new RangeError('cellGap must be in [0,20]');
        if(mark.showColorLegend!==undefined&&typeof mark.showColorLegend!=='boolean')throw new TypeError('showColorLegend must be boolean');
        continue;
      }
      if(mark.type==='stacked-area'){
        if(typeof mark.x!=='string'||!mark.x.trim()||!Array.isArray(mark.series)||!mark.series.length||new Set(mark.series).size!==mark.series.length||mark.series.some((field:unknown)=>typeof field!=='string'||!field.trim()))throw new TypeError('Stacked area requires x and unique nonempty series');
        if(mark.series.length>128)throw new RangeError('Stacked area supports at most 128 series');
        continue;
      }
      if(mark.type==='spline'||mark.type==='step-line'){
        if(mark.stepPosition!==undefined&&mark.type==='spline')throw new TypeError('stepPosition only applies to step-line');
        if(mark.type==='step-line'&&mark.stepPosition!==undefined&&!['before','after','middle'].includes(mark.stepPosition))throw new TypeError('Invalid stepPosition');
      }
      if(mark.type==='scatter'||mark.type==='bubble'){
        if(mark.symbol!==undefined&&!['circle','square','diamond','triangle','cross'].includes(mark.symbol))throw new TypeError('Invalid scatter symbol');
        if(mark.type==='scatter'&&mark.radius!==undefined&&(!Number.isFinite(mark.radius)||mark.radius<=0||mark.radius>100))throw new RangeError('Scatter radius must be 0–100 (exclusive of zero)');
        if(mark.type==='bubble'){
          if(typeof mark.size!=='string'||!mark.size.trim())throw new TypeError('Bubble size field is required');
          const min=mark.minRadius??3,max=mark.maxRadius??24;
          if(!Number.isFinite(min)||!Number.isFinite(max)||min<=0||min>max||max>100)throw new RangeError('Bubble radius range must satisfy 0 < minRadius <= maxRadius <= 100');
        }
      }
      const fields=mark.type==='pie'||mark.type==='donut'?['category','value']:mark.type==='band'?['x','y0','y1']:mark.type==='errorbar'?['x','y','low','high']:
        mark.type==='boxplot'?['x','q1','median','q3','whiskerLow','whiskerHigh']:['x','y'];
      for(const field of fields)if(typeof (mark as unknown as Record<string,unknown>)[field]!=='string'||!(mark as unknown as Record<string,string>)[field]?.trim())
        throw new Error(`Invalid field ${field} for ${mark.id}`);
    }
  }
}
function assertJson(value:unknown, visited=new Set<object>()):void {
  if(value===undefined) return; // optional JS fields
  if(value===null || typeof value==='string'||typeof value==='boolean')return;
  if(typeof value==='number' && Number.isFinite(value))return;
  if(typeof value!=='object') throw new TypeError('ChartSpec must contain JSON-safe values');
  if(visited.has(value))throw new TypeError('ChartSpec must not contain cycles or shared object references');
  visited.add(value);
  if(!Array.isArray(value) && Object.getPrototypeOf(value)!==Object.prototype && Object.getPrototypeOf(value)!==null)throw new TypeError('ChartSpec must contain plain objects');
  for(const item of Object.values(value))assertJson(item,visited);
  visited.delete(value);
}
function collect(spec:ChartSpec, store:DataStore, axis:'x'|'y',side:'left'|'right'='left'): (number|string)[] {
  const values:(number|string)[]=[];
  for(const mark of spec.layers) {
    if(axis==='y'&&(mark.yAxis??'left')!==side)continue;
    if(mark.type.startsWith('plugin:'))continue;
    const data=store.get(mark.dataId??'main');
    if(isStatisticalMark(mark.type)){
      values.push(...statisticalDomains(mark as import('../statistics/geometry.js').StatisticalMark,data)[axis]);continue;
    }
    if (!('x' in mark)) continue;
    if(mark.type==='stacked-area'){
      for(const row of stackedAreaRows(mark,data)){
        if(!row)continue;
        if(axis==='x')values.push(row.x);
        else for(const band of row.bands)values.push(band.low,band.high);
      }
      continue;
    }
    if(isAdvancedBar(mark.type)){
      const bar=makeBarLayout(mark as import('../bars/layout.js').AdvancedBarMark,data);
      if(bar.orientation==='horizontal'&&axis==='x'||bar.orientation==='vertical'&&axis==='y')values.push(...bar.segments.flatMap(seg=>[seg.start,seg.end]),0);
      else values.push(...bar.categories);
      continue;
    }
    const fields=axis==='x'?[mark.x]:mark.type==='band'?[mark.y0,mark.y1]:
      mark.type==='errorbar'?[mark.y,mark.low,mark.high]:mark.type==='boxplot'?[
        mark.q1,mark.median,mark.q3,mark.whiskerLow,mark.whiskerHigh
      ]:['y' in mark ? mark.y : undefined];
    for(let i=0;i<data.length;i++)for(const field of fields){
      if(field===undefined)continue;
      const value=data.get(i,field);
      if(typeof value==='number'&&Number.isFinite(value) || typeof value==='string')values.push(value);
    }
  }
  return values;
}
function defaultScale(axis:'x'|'y', values:readonly (number|string)[]):ScaleSpec {
  return axis==='x' && values.some(v=>typeof v==='string') ? {type:'band'}:{type:'linear'};
}
function scaleFor(spec:ScaleSpec, values:(number|string)[], range: readonly [number,number], plugins:EnginePlugins):ScaleMapping {
  if(spec.type.startsWith('plugin:')) {
    const ext=plugins.scales.get(spec.type);
    if(!ext)throw new Error(`Unregistered scale: ${spec.type}`);
    plugins.checkOptions(ext,'options' in spec ? spec.options : undefined,spec.type);
    return ext.factory(spec,values,range);
  }
  // Empty data get stable defaults; the numeric domain can later grow.
  if(!values.length && !('domain' in spec && spec.domain))values=[0,1];
  return createScale(spec,values,range);
}
function displayScale(spec:ScaleSpec,values:readonly (number|string)[],lowPad:number,highPad:number):ScaleSpec {
  if(spec.type!=='linear'&&spec.type!=='time')return spec;
  if(spec.domain)return spec;
  let lo=Infinity,hi=-Infinity;for(const v of values)if(typeof v==='number'&&Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  if(lo===Infinity)return spec;
  const span=hi===lo?(Math.abs(lo)||1)*0.1:hi-lo;
  return {...spec,domain:[lo-span*lowPad,hi+span*highPad]};
}
function legendNodes(spec:ChartSpec,plot:Rect,theme:ThemeTokens,measure:TextMeasurer,size?:{width:number;height:number}):SceneNode[]{
  if(spec.legend===false)return [];
  if(spec.legend===null)throw new TypeError('legend must be a boolean or legend definition');
  if(typeof spec.legend==='object'){
    const bottom=spec.legend.position==='bottom';
    const zone=bottom?{x:plot.x,y:plot.y+plot.height+(spec.axes?.x?.title?theme.fontSize*2+32:theme.fontSize+26),width:plot.width,height:Math.max(0,(size?.height??plot.y+plot.height+120)-(plot.y+plot.height+(spec.axes?.x?.title?theme.fontSize*2+32:theme.fontSize+26)))}:{x:plot.x,y:0,width:plot.width,height:plot.y-2};
    return publicationLegendNodes(spec.legend,zone,theme,measure,'chart:publication-legend');
  }
  if(spec.layers.length<2&&!spec.layers.some(m=>(isAdvancedBar(m.type)||m.type==='stacked-area')&&'series'in m&&Array.isArray(m.series)&&m.series.length>1))return [];
  const font=`${theme.fontSize}px ${theme.fontFamily}`;
  const nodes:SceneNode[]=[];let px=plot.x;
  for(const [i,layer] of spec.layers.entries()) {
    const labels=(isAdvancedBar(layer.type)||layer.type==='stacked-area')&&'series'in layer&&Array.isArray(layer.series)&&layer.series.length>1?layer.series:[layer.label??layer.id];
    for(const [j,text] of labels.entries()){ 
    const w=measure(text,font).width;
    if(px+w+26>plot.x+plot.width)break;
    const swatchColor='color'in layer&&layer.color?layer.color:theme.palette[(i+j) % theme.palette.length]!;
    nodes.push({kind:'rect',id:labels.length>1?`legend:swatch:${i}:${j}`:`legend:swatch:${i}`, rect:{x:px,y:15,width:11,height:11},fill:swatchColor});
    nodes.push({kind:'text',id:labels.length>1?`legend:text:${i}:${j}`:`legend:text:${i}`,at:{x:px+16,y:24},value:text,fontToken:font,fill:theme.foreground});
    px+=w+36;
    }
  }
  return nodes;
}
function axesNodes(plot:Rect, theme:ThemeTokens, spec:ChartSpec, xs:ScaleSpec, ys:ScaleSpec, xv:readonly (number|string)[], yv:readonly (number|string)[], x:ScaleMapping,y:ScaleMapping,measure:TextMeasurer, secondary?:Readonly<{spec:ScaleSpec;values:readonly (number|string)[];mapping:ScaleMapping}>):SceneNode[] {
  const nodes:SceneNode[]=[];
  const font=`${theme.fontSize}px ${theme.fontFamily}`;
  const xt=readableTicks(axisTicks(xs,xv,x,plot.width),'x',font,measure),yt=readableTicks(axisTicks(ys,yv,y,plot.height),'y',font,measure);
  for(let i=0;i<yt.length;i++){
    const tick=yt[i]!;
    if(tick.position<plot.y-0.01||tick.position>plot.y+plot.height+0.01)continue;
    nodes.push({kind:'path',id:`grid:y:${i}`,d:`M${plot.x},${tick.position} L${plot.x+plot.width},${tick.position}`,stroke:theme.grid});
    nodes.push({kind:'text',id:`label:y:${i}`,at:{x:plot.x-10,y:tick.position+theme.fontSize*0.32},value:tick.label,fontToken:font,fill:theme.mutedForeground,anchor:'end'});
  }
  for(let i=0;i<xt.length;i++){
    const tick=xt[i]!;
    if(tick.position<plot.x-0.01||tick.position>plot.x+plot.width+0.01)continue;
    nodes.push({kind:'path',id:`grid:x:${i}`,d:`M${tick.position},${plot.y} L${tick.position},${plot.y+plot.height}`,stroke:theme.grid});
    nodes.push({kind:'text',id:`label:x:${i}`,at:{x:tick.position,y:plot.y+plot.height+theme.fontSize+10},value:tick.label,fontToken:font,fill:theme.mutedForeground,anchor:'middle'});
  }
  nodes.push(
    {kind:'path',id:'axis:x',d:`M${plot.x},${plot.y+plot.height} L${plot.x+plot.width},${plot.y+plot.height}`,stroke:theme.mutedForeground},
    {kind:'path',id:'axis:y',d:`M${plot.x},${plot.y} L${plot.x},${plot.y+plot.height}`,stroke:theme.mutedForeground},
  );
  if(secondary){
    const ticks=readableTicks(axisTicks(secondary.spec,secondary.values,secondary.mapping,plot.height),'y',font,measure);
    const rx=plot.x+plot.width;
    nodes.push({kind:'path',id:'axis:yRight',d:`M${rx},${plot.y} L${rx},${plot.y+plot.height}`,stroke:theme.mutedForeground});
    for(let i=0;i<ticks.length;i++){
      const tick=ticks[i]!;
      if(tick.position<plot.y-0.01||tick.position>plot.y+plot.height+0.01)continue;
      nodes.push({kind:'path',id:`tick:yRight:${i}`,d:`M${rx},${tick.position} L${rx+5},${tick.position}`,stroke:theme.mutedForeground});
      nodes.push({kind:'text',id:`label:yRight:${i}`,at:{x:rx+9,y:tick.position+theme.fontSize*.32},value:tick.label,fontToken:font,fill:theme.mutedForeground,anchor:'start'});
    }
    const info=spec.axes?.yRight;
    if(info?.title)nodes.push({kind:'text',id:'title:yRight',at:{x:rx+Math.max(45,theme.fontSize*4),y:plot.y+plot.height/2},value:info.title+(info.unit?` (${info.unit})`:''),fontToken:font,fill:theme.foreground,anchor:'middle',rotate:90});
  }
  const xlabel=spec.axes?.x?.title,ylabel=spec.axes?.y?.title;
  if(xlabel)nodes.push({kind:'text',id:'title:x',at:{x:plot.x+plot.width/2,y:plot.y+plot.height+theme.fontSize*2+18},value:xlabel+(spec.axes?.x?.unit?` (${spec.axes.x.unit})`:''),fontToken:font,fill:theme.foreground,anchor:'middle'});
  if(ylabel)nodes.push({kind:'text',id:'title:y',at:{x:Math.max(11,theme.fontSize),y:plot.y+plot.height/2},value:ylabel+(spec.axes?.y?.unit?` (${spec.axes.y.unit})`:''),fontToken:font,fill:theme.foreground,anchor:'middle',rotate:-90});
  return nodes;
}
export function simpleSpec<T extends object>(type:'line'|'bar'|'scatter'|'area'|'spline'|'step-line', x:Extract<keyof T,string>,y:Extract<keyof T,string>, theme?:string):ChartSpec<T> {
  return theme ? {layers:[{id:'series-0',type,x,y}],theme} : {layers:[{id:'series-0',type,x,y}]};
}
export function createEngine(options:EngineOptions={}):GrapheoxEngine {
  const plugins=new EnginePlugins(options.plugins??[]);
  let disposed=false,revision=0;
  const baseStore=new DataStore();
  const compileCurrent=<T extends object>(spec:ChartSpec<T>,config:CompileOptions):ChartModel=>{
      if(disposed)throw new Error('GrapheoxEngine was disposed');
      validateSpec(spec as ChartSpec<Row>);
      // Transform only the views for this compilation; source data remains owned and untouched.
      const sourceStore=baseStore;
      const transformed:Record<string,DataView>=Object.create(null) as Record<string,DataView>;
      const referenced=new Set([...spec.layers.map(m=>m.dataId??'main'),...(spec.transforms??[]).map(t=>t.dataId??'main')]);
      for(const id of referenced)transformed[id]=sourceStore.get(id);
      for(const step of spec.transforms??[]){
        const id=step.dataId??'main';
        const extension=plugins.transforms.get(step.type);
        if(!extension)throw new Error(`Unregistered transform: ${step.type}`);
        plugins.checkOptions(extension,step.options,step.type);
        const output=extension.factory(transformed[id]!,step.options??{});
        if(!output||!Number.isSafeInteger(output.length)||output.length<0||typeof output.get!=='function'||typeof output.getNumeric!=='function')
          throw new TypeError(`Transform ${step.type} returned an invalid DataView`);
        transformed[id]=output;
      }
      const store=new DataStore();store.replaceViews(transformed);
      const visibleViews:Readonly<Record<string,DataView>>=Object.freeze({...transformed});
      const theme=config.themeOverride ?? plugins.themes.get(spec.theme??'') ?? builtInThemes[spec.theme??'light'];
      if(!theme)throw new Error(`Unknown theme: ${spec.theme}`);
      validateTheme(theme);
      const special=spec.layers.some(m=>['treemap','tree','sankey','timeline'].includes(m.type));
      if(special){
        if(spec.layers.length!==1||spec.axes)throw new TypeError('M10 hierarchy, flow and timeline charts use a single dedicated coordinate system');
        const mark=spec.layers[0]!;
        if(!['treemap','tree','sankey','timeline'].includes(mark.type))throw new TypeError('Mixed coordinate systems');
        const view=store.get(mark.dataId??'main');
        const plot={x:24,y:28,width:Math.max(0,config.size.width-48),height:Math.max(0,config.size.height-70)};
        const geom=mark.type==='treemap'||mark.type==='tree' ? hierarchyScene(mark.type,view,{id:(mark as {idField:string}).idField,parent:(mark as {parent:string}).parent,...('value' in mark&&mark.value?{value:mark.value}:{})},plot,theme,config.measureText,mark.id)
          :mark.type==='sankey' ? sankeyScene(view,mark as {source:string;target:string;value:string},plot,theme,config.measureText,mark.id)
          :timelineScene(view,{lane:(mark as {lane:string}).lane,start:(mark as {start:string}).start,end:(mark as {end:string}).end,...('itemLabel' in mark&&mark.itemLabel?{label:mark.itemLabel}:{})},plot,theme,config.measureText,mark.id);
        const frame=sceneFrame(++revision,config.size,[{kind:'rect',id:'background',rect:{x:0,y:0,width:config.size.width,height:config.size.height},fill:theme.surface},...geom],new Map([[mark.id,{dataId:mark.dataId??'main',length:view.length}]]));
        const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:plot});
        const neutral=createScale({type:'linear',domain:[0,1]},[0,1],[0,1]);
        return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot,x:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}}),y:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}})})});
      }
      const financial=spec.layers.some(m=>isFinancialMark(m.type));
      if(financial){
        if(spec.layers.some(m=>!isFinancialMark(m.type)&&!['line','spline','step-line'].includes(m.type)))throw new TypeError('Financial charts support price, volume and line overlay layers only');
        const built=financialChart(spec as ChartSpec<Row>,id=>store.get(id),config.size,theme,config.measureText);
        const frame=sceneFrame(++revision,config.size,built.nodes,built.pick);
        const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:built.plot});
        return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot:built.plot,x:Object.freeze({mapping:built.x,spec:built.xSpec}),y:Object.freeze({mapping:built.y,spec:built.ySpec})})});
      }
      if(spec.layers.some(m=>m.type==='radial-faceted-bar')){
        if(spec.layers.length!==1||spec.axes||spec.interactions?.zoom||spec.interactions?.pan||spec.interactions?.crosshair)
          throw new TypeError('Faceted radial charts require one radial layer, without Cartesian axes or interactions');
        const mark=spec.layers[0]!;
        if(mark.type!=='radial-faceted-bar')throw new TypeError('Mixed coordinate systems');
        const built=facetedRadialChart(mark,store.get(mark.dataId??'main'),config.size,theme,config.measureText,spec.legend!==false);
        const frame=sceneFrame(++revision,config.size,built.nodes,built.pick);
        const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:built.plot});
        const neutral=createScale({type:'linear',domain:[0,1]},[0,1],[0,1]);
        return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot:built.plot,
          x:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}}),
          y:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}})})});
      }
      const radial=spec.layers.some(m=>isRadialMark(m.type));
      if(radial){
        if(spec.layers.some(m=>!isRadialMark(m.type)))throw new TypeError('Radial charts cannot mix with Cartesian, pie, or donut layers');
        const built=radialChart(spec as ChartSpec<Row>,id=>store.get(id),config.size,theme,config.measureText);
        const frame=sceneFrame(++revision,config.size,built.nodes,built.pick);
        const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:built.plot});
        const neutral=createScale({type:'linear',domain:[0,1]},[0,1],[0,1]);
        return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot:built.plot,
          x:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}}),
          y:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}})})});
      }
      const polar=spec.layers.some(m=>m.type==='pie'||m.type==='donut');
      if(polar){
        if(spec.layers.length!==1||!['pie','donut'].includes(spec.layers[0]!.type))
          throw new TypeError('M8.1 does not mix polar and Cartesian layers');
        const mark=spec.layers[0]!;
        const built=polarChart(spec as ChartSpec<Row>,store.get(mark.dataId??'main'),config.size,theme,config.measureText);
        const frame=sceneFrame(++revision,config.size,built.nodes,built.pick);
        const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:built.plot});
        const neutral=createScale({type:'linear',domain:[0,1]},[0,1],[0,1]);
        return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot:built.plot,
          x:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}}),
          y:Object.freeze({mapping:neutral,spec:{type:'linear' as const,domain:[0,1] as const}})})});
      }
      const heat=spec.layers.some(m=>m.type==='heatmap'||m.type==='matrix');
      if(heat&&spec.layers.some(m=>m.type!=='heatmap'&&m.type!=='matrix'))throw new TypeError('Heatmap/matrix layers cannot yet mix with unrelated Cartesian marks');
      if(heat&&spec.axes&&Object.values(spec.axes).some(a=>a?.scale.type!=='band'))throw new TypeError('Heatmap axes must use band scales');
      const basePlot=createLayout(spec as ChartSpec<Row>,config.size,config.measureText,theme);
      const ridgeLabels=spec.layers.some(m=>m.type==='ridgeline');
      let heatLabelWidth=0;
      if(heat||ridgeLabels){
        const font=`${theme.fontSize}px ${theme.fontFamily}`;
        for(const mark of spec.layers){
          if(mark.type!=='heatmap'&&mark.type!=='matrix'&&mark.type!=='ridgeline')continue;
          const domain=mark.type==='ridgeline'?statisticalDomains(mark,store.get(mark.dataId??'main')).y.map(String):heatmapDomains(mark,store.get(mark.dataId??'main')).y;
          for(const label of domain)heatLabelWidth=Math.max(heatLabelWidth,config.measureText(label,font).width);
        }
        if(spec.axes?.y?.scale.type==='band'&&spec.axes.y.scale.domain)
          for(const label of spec.axes.y.scale.domain)heatLabelWidth=Math.max(heatLabelWidth,config.measureText(label,font).width);
      }
      const left=heat||ridgeLabels?Math.min(config.size.width,Math.max(basePlot.x,Math.ceil(heatLabelWidth)+24)):basePlot.x;
      const plot=heat||ridgeLabels?{...basePlot,x:left,y:basePlot.y+(heat?19:0),width:Math.max(0,basePlot.width-(left-basePlot.x)),height:Math.max(0,basePlot.height-(heat?19:0))}:basePlot;
      const barOrientations=new Set(spec.layers.filter(m=>isAdvancedBar(m.type)).map(m=>makeBarLayout(m as import('../bars/layout.js').AdvancedBarMark,store.get(m.dataId??'main')).orientation));
      if(barOrientations.size>1||barOrientations.has('horizontal')&&spec.layers.some(m=>!isAdvancedBar(m.type)))throw new TypeError('Horizontal bars cannot mix with vertical or other Cartesian layers');
      const horizontal=barOrientations.has('horizontal');
      if(barOrientations.size){
        const category=horizontal?spec.axes?.y?.scale:spec.axes?.x?.scale;
        const measure=horizontal?spec.axes?.x?.scale:spec.axes?.y?.scale;
        if(category&&category.type!=='band')throw new TypeError('Advanced bars require a band category axis');
        if(measure&&measure.type!=='linear'&&measure.type!=='symlog')throw new TypeError('Advanced bars require a linear or symlog numeric axis');
      }
      const axes=spec.axes;
      const secondaryMarks=spec.layers.filter(m=>m.yAxis==='right');
      if(axes?.yRight&&!secondaryMarks.length)throw new TypeError('yRight axis requires at least one right-bound layer');
      if(secondaryMarks.length===spec.layers.length)throw new TypeError('Secondary Y axis requires at least one left-bound layer');
      if(secondaryMarks.length && spec.layers.some(m=>isAdvancedBar(m.type)||m.type==='stacked-area'||m.type==='heatmap'||m.type==='matrix'||isStatisticalMark(m.type)))
        throw new TypeError('Secondary Y axis cannot mix with specialized Cartesian layouts');
      if(secondaryMarks.length&&axes?.yRight?.scale.type==='band')throw new TypeError('Secondary Y axis must be continuous');
      const xv=collect(spec as ChartSpec<Row>,store,'x'),yv=collect(spec as ChartSpec<Row>,store,'y');
      const rightValues=secondaryMarks.length?collect(spec as ChartSpec<Row>,store,'y','right'):[];
      const violin=spec.layers.some(m=>m.type==='violin'||m.type==='beeswarm');
      const ridge=spec.layers.some(m=>m.type==='ridgeline');
      if(violin&&spec.layers.some(m=>!['violin','beeswarm','boxplot','errorbar'].includes(m.type)))throw new TypeError('Violin/beeswarm require compatible categorical x layers');
      if(ridge&&spec.layers.some(m=>m.type!=='ridgeline'))throw new TypeError('Ridgeline currently requires its own category axis');
      if(violin&&axes?.x&&axes.x.scale.type!=='band'||ridge&&axes?.y&&axes.y.scale.type!=='band')throw new TypeError('Statistical categorical axis must use band scale');
      let xspec=axes?.x?.scale??(heat?{type:'band' as const,padding:0}:horizontal?{type:'linear' as const}:violin?{type:'band' as const}:defaultScale('x',xv)),yspec=axes?.y?.scale??(heat?{type:'band' as const,padding:0}:horizontal?{type:'band' as const}:ridge?{type:'band' as const}:defaultScale('y',yv));
      // Advanced bar categories always use a categorical coordinate axis, even when IDs are numbers.
      if(barOrientations.size&&!horizontal&&!axes?.x?.scale)xspec={type:'band'};
      // Bar/area zero baselines must be visible unless the user explicitly supplied a domain.
      if (!('domain' in yspec && yspec.domain) && spec.layers.some(m=>m.yAxis!=='right'&&(m.type==='bar'||m.type==='area'||m.type==='stacked-area'||isAdvancedBar(m.type))) && yspec.type==='linear'&&!horizontal) yv.push(0);
      if(secondaryMarks.some(m=>m.type==='area')&&!(axes?.yRight?.scale && 'domain' in axes.yRight.scale && axes.yRight.scale.domain))rightValues.push(0);
      if(horizontal&&xspec.type==='linear'&&!('domain'in xspec&&xspec.domain))xv.push(0);
      // Keep variable-size and custom scatter glyphs inside automatically inferred domains.
      // Respect explicit domains: users may intentionally clip oversized glyphs.
      const glyphRadius=Math.max(0,...spec.layers.map(m=>m.type==='bubble'?(m.maxRadius??24):m.type==='scatter'?(m.radius??3.5):0));
      const axisPad=(length:number)=>glyphRadius?Math.min(.35,glyphRadius/Math.max(1,length-2*glyphRadius)+.012):0;
      const xPad=Math.max(.025,axisPad(plot.width));
      const yPad=Math.max(.075,axisPad(plot.height));
      xspec=displayScale(xspec,xv,horizontal?0:xPad,horizontal?0.06:xPad);
      const keepZeroFloor=!horizontal&&spec.layers.some(m=>m.yAxis!=='right'&&(m.type==='bar'||m.type==='area'||m.type==='stacked-area'||isAdvancedBar(m.type)))&&!yv.some(v=>typeof v==='number'&&v<0);
      yspec=displayScale(yspec,yv,keepZeroFloor?0:yPad,yPad);
      const rightInitial=axes?.yRight?.scale??{type:'linear' as const};
      if(secondaryMarks.length && (rightInitial.type==='band'||rightInitial.type.startsWith('plugin:')))throw new TypeError('Secondary Y axis requires a built-in continuous scale');
      const rightSpec=secondaryMarks.length?displayScale(rightInitial,rightValues,secondaryMarks.some(m=>m.type==='area')&&rightValues.every(v=>typeof v!=='number'||v>=0)?0:yPad,yPad):undefined;
      const x=scaleFor(xspec,xv,[plot.x,plot.x+plot.width],plugins);
      const y=scaleFor(yspec,yv,horizontal||heat?[plot.y,plot.y+plot.height]:[plot.y+plot.height,plot.y],plugins);
      const yRight=rightSpec?scaleFor(rightSpec,rightValues,[plot.y+plot.height,plot.y],plugins):undefined;
      const nodes:SceneNode[]=[{kind:'rect',id:'surface',rect:{x:0,y:0,width:config.size.width,height:config.size.height},fill:theme.surface},{kind:'rect',id:'plot:surface',rect:plot,fill:theme.plotSurface},...axesNodes(plot,theme,spec as ChartSpec<Row>,xspec,yspec,xv,yv,x,y,config.measureText,yRight&&rightSpec?{mapping:yRight,spec:rightSpec,values:rightValues}:undefined),...legendNodes(spec as ChartSpec<Row>,plot,theme,config.measureText,config.size)];
      const markNodes:SceneNode[]=[];
      const pick=new Map<string,JsonValue>();
      for(let layerIndex=0;layerIndex<spec.layers.length;layerIndex++) {
        const mark=spec.layers[layerIndex]!;
        const view:DataView=store.get(mark.dataId??'main');
        let built:readonly SceneNode[];
        if(mark.type.startsWith('plugin:')) {
          const extension=plugins.marks.get(mark.type);
          if(!extension)throw new Error(`Unregistered mark: ${mark.type}`);
          plugins.checkOptions(extension,'options' in mark ? mark.options : undefined,mark.type);
          built=extension.factory(Object.freeze({mark:mark as MarkSpec<Row>,data:view,plot,xScale:x,yScale:mark.yAxis==='right'?yRight!:y,theme}));
        }else if(mark.type==='heatmap'||mark.type==='matrix'){
          const domain=heatmapDomains(mark,view);
          const xDomain=xspec.type==='band'&&xspec.domain?xspec.domain:domain.x;
          const yDomain=yspec.type==='band'&&yspec.domain?yspec.domain:domain.y;
          built=heatmapNodes(mark,view,plot,x,y,theme,xDomain,yDomain);
        }else if(isStatisticalMark(mark.type))built=statisticalNodes(mark as import('../statistics/geometry.js').StatisticalMark,view,plot,x,y,theme,layerIndex);
        else if(mark.type==='stacked-area')built=stackedAreaNodes(mark,stackedAreaRows(mark,view),plot,x,y,theme,layerIndex);
        else if(isAdvancedBar(mark.type))built=barNodes(mark as import('../bars/layout.js').AdvancedBarMark,makeBarLayout(mark as import('../bars/layout.js').AdvancedBarMark,view),plot,x,y,theme,layerIndex);
        else built=buildMark(mark as MarkSpec<Row>,view,plot,x,mark.yAxis==='right'?yRight!:y,theme,layerIndex);
        if(mark.type==='heatmap'||mark.type==='matrix'){
          markNodes.push(...built.filter(n=>n.kind==='cell-batch'));
          nodes.push(...built.filter(n=>n.kind!=='cell-batch'));
        }else markNodes.push(...built);
        pick.set(mark.id,{dataId:mark.dataId??'main',length:view.length});
      }
      nodes.push({kind:'group',id:'plot:marks',clip:plot,children:markNodes});
      revision++;
      const frame=sceneFrame(revision,config.size,nodes,pick);
      const snapshot=Object.freeze({revision,spec:cloneFrozenJson(spec) as ChartSpec<Row>,dataRevision:sourceStore.revision,viewport:plot});
      return Object.freeze({frame,snapshot,views:visibleViews,coordinates:Object.freeze({plot,x:Object.freeze({mapping:x,spec:xspec}),y:Object.freeze({mapping:y,spec:yspec}),...(yRight&&rightSpec?{yRight:Object.freeze({mapping:yRight,spec:rightSpec})}:{})})});
  };
  return {
    createInteractionControllers(spec:ChartSpec,context:InteractionContext):readonly InteractionController[]{
      if(disposed)throw new Error('GrapheoxEngine was disposed');
      const controllers:InteractionController[]=[];
      try{
        for(const request of spec.pluginInteractions??[]){
          const extension=plugins.interactions.get(request.type);
          if(!extension)throw new Error(`Unregistered interaction: ${request.type}`);
          plugins.checkOptions(extension,request.options,request.type);
          const controller=extension.factory(context);
          if(!controller||typeof controller.dispose!=='function')throw new TypeError(`Invalid interaction controller: ${request.type}`);
          controllers.push(controller);
        }
        return controllers;
      }catch(error){for(const c of controllers.reverse())try{c.dispose();}catch{/* preserve original */}throw error;}
    },
    compile<T extends object>(spec:ChartSpec<T>,data:Readonly<Record<string,DataInput<T>>>,config:CompileOptions):ChartModel{
      if(disposed)throw new Error('GrapheoxEngine was disposed');
      baseStore.replace(data);return decorateAnnotations(spec,compileCurrent(spec,config),config,plugins);
    },
    compileViews<T extends object>(spec:ChartSpec<T>,views:Readonly<Record<string,DataView>>,config:CompileOptions):ChartModel{
      if(disposed)throw new Error('GrapheoxEngine was disposed');
      baseStore.replaceViews(views);return decorateAnnotations(spec,compileCurrent(spec,config),config,plugins);
    },
    dispose():void {if(disposed)return;disposed=true;baseStore.clear();plugins.dispose();},
  };
}

function cloneFrozenJson<T>(value:T):T {
  // M1 chart specs are JSON-safe and must not alias mutable consumer objects.
  const copy:unknown=JSON.parse(JSON.stringify(value));
  const freeze=(v:unknown):void=>{if(!v||typeof v!=='object')return;for(const child of Object.values(v))freeze(child);Object.freeze(v);};
  freeze(copy);return copy as T;
}

/** Overlay annotations only after the main scene has been compiled; also supports screen-space
 * labels in polar and structure layouts without duplicating the chart renderer. */
function decorateAnnotations<T extends object>(spec:ChartSpec<T>,model:ChartModel,config:CompileOptions,plugins:EnginePlugins):ChartModel {
  if(!spec.annotations?.length)return model;
  const special=spec.layers.some(m=>['pie','donut','radar','polar-area','radial-bar','radial-area','radial-faceted-bar','treemap','tree','sankey','timeline','candlestick','ohlc','volume'].includes(m.type));
  if(special&&spec.annotations.some(a=>a.type==='reference-line'||('at'in a&&a.at.space==='data')||('from'in a&&(a.from.space==='data'||a.to.space==='data'))))
    throw new TypeError('This chart family supports screen-space annotations only');
  const theme=config.themeOverride??plugins.themes.get(spec.theme??'')??builtInThemes[spec.theme??'light'];
  if(!theme)throw new Error('Unknown theme for annotations');
  const nodes=annotationNodes(spec.annotations,model.coordinates,theme,config.measureText,model.frame.size,model.frame.nodes);
  const frame=sceneFrame(model.frame.revision,model.frame.size,[...model.frame.nodes,...nodes],model.frame.pickMetadata);
  return Object.freeze({...model,frame});
}

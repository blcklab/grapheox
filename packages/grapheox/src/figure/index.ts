/** Publication-ready small-multiple SVG figures, composed from ordinary Grapheox chart scenes.
 * Panels may share explicit numeric domains; each panel still owns its scene and interactions.
 */
import type {ChartModel,ChartSpec,CompileOptions,DataInput,Row,ScaleSpec,TextMeasurer} from '../core/types.js';
import {createEngine} from '../core/engine.js';
import {renderSvgToString} from '../renderers/svg.js';
import {sceneFrame} from '../scene/scene.js';
import {publicationLegendNodes,legendRows,validateLegend} from '../scientific/legends.js';
import type {PublicationLegend} from '../scientific/legends.js';
import {light} from '../themes/index.js';
import {getPublicationPreset} from './presets.js';
import type {PublicationPresetName} from './presets.js';
export {getPublicationPreset,publicationPresetNames} from './presets.js';
export {inspectPublicationSvg,assertPublicationSvg} from './quality.js';
export type {PublicationSvgInspection} from './quality.js';
export type {PublicationPresetName,PublicationPreset} from './presets.js';
export interface FigurePanel<T extends object = Row> {
  readonly spec:ChartSpec<T>;
  readonly data:DataInput<T>|Readonly<Record<string,DataInput<T>>>;
  readonly title?:string;
  readonly subtitle?:string;
  /** Optional publication panel ID such as 'A', 'B' or '(c)'. */
  readonly panelLabel?:string;
  /** Domain grouping. Panels with the same ID share axes when enabled (default 'all'). */
  readonly domainGroup?:string;
}
export interface FigureOptions {
  /** Optional print-friendly dimensions and fonts; explicit options override dimensions. */
  readonly preset?:PublicationPresetName;
  readonly columns?:number;
  readonly panelWidth?:number;
  readonly panelHeight?:number;
  readonly gap?:number;
  readonly title?:string;
  readonly description?:string;
  /** Shared publication legend positioned above or below the panel grid. */
  readonly legend?:PublicationLegend;
  /** Share exact numeric X/Y domains across comparable panels; categorical domains remain independent. */
  readonly sharedDomains?:Readonly<{x?:boolean;y?:boolean;yRight?:boolean}>;
}
const escapeXml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const numeric=(value:number,min:number,max:number,name:string):number=>{
  if(!Number.isFinite(value)||value<min||value>max)throw new RangeError(`${name} must be finite in [${min},${max}]`);
  return value;
};
const measure:TextMeasurer=(text,font)=>({width:text.length*(Number.parseFloat(font)||12)*.55,ascent:10,descent:3});
/** Compose up to 40 SVG panels, optionally aligning numeric domains across comparable panels.
 * Rendered entirely in Node; title text is XML-escaped and safe for untrusted labels.
 */
export function composeSvgFigure<T extends object = Row>(panels:readonly FigurePanel<T>[],opts:FigureOptions={}):string{
  if(!panels.length||panels.length>40)throw new RangeError('Figure requires 1–40 panels');
  const preset=opts.preset===undefined?undefined:getPublicationPreset(opts.preset);
  const cols=numeric(opts.columns??preset?.columns??Math.min(panels.length,3),1,8,'columns');
  if(!Number.isSafeInteger(cols))throw new RangeError('columns must be an integer');
  const panelWidth=numeric(opts.panelWidth??preset?.panelWidth??490,220,1800,'panelWidth');
  const panelHeight=numeric(opts.panelHeight??preset?.panelHeight??355,180,1300,'panelHeight');
  const gap=numeric(opts.gap??preset?.gap??22,0,120,'gap');
  const rows=Math.ceil(panels.length/cols);
  validateLegend(opts.legend);
  const legendHeight=opts.legend?14+(opts.legend.title?24:0)+legendRows(opts.legend)*24+8:0;
  const legendTop=opts.legend?.position==='top'?legendHeight:0;
  const heading=(opts.title?42:0)+legendTop;
  const totalWidth=cols*panelWidth+(cols+1)*gap;
  const totalHeight=heading+rows*(panelHeight+42)+(rows+1)*gap+(opts.legend&&opts.legend.position!=='top'?legendHeight:0);
  const svgParts:string[]=[];
  type AxisName='x'|'y'|'yRight';
  type ScaleInfo=Readonly<{spec:ScaleSpec;mapping:ChartModel['coordinates']['x']['mapping']}>;
  type DomainRecord={lo:number;hi:number;type:string;unit:string|undefined};
  const shared=new Map<string,DomainRecord>();
  const models:ChartModel[]=[];
  const dataSets:Readonly<Record<string,DataInput<T>>>[]=[];
  const config:CompileOptions={size:{width:panelWidth,height:panelHeight,dpr:1},measureText:measure,...(preset?{themeOverride:preset.theme}:{})};
  const toData=(input:FigurePanel<T>['data']):Readonly<Record<string,DataInput<T>>>=>
    Array.isArray(input)||input&&typeof input==='object'&&'kind' in input?{main:input as DataInput<T>}:input as Readonly<Record<string,DataInput<T>>>;
  const key=(panel:FigurePanel<T>,axis:AxisName)=>`${axis}:${panel.domainGroup??'all'}`;
  const readDomain=(model:ChartModel,axis:AxisName):Readonly<{low:number;high:number;spec:ScaleSpec}>|null=>{
    const c=model.coordinates,info=c[axis] as ScaleInfo|undefined;
    if(!info)return null;
    if(!['linear','log','symlog','time'].includes(info.spec.type))return null;
    const a=info.mapping.invert?.(axis==='x'?c.plot.x:c.plot.y+c.plot.height);
    const b=info.mapping.invert?.(axis==='x'?c.plot.x+c.plot.width:c.plot.y);
    if(typeof a!=='number'||typeof b!=='number'||![a,b].every(Number.isFinite))return null;
    return {low:Math.min(a,b),high:Math.max(a,b),spec:info.spec};
  };
  // First pass: compile each independent chart; derive actual displayed numeric domains.
  for(const panel of panels){
    if(panel.domainGroup!==undefined&&(!panel.domainGroup.trim()||panel.domainGroup.length>128))throw new TypeError('domainGroup must be a nonempty ID of at most 128 characters');
    const data=toData(panel.data),engine=createEngine();
    try{models.push(engine.compile(panel.spec,data,config));dataSets.push(data);}
    finally{engine.dispose();}
  }
  for(const [i,panel] of panels.entries())for(const axis of ['x','y','yRight'] as const){
    if(!opts.sharedDomains?.[axis])continue;
    const model=models[i]!,domain=readDomain(model,axis);
    if(!domain)throw new TypeError(`Shared ${axis} axis requires a continuous numeric scale in every participating panel`);
    const groupKey=key(panel,axis),unit=panel.spec.axes?.[axis]?.unit;
    const prior=shared.get(groupKey);
    if(prior){
      if(prior.type!==domain.spec.type||prior.unit!==unit)throw new TypeError(`Shared ${axis} axis requires matching scale types and units in group ${panel.domainGroup??'all'}`);
      prior.lo=Math.min(prior.lo,domain.low);prior.hi=Math.max(prior.hi,domain.high);
    }else shared.set(groupKey,{lo:domain.low,hi:domain.high,type:domain.spec.type,unit});
  }
  for(const [i,panel] of panels.entries()){
    const group=panel.domainGroup??'all';
    const axes:{-readonly [K in keyof NonNullable<ChartSpec['axes']>]?:NonNullable<ChartSpec['axes']>[K]}={...panel.spec.axes};
    let modified=false;
    for(const axis of ['x','y','yRight'] as const){
      if(!opts.sharedDomains?.[axis])continue;
      const value=shared.get(`${axis}:${group}`);
      const model=models[i]!,domain=readDomain(model,axis);
      if(!value||!domain)continue;
      axes[axis]={...panel.spec.axes?.[axis],scale:{...domain.spec,domain:[value.lo,value.hi]} as ScaleSpec};
      modified=true;
    }
    let model=models[i]!;
    if(modified){
      const engine=createEngine();
      try{model=engine.compile({...panel.spec,axes},dataSets[i]!,config);}
      finally{engine.dispose();}
    }
    const figureX=gap+(i%cols)*(panelWidth+gap),figureY=heading+gap+Math.floor(i/cols)*(panelHeight+42+gap);
    if(panel.panelLabel!==undefined&&(typeof panel.panelLabel!=='string'||panel.panelLabel.length>32))throw new TypeError('panelLabel must be at most 32 characters');
    if(panel.panelLabel)svgParts.push(`<text x="${figureX}" y="${figureY+17}" font-size="14" font-weight="700" fill="${preset?.theme.foreground??'#111827'}">${escapeXml(panel.panelLabel)}</text>`);
    if(panel.title)svgParts.push(`<text x="${figureX+(panel.panelLabel?28:0)}" y="${figureY+17}" font-size="14" font-weight="600" fill="${preset?.theme.foreground??'#334155'}">${escapeXml(panel.title)}</text>`);
    if(panel.subtitle)svgParts.push(`<text x="${figureX}" y="${figureY+32}" font-size="11" fill="${preset?.theme.mutedForeground??'#64748b'}">${escapeXml(panel.subtitle)}</text>`);
    const nested=renderSvgToString(model.frame,{idPrefix:`figure-panel-${i}`,ariaLabel:panel.title??`Figure panel ${i+1}`});
    const positioned=nested.replace('<svg ',`<svg x="${figureX}" y="${figureY+40}" data-grapheox-panel="${i}" `);
    svgParts.push(positioned);
  }
  if(opts.legend){
    const width=totalWidth-gap*2;
    const y=opts.legend.position==='top'?(opts.title?42:0):totalHeight-legendHeight;
    const nodes=publicationLegendNodes(opts.legend,{x:0,y:0,width,height:legendHeight},preset?.theme??light,measure,'figure:publication-legend');
    const nested=renderSvgToString(sceneFrame(1,{width,height:legendHeight,dpr:1},nodes),{idPrefix:'figure-shared-legend',ariaLabel:opts.legend.title??'Figure legend'});
    svgParts.push(nested.replace('<svg ',`<svg x="${gap}" y="${y}" `));
  }
  const aria=escapeXml(opts.description??opts.title??'Grapheox scientific figure');
  const header=opts.title?`<text x="${gap}" y="31" font-size="19" font-weight="600" fill="${preset?.theme.foreground??'#111827'}">${escapeXml(opts.title)}</text>`:'';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${totalWidth}" height="${totalHeight}" role="img" aria-label="${aria}"><rect width="${totalWidth}" height="${totalHeight}" fill="${preset?.background??'#ffffff'}"/>${header}${svgParts.join('')}</svg>`;
}

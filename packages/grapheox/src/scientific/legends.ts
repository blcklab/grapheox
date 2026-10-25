/** Publication legend layout shared by Cartesian scenes and composed SVG figures. */
import type {Rect,SceneNode,TextMeasurer,ThemeTokens} from '../core/types.js';
export type LegendSymbol='line'|'square'|'circle'|'diamond'|'triangle';
export type LegendEntry=Readonly<{label:string;color:string;symbol?:LegendSymbol;group?:string}>;
export type PublicationLegend=Readonly<{
  items:readonly LegendEntry[];
  title?:string;
  position?:'top'|'bottom';
  columns?:number;
  boxed?:boolean;
}>;
const safeColor=(v:string):boolean=>/^(#[a-f\d]{3,8}|[a-zA-Z]{2,24}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.%\s,+-]+\))$/i.test(v);
export function validateLegend(legend:PublicationLegend|undefined):void{
  if(!legend)return;
  if(!Array.isArray(legend.items)||legend.items.length>48)throw new RangeError('Legend supports up to 48 entries');
  if(legend.title!==undefined&&(typeof legend.title!=='string'||legend.title.length>160))throw new TypeError('Legend title is too long');
  if(legend.position!==undefined&&!['top','bottom'].includes(legend.position))throw new TypeError('Legend position must be top or bottom');
  if(legend.boxed!==undefined&&typeof legend.boxed!=='boolean')throw new TypeError('Legend boxed must be a boolean');
  if(legend.columns!==undefined&&(!Number.isInteger(legend.columns)||legend.columns<1||legend.columns>8))throw new RangeError('Legend columns must be 1–8');
  for(const item of legend.items){
    if(!item||typeof item.label!=='string'||item.label.length>120||typeof item.color!=='string'||!safeColor(item.color))throw new TypeError('Invalid legend item');
    if(item.symbol!==undefined&&!['line','square','circle','diamond','triangle'].includes(item.symbol))throw new TypeError('Invalid legend symbol');
    if(item.group!==undefined&&(typeof item.group!=='string'||item.group.length>80))throw new TypeError('Invalid legend group');
  }
}
export function legendRows(legend:PublicationLegend):number{return Math.ceil(legend.items.length/(legend.columns??Math.min(3,Math.max(1,legend.items.length))))}
export function publicationLegendNodes(legend:PublicationLegend,area:Rect,theme:ThemeTokens,measure:TextMeasurer,prefix='publication:legend'):SceneNode[]{
  validateLegend(legend);
  const cols=legend.columns??Math.min(3,Math.max(1,legend.items.length)),rows=legendRows(legend);
  const lineHeight=theme.fontSize+11,header=legend.title?lineHeight:0;
  const height=14+header+rows*lineHeight;
  const top=legend.position==='bottom'?area.y+area.height-height-2:area.y+2;
  const nodes:SceneNode[]=[];
  if(legend.boxed)nodes.push({kind:'rect',id:`${prefix}:frame`,rect:{x:area.x+1,y:top,width:Math.max(0,area.width-2),height:Math.min(area.height,height)},fill:theme.surface,stroke:theme.grid});
  if(legend.title)nodes.push({kind:'text',id:`${prefix}:title`,at:{x:area.x+10,y:top+lineHeight-4},value:legend.title,fontToken:`${theme.fontSize}px ${theme.fontFamily}`,fill:theme.foreground});
  const w=area.width/cols,fontsize=theme.fontSize,font=`${fontsize}px ${theme.fontFamily}`;
  for(let i=0;i<legend.items.length;i++){
    const item=legend.items[i]!,col=i%cols,row=Math.floor(i/cols),x=area.x+10+w*col,y=top+header+lineHeight*(row+1)-4;
    const color=item.color,id=`${prefix}:item:${i}`;
    if(item.symbol==='line')nodes.push({kind:'path',id:`${id}:symbol`,d:`M${x},${y-4} L${x+15},${y-4}`,stroke:color,strokeWidth:2});
    else if(item.symbol==='circle'||item.symbol==='diamond'||item.symbol==='triangle')nodes.push({kind:'point-batch',id:`${id}:symbol`,xy:new Float32Array([x+7,y-4]),radius:5,symbol:item.symbol,fill:color});
    else nodes.push({kind:'rect',id:`${id}:symbol`,rect:{x,y:y-10,width:13,height:10},fill:color});
    const displayed=item.group?`${item.group}: ${item.label}`:item.label;
    const maxWidth=Math.max(0,w-34);
    let text=displayed;
    while(text.length>1&&measure(text,font).width>maxWidth)text=text.slice(0,-1);
    if(text!==displayed)text=text.length>2?text.slice(0,-1)+'…':'…';
    nodes.push({kind:'text',id:`${id}:label`,at:{x:x+20,y},value:text,fontToken:font,fill:theme.foreground,anchor:'start'});
  }
  return nodes;
}

/** Pure zoom/pan mathematics shared across renderers; pixel space is authoritative. */
import type {Rect,ScaleMapping,ScaleSpec,Vec2} from '../core/types.js';
export type AxisSelection='x'|'y'|'both';
export type NumericDomain=readonly [number,number];
export type ViewDomains=Readonly<{x?:NumericDomain;y?:NumericDomain;yRight?:NumericDomain}>;
export interface ChartCoordinates {
  readonly plot:Rect;
  readonly x: Readonly<{mapping:ScaleMapping;spec:ScaleSpec}>;
  readonly y: Readonly<{mapping:ScaleMapping;spec:ScaleSpec}>;
  readonly yRight?: Readonly<{mapping:ScaleMapping;spec:ScaleSpec}>;
}
export function inPlot(point:Vec2,plot:Rect):boolean{
  return point.x>=plot.x&&point.x<=plot.x+plot.width&&point.y>=plot.y&&point.y<=plot.y+plot.height;
}
export function screenToData(point:Vec2,coordinates:ChartCoordinates):Readonly<{x:number|string;y:number|string}>|null{
  const x=coordinates.x.mapping.invert?.(point.x),y=coordinates.y.mapping.invert?.(point.y);
  if(x===undefined||y===undefined||typeof x==='number'&&!Number.isFinite(x)||typeof y==='number'&&!Number.isFinite(y))return null;
  return {x,y};
}
export function dataToScreen(data:Readonly<{x:number|string;y:number|string}>,coordinates:ChartCoordinates):Vec2|null{
  const x=coordinates.x.mapping.map(data.x),y=coordinates.y.mapping.map(data.y);
  return Number.isFinite(x)&&Number.isFinite(y)?{x,y}:null;
}
const isContinuous=(spec:ScaleSpec):boolean=>['linear','log','symlog','time'].includes(spec.type);
function bounds(mapping:ScaleMapping,left:number,right:number):NumericDomain|null{
  const a=mapping.invert?.(left),b=mapping.invert?.(right);
  if(typeof a!=='number'||typeof b!=='number'||!Number.isFinite(a)||!Number.isFinite(b)||a===b)return null;
  const low=Math.min(a,b),high=Math.max(a,b);
  if(!(high>low))return null;
  return [low,high];
}
/** Zoom about pointer in pixel space, including log and symlog axes. */
export function zoomDomains(c:ChartCoordinates,at:Vec2,factor:number,axes:AxisSelection='both'):ViewDomains|null{
  if(!Number.isFinite(factor)||factor<=0)throw new RangeError('Zoom factor must be positive and finite');
  const p=c.plot,out:{x?:NumericDomain;y?:NumericDomain;yRight?:NumericDomain}={};
  if(axes!=='y'&&isContinuous(c.x.spec)){
    const domain=bounds(c.x.mapping,at.x+(p.x-at.x)/factor,at.x+(p.x+p.width-at.x)/factor);
    if(domain)out.x=domain;
  }
  if(axes!=='x'&&isContinuous(c.y.spec)){
    const domain=bounds(c.y.mapping,at.y+(p.y+p.height-at.y)/factor,at.y+(p.y-at.y)/factor);
    if(domain)out.y=domain;
  }
  if(axes!=='x'&&c.yRight&&isContinuous(c.yRight.spec)){
    const domain=bounds(c.yRight.mapping,at.y+(p.y+p.height-at.y)/factor,at.y+(p.y-at.y)/factor);
    if(domain)out.yRight=domain;
  }
  return out.x||out.y||out.yRight?out:null;
}
/** Drag right or down moves content with the pointer. */
export function panDomains(c:ChartCoordinates,dx:number,dy:number,axes:AxisSelection='both'):ViewDomains|null{
  if(!Number.isFinite(dx)||!Number.isFinite(dy))throw new RangeError('Pan displacement must be finite');
  const p=c.plot,out:{x?:NumericDomain;y?:NumericDomain;yRight?:NumericDomain}={};
  if(axes!=='y'&&isContinuous(c.x.spec)){
    const domain=bounds(c.x.mapping,p.x-dx,p.x+p.width-dx);if(domain)out.x=domain;
  }
  if(axes!=='x'&&isContinuous(c.y.spec)){
    const domain=bounds(c.y.mapping,p.y+p.height-dy,p.y-dy);if(domain)out.y=domain;
  }
  if(axes!=='x'&&c.yRight&&isContinuous(c.yRight.spec)){
    const domain=bounds(c.yRight.mapping,p.y+p.height-dy,p.y-dy);if(domain)out.yRight=domain;
  }
  return out.x||out.y||out.yRight?out:null;
}

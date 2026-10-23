/** Polar primitives shared by the headless engine, renderers and hit testing. Angles are radians,
 * 0 is 3 o'clock, positive rotates clockwise in screen coordinates. No DOM dependencies. */
import type {Vec2} from '../core/types.js';
export const TAU=Math.PI*2;
export interface PolarSector {
  readonly center:Vec2; readonly innerRadius:number; readonly outerRadius:number;
  readonly startAngle:number; readonly endAngle:number;
}
export function validateSector(s:PolarSector):void {
  if(![s.center.x,s.center.y,s.innerRadius,s.outerRadius,s.startAngle,s.endAngle].every(Number.isFinite) ||
    s.innerRadius<0 || s.outerRadius<=0 || s.innerRadius>=s.outerRadius ||
    Math.abs(s.endAngle-s.startAngle)>TAU+1e-9)throw new RangeError('Invalid polar sector geometry');
}
const coord=(center:Vec2,r:number,a:number):Vec2=>({x:center.x+Math.cos(a)*r,y:center.y+Math.sin(a)*r});
const fmt=(n:number)=>String(Math.round(n*1e5)/1e5);
const point=(p:Vec2)=>`${fmt(p.x)},${fmt(p.y)}`;
/** Full circles use two SVG arcs: a single A command cannot draw a complete circle. */
export function sectorPath(s:PolarSector):string {
  validateSector(s);
  const sweep=s.endAngle-s.startAngle;
  if(Math.abs(sweep)<1e-10)return '';
  const direction=sweep>0?1:0;
  const arc=(r:number,start:number,end:number,flag:number):string=>`A${fmt(r)},${fmt(r)} 0 ${Math.abs(end-start)>Math.PI+1e-9?1:0} ${flag} ${point(coord(s.center,r,end))}`;
  const half=Math.abs(sweep)>=TAU-1e-9;
  const mid=(s.startAngle+s.endAngle)/2;
  let d=`M${point(coord(s.center,s.outerRadius,s.startAngle))} `;
  if(half)d+=arc(s.outerRadius,s.startAngle,mid,direction)+' '+arc(s.outerRadius,mid,s.endAngle,direction);
  else d+=arc(s.outerRadius,s.startAngle,s.endAngle,direction);
  if(s.innerRadius>0){
    d+=` L${point(coord(s.center,s.innerRadius,s.endAngle))} `;
    if(half)d+=arc(s.innerRadius,s.endAngle,mid,1-direction)+' '+arc(s.innerRadius,mid,s.startAngle,1-direction);
    else d+=arc(s.innerRadius,s.endAngle,s.startAngle,1-direction);
  }else d+=` L${point(s.center)}`;
  return d+' Z';
}
/** Exact angular/radial picking, respecting donut holes, swept direction and slice gaps. */
export function containsSector(s:PolarSector,p:Vec2):boolean {
  const dx=p.x-s.center.x,dy=p.y-s.center.y,r2=dx*dx+dy*dy;
  if(r2<s.innerRadius*s.innerRadius || r2>s.outerRadius*s.outerRadius)return false;
  const sweep=s.endAngle-s.startAngle;
  if(Math.abs(sweep)<1e-10)return false;
  if(Math.abs(sweep)>=TAU-1e-9)return true;
  const angle=Math.atan2(dy,dx);
  const normalize=(n:number)=>((n%TAU)+TAU)%TAU;
  const travel=sweep>0?normalize(angle-s.startAngle):normalize(s.startAngle-angle);
  return travel<=Math.abs(sweep)+1e-12;
}

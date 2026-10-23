/** Consistent filled marker silhouettes for both SVG and Canvas. Coordinates relative to center. */
import type {ScatterSymbol} from '../core/types.js';
export function markerVertices(symbol:Exclude<ScatterSymbol,'circle'>,radius:number):readonly (readonly [number,number])[]{
  const r=radius;
  if(symbol==='square')return [[-r,-r],[r,-r],[r,r],[-r,r]];
  if(symbol==='diamond')return [[0,-r],[r,0],[0,r],[-r,0]];
  if(symbol==='triangle')return [[0,-r],[-r*.866,r*.5],[r*.866,r*.5]];
  const t=r*.34;
  return [[-t,-r],[t,-r],[t,-t],[r,-t],[r,t],[t,t],[t,r],[-t,r],[-t,t],[-r,t],[-r,-t],[-t,-t]];
}

/** Scientific Pearson correlation matrix with pairwise-complete observations. */
import type {Scalar} from '../core/types.js';
export type MatrixCell=Readonly<{x:string;y:string;value:number|null;n:number}>;
export function correlationMatrix<T extends object>(rows:readonly T[],fields:readonly (Extract<keyof T,string>)[]):readonly MatrixCell[]{
  if(!fields.length||fields.length>64||new Set(fields).size!==fields.length)throw new RangeError('Provide 1–64 unique numeric fields');
  const out:MatrixCell[]=[];
  for(const y of fields)for(const x of fields){
    // Stable centered two-pass computation reduces cancellation on large offsets.
    const pairs:[number,number][]=[];
    for(const row of rows){
      const a=(row as Record<string,Scalar>)[x],b=(row as Record<string,Scalar>)[y];
      if(typeof a==='number'&&Number.isFinite(a)&&typeof b==='number'&&Number.isFinite(b))pairs.push([a,b]);
    }
    const n=pairs.length;
    if(n<2){out.push({x,y,value:null,n});continue;}
    const mx=pairs.reduce((a,p)=>a+p[0],0)/n,my=pairs.reduce((a,p)=>a+p[1],0)/n;
    let sxx=0,syy=0,sxy=0;
    for(const [a,b]of pairs){const dx=a-mx,dy=b-my;sxx+=dx*dx;syy+=dy*dy;sxy+=dx*dy;}
    const denom=Math.sqrt(sxx)*Math.sqrt(syy);
    const r=denom===0||!Number.isFinite(denom)?null:Math.max(-1,Math.min(1,sxy/denom));
    out.push(Object.freeze({x,y,value:r,n}));
  }
  return Object.freeze(out);
}

/** Power-law fit y = a*x^b via ordinary least squares in log-log space.
 * Appropriate only for strictly positive measurements with multiplicative error assumptions.
 */
export interface PowerLawFit {
  readonly coefficient:number;
  readonly exponent:number;
  readonly rSquaredLog:number;
  readonly rSquaredOriginal:number;
  readonly count:number;
  predict(x:number):number;
  sample(minX:number,maxX:number,steps?:number):readonly Readonly<{x:number;y:number}>[];
}
export function powerLawRegression(rows:readonly Readonly<{x:number;y:number}>[]):PowerLawFit {
  if(rows.length<3)throw new RangeError('Power-law fit requires at least three positive observations');
  for(const [i,row] of rows.entries())if(!Number.isFinite(row.x)||!Number.isFinite(row.y)||row.x<=0||row.y<=0)
    throw new RangeError(`Power-law observation ${i} requires finite positive x and y`);
  const lx=rows.map(r=>Math.log(r.x)),ly=rows.map(r=>Math.log(r.y));
  const mx=lx.reduce((a,b)=>a+b,0)/lx.length,my=ly.reduce((a,b)=>a+b,0)/ly.length;
  let cov=0,varx=0;for(let i=0;i<lx.length;i++){cov+=(lx[i]!-mx)*(ly[i]!-my);varx+=(lx[i]!-mx)**2;}
  if(varx<=0||!Number.isFinite(varx))throw new RangeError('Power-law x variance must be positive');
  const exponent=cov/varx,coefficient=Math.exp(my-exponent*mx);
  if(!Number.isFinite(coefficient)||coefficient<=0||!Number.isFinite(exponent))throw new RangeError('Power-law fit coefficients overflowed');
  const predict=(x:number):number=>{
    if(!Number.isFinite(x)||x<=0)throw new RangeError('Prediction x must be positive and finite');
    const y=coefficient*x**exponent;
    if(!Number.isFinite(y))throw new RangeError('Power-law prediction overflowed');
    return y;
  };
  const sst=ly.reduce((sum,y)=>sum+(y-my)**2,0);
  const ssr=lx.reduce((sum,x,i)=>sum+(ly[i]!-Math.log(predict(Math.exp(x))))**2,0);
  const meanOriginal=rows.reduce((sum,r)=>sum+r.y,0)/rows.length;
  const sstOriginal=rows.reduce((sum,r)=>sum+(r.y-meanOriginal)**2,0);
  const ssrOriginal=rows.reduce((sum,r)=>sum+(r.y-predict(r.x))**2,0);
  const rSquaredLog=sst===0?(ssr<1e-24?1:0):1-ssr/sst;
  const rSquaredOriginal=sstOriginal===0?(ssrOriginal<1e-24?1:0):1-ssrOriginal/sstOriginal;
  return Object.freeze({coefficient,exponent,count:rows.length,rSquaredLog,rSquaredOriginal,
    predict,
    sample(minX:number,maxX:number,steps=64){
      if(!Number.isFinite(minX)||!Number.isFinite(maxX)||minX<=0||maxX<minX)throw new RangeError('Invalid positive sample range');
      if(!Number.isSafeInteger(steps)||steps<2||steps>4096)throw new RangeError('steps must be an integer in [2,4096]');
      return Object.freeze(Array.from({length:steps},(_,i)=>Object.freeze({x:minX+(maxX-minX)*i/(steps-1),y:predict(minX+(maxX-minX)*i/(steps-1))})));
    }
  });
}

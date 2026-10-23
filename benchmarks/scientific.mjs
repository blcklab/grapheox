import {performance} from 'node:perf_hooks';
import {describe,histogram,linearRegression,quantile} from '../packages/grapheox/dist/scientific/index.js';
for(const n of [1000,10000,100000]){
  const data=Array.from({length:n},(_,i)=>Math.sin(i*.1)+i*.0001);
  const paired=data.map((y,x)=>({x,y}));
  const times={};
  for(const [name,fn] of Object.entries({describe:()=>describe(data),histogram:()=>histogram(data,{bins:100}),quantile:()=>quantile(data,.95),ols:()=>linearRegression(paired)})){
    const start=performance.now();fn();times[name]=Number((performance.now()-start).toFixed(2));
  }
  console.log(JSON.stringify({n,milliseconds:times}));
}

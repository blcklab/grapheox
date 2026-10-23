/** Pure and deterministic transformations of already prepared tabular data. */
import type {Row,Scalar} from '../core/types.js';
export function filterRows<T extends Row>(rows:readonly T[], predicate:(row:T,index:number)=>boolean):readonly T[]{return rows.filter(predicate);}
export function sortRows<T extends Row>(rows:readonly T[],field:string,direction:'asc'|'desc'='asc'):readonly T[]{
  return rows.map((row,index)=>({row,index})).sort((a,b)=>{
    const x=a.row[field],y=b.row[field];
    const order=x==null?y==null?0:1:y==null?-1:typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y));
    return (direction==='asc'?order:-order)||a.index-b.index;
  }).map(item=>item.row);
}
export function projectRows(rows:readonly Row[],fields:Readonly<Record<string,string>>):readonly Row[]{
  return rows.map(row=>Object.freeze(Object.fromEntries(Object.entries(fields).map(([to,from])=>[to,row[from]??null])) as Row));
}
export type AggregateOperation = 'sum'|'mean'|'count'|'min'|'max';
export function aggregateRows(rows:readonly Row[],groupBy:readonly string[],measures:Readonly<Record<string,Readonly<{field:string;op:AggregateOperation}>>>):readonly Row[]{
  const groups=new Map<string,{keys:Scalar[];rows:Row[]}>();
  for(const row of rows){const keys=groupBy.map(k=>row[k]??null);const id=JSON.stringify(keys);let group=groups.get(id);if(!group){group={keys,rows:[]};groups.set(id,group);}group.rows.push(row);}
  return Array.from(groups.values(),group=>{
    const record:Record<string,Scalar>=Object.create(null) as Record<string,Scalar>;
    groupBy.forEach((k,i)=>{record[k]=group.keys[i]??null;});
    for(const [name,spec] of Object.entries(measures)){
      if(spec.op==='count'){record[name]=group.rows.length;continue;}
      const values=group.rows.map(r=>r[spec.field]).filter((n):n is number=>typeof n==='number'&&Number.isFinite(n));
      record[name]=!values.length?null:spec.op==='sum'?values.reduce((a,b)=>a+b,0):spec.op==='mean'?values.reduce((a,b)=>a+b,0)/values.length:spec.op==='min'?values.reduce((a,b)=>Math.min(a,b),Infinity):values.reduce((a,b)=>Math.max(a,b),-Infinity);
    }
    return Object.freeze(record);
  });
}
export function joinRows(left:readonly Row[],right:readonly Row[],leftKey:string,rightKey:string,prefix='right_'):readonly Row[]{
  const lookup=new Map<Scalar,Row[]>();for(const row of right){const key=row[rightKey]??null;const matches=lookup.get(key)??[];matches.push(row);lookup.set(key,matches);}
  const result:Row[]=[];for(const row of left)for(const match of lookup.get(row[leftKey]??null)??[]){
    const combined:Record<string,Scalar>=Object.assign(Object.create(null) as Record<string,Scalar>,row);
    for(const [k,v] of Object.entries(match)){
      const target=ownKey(combined,k)?prefix+k:k;
      if(['__proto__','constructor','prototype'].includes(target))throw new TypeError(`Unsafe join output field: ${target}`);
      combined[target]=v;
    }
    result.push(Object.freeze(combined));
  }
  return result;
}
function ownKey(obj:object,key:string):boolean{return Object.prototype.hasOwnProperty.call(obj,key);}
export function unpivotRows(rows:readonly Row[],columns:readonly string[],keyField='variable',valueField='value'):readonly Row[]{
  const selected=new Set(columns);return rows.flatMap(row=>columns.map(key=>Object.freeze({...Object.fromEntries(Object.entries(row).filter(([name])=>!selected.has(name))),[keyField]:key,[valueField]:row[key]??null})));
}
export function pivotRows(rows:readonly Row[],indexField:string,columnField:string,valueField:string):readonly Row[]{
  const result=new Map<string,Record<string,Scalar>>();
  for(const row of rows){const index=row[indexField]??null,key=String(row[columnField]??'');
    if(!key||['__proto__','prototype','constructor',indexField].includes(key))throw new TypeError(`Unsafe pivot column: ${key}`);
    const id=JSON.stringify(index);let group=result.get(id);if(!group){group=Object.create(null) as Record<string,Scalar>;group[indexField]=index;result.set(id,group);}
    if(Object.prototype.hasOwnProperty.call(group,key))throw new TypeError(`Duplicate pivot cell: ${String(index)} / ${key}`);
    group[key]=row[valueField]??null;
  }
  return Array.from(result.values(),r=>Object.freeze(r));
}

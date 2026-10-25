/** Renderer-free tabular representation for assistive technology and data export. */
import type {ChartSpec,DataView,MarkSpec,Scalar} from '../core/types.js';

export interface TabularRow {readonly dataId:string;readonly index:number;readonly values:readonly Scalar[]}
export interface DataTableSnapshot {
  readonly columns:readonly string[];
  readonly rows:readonly TabularRow[];
  readonly totalRows:number;
  readonly truncated:boolean;
}

function relevantFields<T extends object>(mark:MarkSpec<T>):readonly string[]{
  if(mark.type==='treemap'||mark.type==='tree')return [mark.idField,mark.parent,...(mark.value?[mark.value]:[])];
  if(mark.type==='sankey')return [mark.source,mark.target,mark.value];
  if(mark.type==='timeline')return [mark.lane,mark.start,mark.end,...(mark.itemLabel?[mark.itemLabel]:[])];
  if(mark.type==='density'||mark.type==='ecdf'||mark.type==='qq')return [mark.value];
  if(mark.type==='violin'||mark.type==='beeswarm')return [mark.x,mark.y];
  if(mark.type==='ridgeline')return [mark.group,mark.value];
  if(mark.type==='pie'||mark.type==='donut'||mark.type==='radar'||mark.type==='polar-area'||mark.type==='radial-bar')return [mark.category,mark.value];
  if(mark.type==='radial-faceted-bar')return [mark.group,mark.category,...(mark.series?[mark.series]:[]),mark.value,...(mark.low?[mark.low]:[]),...(mark.high?[mark.high]:[])];
  if(mark.type==='radial-area')return [mark.angle,mark.value];
  if(mark.type==='heatmap'||mark.type==='matrix')return [mark.x,mark.y,mark.value];
  if(mark.type==='candlestick'||mark.type==='ohlc')return [mark.x,mark.open,mark.high,mark.low,mark.close];
  if(mark.type==='volume')return [mark.x,mark.volume,...(mark.open?[mark.open]:[]),...(mark.close?[mark.close]:[])];
  if(!('x' in mark))return [];
  if('series'in mark&&mark.series)return [mark.x,...mark.series];
  if(mark.type==='bubble')return [mark.x,mark.y,mark.size];
  const keys=['x','y','y0','y1','low','high','q1','median','q3','whiskerLow','whiskerHigh','total'] as const;
  return keys.flatMap(key=>key in mark?[String(mark[key as keyof typeof mark])]:[]);
}
/** Rows come from only datasets referenced by the chart; no incidental private columns are exposed. */
export function createDataTable<T extends object>(spec:ChartSpec<T>,views:Readonly<Record<string,DataView>>,maxRows=40,latest=true):DataTableSnapshot {
  if(!Number.isSafeInteger(maxRows)||maxRows<1||maxRows>1_000_000)throw new RangeError('maxRows must be from 1 to 1000000');
  const byId=new Map<string,Set<string>>();
  for(const mark of spec.layers){const id=mark.dataId??'main';const fields=byId.get(id)??new Set<string>();for(const field of relevantFields(mark))fields.add(field);byId.set(id,fields);}
  const columns=Array.from(new Set(Array.from(byId.values()).flatMap(set=>Array.from(set))));
  let totalRows=0;for(const id of byId.keys()){const view=views[id];if(view)totalRows+=view.length;}
  const rows:TabularRow[]=[];
  for(const [id] of byId){
    const view=views[id];if(!view)continue;
    const budget=Math.max(0,maxRows-rows.length);if(!budget)break;
    const start=latest?Math.max(0,view.length-budget):0;
    for(let i=start;i<view.length&&rows.length<maxRows;i++)rows.push(Object.freeze({dataId:id,index:i,values:columns.map(field=>view.get(i,field))}));
  }
  return Object.freeze({columns:Object.freeze(columns),rows:Object.freeze(rows),totalRows,truncated:rows.length<totalRows});
}
function csvCell(value:Scalar|string,guardFormula:boolean):string {
  let text=value===null?'':String(value);
  // Protect formula-capable spreadsheet tools from interpreting untrusted strings as commands.
  if(guardFormula&&typeof value==='string'&&/^[\s\x00-\x1f]*[=+\-@]/.test(text))text="'"+text;
  return '"'+text.replace(/"/g,'""')+'"';
}
/** CSV export with formula-injection guard. Applies to all referenced data fields. */
export function serializeDataTableCSV(table:DataTableSnapshot):string {
  const header=['dataId','rowIndex',...table.columns].map(k=>csvCell(k,true)).join(',');
  return [header,...table.rows.map(row=>[
    csvCell(row.dataId,true),csvCell(row.index,false),...row.values.map(v=>csvCell(v,true))
  ].join(','))].join('\r\n')+'\r\n';
}

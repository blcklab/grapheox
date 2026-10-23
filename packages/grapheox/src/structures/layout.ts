/** Pure, renderer-neutral hierarchical, flow, and temporal layout helpers. */
import type {DataView,Rect,SceneNode,ThemeTokens,TextMeasurer} from '../core/types.js';

export interface HierarchyRow {readonly id:string;readonly parent:string|null;readonly value:number;readonly rowIndex:number}
export interface HierarchyNode extends HierarchyRow {readonly children:readonly HierarchyNode[];readonly weight:number;readonly depth:number}
export interface Hierarchy {readonly roots:readonly HierarchyNode[];readonly nodes:readonly HierarchyNode[];readonly maxDepth:number}
const safeString=(s:unknown):string=>typeof s==='string'||typeof s==='number'&&Number.isFinite(s)?String(s):'';
export function buildHierarchy(view:DataView,fields:{id:string;parent:string;value?:string}):Hierarchy {
  if(view.length>5000)throw new RangeError('Hierarchy currently supports at most 5000 nodes');
  const entries=new Map<string,HierarchyRow>();
  for(let i=0;i<view.length;i++){
    const id=safeString(view.get(i,fields.id)).trim();if(!id)throw new TypeError(`Hierarchy row ${i} must have an id`);
    if(entries.has(id))throw new TypeError(`Duplicate hierarchy id: ${id}`);
    const p=view.get(i,fields.parent);const parent=p===null||p===''?null:safeString(p).trim();
    if(parent==='')throw new TypeError(`Invalid parent for ${id}`);
    const value=fields.value?view.getNumeric(i,fields.value):1;
    if(value===null||value<0)throw new RangeError(`Hierarchy ${id} needs a finite nonnegative value`);
    entries.set(id,{id,parent,value,rowIndex:i});
  }
  for(const e of entries.values())if(e.parent!==null&&!entries.has(e.parent))throw new Error(`Hierarchy parent not found: ${e.parent}`);
  const childMap=new Map<string,string[]>();for(const e of entries.values())if(e.parent!==null){const a=childMap.get(e.parent)??[];a.push(e.id);childMap.set(e.parent,a);}
  const visiting=new Set<string>(),visited=new Set<string>();const output:HierarchyNode[]=[];let maxDepth=0;
  function visit(id:string,depth:number):HierarchyNode {
    if(visiting.has(id))throw new Error('Hierarchy cycle detected');
    if(depth>128)throw new RangeError('Hierarchy depth exceeds 128');
    visiting.add(id);
    const e=entries.get(id)!;
    const children=(childMap.get(id)??[]).map(c=>visit(c,depth+1));
    visiting.delete(id);visited.add(id);
    const weight=children.length?children.reduce((s,c)=>s+c.weight,0):e.value;
    const result:{id:string;parent:string|null;value:number;rowIndex:number;children:readonly HierarchyNode[];weight:number;depth:number}={...e,children,weight,depth};
    maxDepth=Math.max(depth,maxDepth);output.push(result);return result;
  }
  const roots=[...entries.values()].filter(e=>e.parent===null).map(e=>visit(e.id,0));
  if(visited.size!==entries.size)throw new Error('Hierarchy cycle detected or nodes disconnected from roots');
  return {roots,nodes:output,maxDepth};
}
export interface FlowEdge {readonly source:string;readonly target:string;readonly value:number;readonly index:number}
export interface FlowNode {readonly id:string;readonly depth:number;readonly incoming:number;readonly outgoing:number;readonly value:number}
export interface FlowGraph {readonly nodes:readonly FlowNode[];readonly edges:readonly FlowEdge[];readonly levels:number}
export function buildFlow(view:DataView,source:string,target:string,value:string):FlowGraph {
  if(view.length>5000)throw new RangeError('Sankey supports at most 5000 edges');
  const edges:FlowEdge[]=[];const ids=new Set<string>();
  for(let i=0;i<view.length;i++){
    const s=safeString(view.get(i,source)).trim(),t=safeString(view.get(i,target)).trim(),v=view.getNumeric(i,value);
    if(!s||!t||s===t)throw new TypeError(`Invalid Sankey endpoints at row ${i}`);
    if(v===null||v<0)throw new RangeError(`Sankey flow at row ${i} must be finite and nonnegative`);
    if(v===0)continue;
    edges.push({source:s,target:t,value:v,index:i});ids.add(s);ids.add(t);
  }
  const incoming=new Map([...ids].map(id=>[id,0])),outgoing=new Map([...ids].map(id=>[id,0]));
  const adjacency=new Map([...ids].map(id=>[id,[] as string[]])),indegree=new Map([...ids].map(id=>[id,0]));
  for(const edge of edges){incoming.set(edge.target,incoming.get(edge.target)!+edge.value);outgoing.set(edge.source,outgoing.get(edge.source)!+edge.value);adjacency.get(edge.source)!.push(edge.target);indegree.set(edge.target,indegree.get(edge.target)!+1);}
  const queue=[...ids].filter(id=>indegree.get(id)===0),depth=new Map([...ids].map(id=>[id,0]));let count=0;
  for(let h=0;h<queue.length;h++){
    const id=queue[h]!;count++;
    for(const t of adjacency.get(id)!){depth.set(t,Math.max(depth.get(t)!,depth.get(id)!+1));indegree.set(t,indegree.get(t)!-1);if(indegree.get(t)===0)queue.push(t);}
  }
  if(count!==ids.size)throw new Error('Sankey directed cycle detected: cyclic flows need a dedicated cycle-aware layout');
  const nodes=[...ids].map(id=>({id,depth:depth.get(id)!,incoming:incoming.get(id)!,outgoing:outgoing.get(id)!,value:Math.max(incoming.get(id)!,outgoing.get(id)!)}));
  return {nodes,edges,levels:Math.max(0,...nodes.map(n=>n.depth))+1};
}
export interface TimelineItem {readonly lane:string;readonly start:number;readonly end:number;readonly label:string;readonly rowIndex:number}
export function timelineItems(view:DataView,fields:{lane:string;start:string;end:string;label?:string}):readonly TimelineItem[]{
  if(view.length>20000)throw new RangeError('Timeline supports at most 20000 events');
  const items:TimelineItem[]=[];
  for(let i=0;i<view.length;i++){
    const lane=safeString(view.get(i,fields.lane)).trim(),start=view.getNumeric(i,fields.start),end=view.getNumeric(i,fields.end);
    if(!lane||start===null||end===null||end<start)throw new TypeError(`Invalid timeline interval at row ${i}`);
    items.push({lane,start,end,label:fields.label?safeString(view.get(i,fields.label)):lane,rowIndex:i});
  }
  return items;
}
const text=(id:string,value:string,x:number,y:number,theme:ThemeTokens,anchor:'start'|'middle'|'end'='start'):SceneNode=>({kind:'text',id,value,at:{x,y},fill:theme.foreground,fontToken:`${theme.fontSize}px ${theme.fontFamily}`,anchor});
const rect=(id:string,x:number,y:number,w:number,h:number,fill:string,opacity=1):SceneNode=>({kind:'rect',id,rect:{x,y,width:Math.max(0,w),height:Math.max(0,h)},fill,opacity});
const line=(id:string,x1:number,y1:number,x2:number,y2:number,stroke:string):SceneNode=>({kind:'path',id,d:`M${x1},${y1} L${x2},${y2}`,stroke});
function truncate(label:string,maxWidth:number,measure:TextMeasurer,theme:ThemeTokens):string{
  const font=`${theme.fontSize}px ${theme.fontFamily}`;
  if(measure(label,font).width<=maxWidth)return label;
  let out=label;while(out.length&&measure(out+'…',font).width>maxWidth)out=out.slice(0,-1);
  return out?out+'…':'';
}
function binaryPartition(items:readonly HierarchyNode[],bounds:Rect,add:(n:HierarchyNode,r:Rect)=>void):void{
  const positive=items.filter(n=>n.weight>0),total=positive.reduce((s,n)=>s+n.weight,0);
  if(!total||bounds.width<=0||bounds.height<=0)return;
  // Stable recursive binary partition: area-proportional, bounded complexity, no mutation.
  function split(list:readonly HierarchyNode[],r:Rect,sum:number,vertical:boolean):void{
    if(!list.length||r.width<=0||r.height<=0)return;
    if(list.length===1){add(list[0]!,r);return;}
    let idx=1,partial=list[0]!.weight;while(idx<list.length-1&&partial<sum/2){partial+=list[idx]!.weight;idx++;}
    const ratio=partial/sum;
    const a=vertical?{x:r.x,y:r.y,width:r.width*ratio,height:r.height}:{x:r.x,y:r.y,width:r.width,height:r.height*ratio};
    const b=vertical?{x:r.x+a.width,y:r.y,width:r.width-a.width,height:r.height}:{x:r.x,y:r.y+a.height,width:r.width,height:r.height-a.height};
    split(list.slice(0,idx),a,partial,a.width>=a.height);split(list.slice(idx),b,sum-partial,b.width>=b.height);
  }
  split(positive,bounds,total,bounds.width>=bounds.height);
}
export function hierarchyScene(type:'treemap'|'tree',view:DataView,fields:{id:string;parent:string;value?:string},plot:Rect,theme:ThemeTokens,measure:TextMeasurer,markId:string):SceneNode[]{
  const hierarchy=buildHierarchy(view,fields);const nodes:SceneNode[]=[];
  if(type==='treemap'){
    function draw(n:HierarchyNode,r:Rect):void{
      const fill=theme.palette[n.depth%theme.palette.length]!;
      nodes.push(rect(`${markId}:node:${n.rowIndex}`,r.x+1,r.y+1,Math.max(0,r.width-2),Math.max(0,r.height-2),fill,n.children.length?.38:.78));
      if(r.width>35&&r.height>16){const label=truncate(n.id,r.width-10,measure,theme);if(label)nodes.push(text(`${markId}:label:${n.rowIndex}`,label,r.x+5,r.y+Math.min(18,r.height-4),theme));}
      if(n.children.length){const inner={x:r.x+3,y:r.y+Math.min(r.height*.27,22),width:Math.max(0,r.width-6),height:Math.max(0,r.height-Math.min(r.height*.27,22)-3)};
        binaryPartition(n.children,inner,draw);}
    }
    binaryPartition(hierarchy.roots,plot,draw);
  }else{
    const leaves=hierarchy.nodes.filter(n=>!n.children.length).length||1;
    const positions=new Map<string,{x:number;y:number}>();let index=0;
    function position(n:HierarchyNode):number{
      const y=n.children.length?n.children.reduce((sum,c)=>sum+position(c),0)/n.children.length:(++index-.5);
      positions.set(n.id,{x:plot.x+16+(plot.width-32)*n.depth/Math.max(1,hierarchy.maxDepth),y:plot.y+(plot.height*y/leaves)});return y;
    }
    for(const r of hierarchy.roots)position(r);
    for(const n of hierarchy.nodes){const p=positions.get(n.id)!;
      if(n.parent){const q=positions.get(n.parent)!;nodes.push(line(`${markId}:edge:${n.rowIndex}`,q.x,q.y,p.x,p.y,theme.grid));}}
    for(const n of hierarchy.nodes){const p=positions.get(n.id)!;nodes.push(rect(`${markId}:node:${n.rowIndex}`,p.x-4.5,p.y-4.5,9,9,theme.palette[n.depth%theme.palette.length]!));
      if(plot.width>130){const label=truncate(n.id,Math.max(16,(plot.width-32)/Math.max(2,hierarchy.maxDepth+1)-18),measure,theme);nodes.push(text(`${markId}:label:${n.rowIndex}`,label,p.x+(n.depth===hierarchy.maxDepth?-8:8),p.y-7,theme,n.depth===hierarchy.maxDepth?'end':'start'));}}
  }
  return nodes;
}
export function sankeyScene(view:DataView,fields:{source:string;target:string;value:string},plot:Rect,theme:ThemeTokens,measure:TextMeasurer,id:string):SceneNode[]{
  const graph=buildFlow(view,fields.source,fields.target,fields.value),nodes:SceneNode[]=[];
  if(!graph.nodes.length)return nodes;
  const levels=Math.max(1,graph.levels-1),gapX=plot.width/levels,barWidth=Math.min(17,Math.max(5,gapX*.13));
  const groups=new Map<number,typeof graph.nodes>();
  for(let d=0;d<graph.levels;d++)groups.set(d,graph.nodes.filter(n=>n.depth===d));
  const loc=new Map<string,{x:number;y:number;height:number;inY:number;outY:number}>();
  const maxSum=Math.max(...[...groups.values()].map(g=>g.reduce((s,n)=>s+n.value,0)),1);
  for(const [d,group] of groups){
    const gutter=8,totalGap=Math.max(0,group.length-1)*gutter,usable=Math.max(0,plot.height-totalGap),sum=group.reduce((s,n)=>s+n.value,0);let y=plot.y+Math.max(0,(plot.height-(sum/maxSum)*usable-totalGap)/2);
    for(const n of group){const height=usable*n.value/maxSum;loc.set(n.id,{x:plot.x+d*(plot.width-barWidth)/levels,y,height,inY:y,outY:y});y+=height+gutter;}
  }
  // Ribbon polygons sampled from a cubic easing between source and target; Canvas fallback supports M/L/Z.
  for(const e of graph.edges){const a=loc.get(e.source)!,b=loc.get(e.target)!,av=graph.nodes.find(n=>n.id===e.source)!,bv=graph.nodes.find(n=>n.id===e.target)!;
    const ah=a.height*e.value/Math.max(1e-12,av.value),bh=b.height*e.value/Math.max(1e-12,bv.value),height=Math.min(ah,bh),y0=a.outY,y1=b.inY;
    a.outY+=ah;b.inY+=bh;
    const pointsTop:string[]=[],pointsBottom:string[]=[];
    for(let i=0;i<=14;i++){const t=i/14,s=t*t*(3-2*t),x=a.x+barWidth+(b.x-a.x-barWidth)*t,y=y0+(y1-y0)*s;pointsTop.push(`${x},${y}`);pointsBottom.unshift(`${x},${y+height}`);}
    nodes.push({kind:'path',id:`${id}:ribbon:${e.index}`,d:`M${pointsTop.join(' L')} L${pointsBottom.join(' L')} Z`,fill:theme.palette[av.depth%theme.palette.length]!,opacity:.36});
    // Index-aware hit area at ribbon midpoint. Exact curved-link picking is deferred to a future iteration.
    const midX=(a.x+barWidth+b.x)/2,midY=(y0+y1)/2+height/2;
    nodes.push(rect(`${id}:link:${e.index}`,midX-4,midY-Math.max(4,height/2),8,Math.max(8,height),theme.palette[av.depth%theme.palette.length]!,0));
  }
  for(const n of graph.nodes){const p=loc.get(n.id)!;nodes.push(rect(`${id}:block:${graph.nodes.indexOf(n)}`,p.x,p.y,barWidth,p.height,theme.palette[n.depth%theme.palette.length]!));
    const label=truncate(n.id,Math.max(12,gapX-barWidth-6),measure,theme);if(label)nodes.push(text(`${id}:label:${n.id}`,label,p.x+(n.depth===graph.levels-1?-5:barWidth+4),p.y+Math.min(14,p.height),theme,n.depth===graph.levels-1?'end':'start'));}
  return nodes;
}
export function timelineScene(view:DataView,fields:{lane:string;start:string;end:string;label?:string},plot:Rect,theme:ThemeTokens,measure:TextMeasurer,id:string):SceneNode[]{
  const items=timelineItems(view,fields),nodes:SceneNode[]=[];if(!items.length)return nodes;
  const lanes=[...new Set(items.map(i=>i.lane))];const min=Math.min(...items.map(i=>i.start)),max=Math.max(...items.map(i=>i.end));
  const span=Math.max(max-min,1),labelWidth=Math.min(plot.width*.34,Math.max(48,...lanes.map(l=>measure(l,`${theme.fontSize}px ${theme.fontFamily}`).width+12)));
  const area={x:plot.x+labelWidth,y:plot.y,width:Math.max(0,plot.width-labelWidth),height:plot.height};
  const rowHeight=area.height/lanes.length,barHeight=Math.min(22,Math.max(2,rowHeight*.62));
  lanes.forEach((lane,i)=>{const cy=area.y+rowHeight*(i+.5);nodes.push(text(`${id}:lane:${i}`,truncate(lane,labelWidth-8,measure,theme),area.x-7,cy+theme.fontSize*.32,theme,'end'));nodes.push(line(`${id}:grid:${i}`,area.x,cy+rowHeight/2,area.x+area.width,cy+rowHeight/2,theme.grid));});
  for(let i=0;i<=5;i++){const x=area.x+i*area.width/5;nodes.push(line(`${id}:timegrid:${i}`,x,area.y,x,area.y+area.height,theme.grid));nodes.push(text(`${id}:tick:${i}`,String(Number((min+span*i/5).toPrecision(5))),x,plot.y+plot.height+16,theme,'middle'));}
  for(const item of items){const y=area.y+rowHeight*(lanes.indexOf(item.lane)+.5)-barHeight/2,x=area.x+(item.start-min)/span*area.width,w=Math.max(2,(item.end-item.start)/span*area.width);nodes.push(rect(`${id}:item:${item.rowIndex}`,x,y,w,barHeight,theme.palette[lanes.indexOf(item.lane)%theme.palette.length]!, .88));
    if(w>25){const label=truncate(item.label,w-6,measure,theme);if(label)nodes.push(text(`${id}:label:${item.rowIndex}`,label,x+3,y+Math.min(15,barHeight-2),theme));}}
  return nodes;
}

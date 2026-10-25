import type { SceneDelta, SceneFrame, SceneNode } from '../core/types.js';
function flatten(nodes: readonly SceneNode[], out: Map<string, SceneNode>): void {
  for (const node of nodes) {
    if (out.has(node.id)) throw new Error(`Duplicate scene ID: ${node.id}`);
    out.set(node.id, node);
    if (node.kind === 'group') flatten(node.children, out);
  }
}
function equals(a: SceneNode, b: SceneNode): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind==='financial-batch' && b.kind==='financial-batch') {
    if(a.style!==b.style||a.indices.length!==b.indices.length||a.coordinates.length!==b.coordinates.length||a.upColor!==b.upColor||a.downColor!==b.downColor||a.flatColor!==b.flatColor||a.opacity!==b.opacity)return false;
    return a.indices.every((v,i)=>v===b.indices[i])&&a.coordinates.every((v,i)=>v===b.coordinates[i]);
  }
  if (a.kind==='cell-batch' && b.kind==='cell-batch') {
    if(a.rectangles.length!==b.rectangles.length||a.indices.length!==b.indices.length||a.colors.length!==b.colors.length||a.opacity!==b.opacity)return false;
    for(let i=0;i<a.rectangles.length;i++)if(a.rectangles[i]!==b.rectangles[i])return false;
    for(let i=0;i<a.indices.length;i++)if(a.indices[i]!==b.indices[i]||a.colors[i]!==b.colors[i])return false;
    return true;
  }
  if (a.kind === 'polyline' && b.kind === 'polyline' || a.kind === 'point-batch' && b.kind === 'point-batch') {
    const ax = a.xy, bx = b.xy;
    if(a.kind==='point-batch'&&b.kind==='point-batch'){
      if(Boolean(a.radii)!==Boolean(b.radii)||a.radii?.length!==b.radii?.length)return false;
      for(let i=0;i<(a.radii?.length??0);i++)if(a.radii![i]!==b.radii![i])return false;
    }
    if (ax.length !== bx.length) return false;
    const ai=a.indices,bi=b.indices; if(Boolean(ai)!==Boolean(bi)|| (ai&&bi&&(ai.length!==bi.length||ai.some((v,i)=>v!==bi[i]))))return false;
    for (let i=0;i<ax.length;i++) if (ax[i] !== bx[i]) return false;
    return Object.entries(a).filter(([key])=>key!=='xy' && key!=='indices' && key!=='radii').every(([key,v])=>Object.is(v,(b as unknown as Record<string, unknown>)[key]));
  }
  if (a.kind === 'group' && b.kind === 'group') return a.opacity===b.opacity && a.clipId===b.clipId && JSON.stringify(a.clip)===JSON.stringify(b.clip) && a.children.length===b.children.length && a.children.every((v,i)=>equals(v,b.children[i]!));
  return JSON.stringify(a) === JSON.stringify(b);
}
/** An optional optimization hint; the new SceneFrame is always authoritative. */
export function diffFrames(previous: SceneFrame, next: SceneFrame): SceneDelta {
  const before=new Map<string,SceneNode>(), after=new Map<string,SceneNode>();
  flatten(previous.nodes,before); flatten(next.nodes,after);
  const addedOrUpdatedIds: string[]=[], removedIds:string[]=[];
  for (const [id,node] of after) if (!before.has(id) || !equals(before.get(id)!,node)) addedOrUpdatedIds.push(id);
  for (const id of before.keys()) if (!after.has(id)) removedIds.push(id);
  return {addedOrUpdatedIds,removedIds};
}
/** Scene owns a copy of all input geometry. Mutable typed-array views must be treated as readonly by consumers. */
export function sceneFrame(revision: number, size: SceneFrame['size'], nodes: readonly SceneNode[], pickMetadata: ReadonlyMap<string, import('../core/types.js').JsonValue> = new Map()): SceneFrame {
  const copyNode=(node:SceneNode):SceneNode=>{
    if(node.kind==='group')return Object.freeze({...node,children:Object.freeze(node.children.map(copyNode)),...(node.clip?{clip:Object.freeze({...node.clip})}:{})});
    if(node.kind==='financial-batch')return Object.freeze({...node,coordinates:new Float32Array(node.coordinates),indices:new Uint32Array(node.indices)});
    if(node.kind==='cell-batch')return Object.freeze({...node,rectangles:new Float32Array(node.rectangles),indices:new Uint32Array(node.indices),colors:Object.freeze([...node.colors])});
    if(node.kind==='polyline'||node.kind==='point-batch')return Object.freeze({...node,xy:new Float32Array(node.xy),...(node.indices?{indices:new Uint32Array(node.indices)}:{}),...(node.kind==='point-batch'&&node.radii?{radii:new Float32Array(node.radii)}:{})});
    if(node.kind==='rect')return Object.freeze({...node,rect:Object.freeze({...node.rect})});
    if(node.kind==='sector')return Object.freeze({...node,center:Object.freeze({...node.center})});
    if(node.kind==='text')return Object.freeze({...node,at:Object.freeze({...node.at})});
    if(node.kind==='path'&&node.dash)return Object.freeze({...node,dash:Object.freeze([...node.dash])});
    return Object.freeze({...node});
  };
  const owned=Object.freeze(nodes.map(copyNode));
  const all=new Map<string,SceneNode>(); flatten(owned, all);
  const metadata=new Map(pickMetadata);
  const safeMetadata:ReadonlyMap<string,import('../core/types.js').JsonValue> = Object.freeze({
    get size(){return metadata.size;},has:(k:string)=>metadata.has(k),get:(k:string)=>metadata.get(k),
    entries:()=>metadata.entries(),keys:()=>metadata.keys(),values:()=>metadata.values(),
    forEach:(f:(v:import('../core/types.js').JsonValue,k:string,m:ReadonlyMap<string,import('../core/types.js').JsonValue>)=>void)=>{for(const [key,val]of metadata)f(val,key,safeMetadata);},
    [Symbol.iterator]:()=>metadata[Symbol.iterator](),
    [Symbol.toStringTag]:'ReadonlyMap'
  });
  return Object.freeze({revision, size:Object.freeze({...size}), nodes:owned, pickMetadata:safeMetadata});
}

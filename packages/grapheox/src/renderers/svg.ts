/** SVG backend. No DOM is accessed until mount(). The string exporter works in Node. */
import type {Rect,RendererAdapter,RendererSession,SceneFrame,SceneNode,Size} from '../core/types.js';
import {createPickIndex} from './picking.js';
import {sectorPath} from '../polar/geometry.js';
import {markerVertices} from '../marks/symbols.js';
import type {ScatterSymbol} from '../core/types.js';
const NS='http://www.w3.org/2000/svg';
const escapeText=(s:string):string=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const number=(n:number):string=>Number.isFinite(n)?String(Math.round(n*1000)/1000):'0';
const color=(s:string):string=>{
  // Reject malicious URL / CSS function tokens and invalid/ambiguous CSS values.
  if(!/^(#[a-f\d]{3,8}|[a-zA-Z]{2,24}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.%\s,+-]+\))$/i.test(s))throw new TypeError('Unsafe or invalid SVG color');
  return s;
};
const opacity=(n:number|undefined):string=> n===undefined?'':` opacity="${number(Math.max(0,Math.min(1,n)))}"`;
const safeId=(s:string):string=>s.replace(/[^a-zA-Z0-9_-]/g,'_');
const rectAttrs=(r:Rect):string=>`x="${number(r.x)}" y="${number(r.y)}" width="${number(Math.max(0,r.width))}" height="${number(Math.max(0,r.height))}"`;
const styling=(node:SceneNode):string=>{
  if(node.kind==='group')return opacity(node.opacity);
  if(node.kind==='text')return ` fill="${escapeText(color(node.fill))}"${opacity(node.opacity)}`;
  let s='';
  if('fill' in node && node.fill) s+=` fill="${escapeText(color(node.fill))}"`;
  else s+=' fill="none"';
  if('stroke' in node && node.stroke) s+=` stroke="${escapeText(color(node.stroke))}"`;
  if(node.kind==='path'){
    if(node.strokeWidth!==undefined)s+=` stroke-width="${number(node.strokeWidth)}"`;
    if(node.dash?.length)s+=` stroke-dasharray="${node.dash.map(number).join(',')}"`;
  }
  if('opacity' in node)s+=opacity(node.opacity);
  return s;
};
const fontAttrs=(token:string):string=>{const m=/^([\d.]+)px\s+(.+)$/.exec(token);return m?` font-size="${escapeText(m[1]!)}" font-family="${escapeText(m[2]!)}"`:` font-family="${escapeText(token)}"`;};
const textAnchor=(value:'start'|'middle'|'end'|undefined)=>value??'start';
const pathPoints=(xy:Float32Array):string=>{
  let out=''; for(let i=0;i<xy.length;i+=2)out+=`${i?' L':'M'}${number(xy[i]!)},${number(xy[i+1]!)}`; return out;
};
const circles=(xy:Float32Array,radius:number,radii?:Float32Array,symbol:ScatterSymbol='circle'):string=>{
  let out='';
  for(let i=0;i<xy.length;i+=2){
    const r=Math.max(0,radii?.[i/2]??radius),x=xy[i]!,y=xy[i+1]!;
    if(symbol==='circle'){
      const rr=number(r),diameter=number(2*r);
      out+=`M${number(x)},${number(y)} m-${rr},0 a${rr},${rr} 0 1,0 ${diameter},0 a${rr},${rr} 0 1,0 -${diameter},0 `;
    }else {
      const vertices=markerVertices(symbol,r);
      out+=vertices.map(([dx,dy],j)=>`${j?'L':'M'}${number(x+dx)},${number(y+dy)}`).join(' ')+' Z ';
    }
  }
  return out;
};
interface SvgOptions { readonly background?: string; readonly ariaLabel?: string; readonly idPrefix?: string }
export type SvgRenderOptions=SvgOptions;
/** Escaped SVG suitable for SSR, downloads and testing; no document/global window. */
let exportSerial=0;
export function renderSvgToString(frame:SceneFrame,options:SvgRenderOptions={}):string {
  // Unique by default when embedding multiple charts in one document. Pass idPrefix for deterministic snapshots.
  const prefix=safeId(options.idPrefix??`gox-${++exportSerial}-${frame.revision}`);
  const clips:string[]=[];let clipCounter=0;
  const draw=(node:SceneNode):string=>{
    const id=escapeText(node.id);
    if(node.kind==='group'){
      const clip=node.clip?`${prefix}-clip-${clipCounter++}`:undefined;
      if(clip&&node.clip)clips.push(`<clipPath id="${clip}"><rect ${rectAttrs(node.clip)}/></clipPath>`);
      return `<g data-gox-node="${id}"${styling(node)}${clip?` clip-path="url(#${clip})"`:''}>${node.children.map(draw).join('')}</g>`;
    }
    if(node.kind==='financial-batch'){
      let output=`<g data-gox-node="${id}"${opacity(node.opacity)}>`;const c=node.coordinates;
      for(let i=0;i<node.indices.length;i++){
        const j=i*6,x=c[j]!,hi=c[j+1]!,lo=c[j+2]!,op=c[j+3]!,cl=c[j+4]!,w=c[j+5]!;
        const ink=escapeText(color(cl<op?node.upColor:cl>op?node.downColor:node.flatColor));
        let d=`M${number(x)},${number(hi)} L${number(x)},${number(lo)}`;
        if(node.style==='ohlc')d+=` M${number(x-w)},${number(op)} L${number(x)},${number(op)} M${number(x)},${number(cl)} L${number(x+w)},${number(cl)}`;
        output+=`<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.4"/>`;
        if(node.style==='candlestick')output+=`<rect ${rectAttrs({x:x-w,y:Math.min(op,cl),width:w*2,height:Math.max(1,Math.abs(cl-op))})} fill="${ink}"/>`;
      }return output+'</g>';
    }
    if(node.kind==='cell-batch'){
      let result=`<g data-gox-node="${id}"${opacity(node.opacity)}>`;
      for(let i=0;i<node.colors.length;i++){const j=i*4;result+=`<rect ${rectAttrs({x:node.rectangles[j]!,y:node.rectangles[j+1]!,width:node.rectangles[j+2]!,height:node.rectangles[j+3]!})} fill="${escapeText(color(node.colors[i]!))}"/>`;}
      return result+'</g>';
    }
    if(node.kind==='sector')return `<path data-gox-node="${id}" d="${sectorPath(node)}"${styling(node)}/>`;
    if(node.kind==='path')return `<path data-gox-node="${id}" d="${escapeText(node.d)}"${styling(node)}/>`;
    if(node.kind==='rect')return `<rect data-gox-node="${id}" ${rectAttrs(node.rect)}${styling(node)}/>`;
    if(node.kind==='polyline')return `<path data-gox-node="${id}" d="${pathPoints(node.xy)}"${styling(node)} stroke-width="${number(node.lineWidth??2)}" stroke-linejoin="round" stroke-linecap="round"/>`;
    if(node.kind==='point-batch')return `<path data-gox-node="${id}" d="${circles(node.xy,node.radius,node.radii,node.symbol)}"${styling(node)}/>`;
    const transform=node.rotate===undefined?'':` transform="rotate(${number(node.rotate)} ${number(node.at.x)} ${number(node.at.y)})"`;
    // fontToken is generated from theme, but escaped to prevent markup injection in exports.
    return `<text data-gox-node="${id}" x="${number(node.at.x)}" y="${number(node.at.y)}" text-anchor="${textAnchor(node.anchor)}"${fontAttrs(node.fontToken)}${transform}${styling(node)}>${escapeText(node.value)}</text>`;
  };
  const contents=frame.nodes.map(draw).join('');
  const bg=options.background?`<rect x="0" y="0" width="100%" height="100%" fill="${escapeText(color(options.background))}"/>`:'';
  const label=escapeText(options.ariaLabel??'Grapheox chart');
  return `<svg xmlns="${NS}" width="${number(frame.size.width)}" height="${number(frame.size.height)}" viewBox="0 0 ${number(frame.size.width)} ${number(frame.size.height)}" role="img" aria-label="${label}">${clips.length?`<defs>${clips.join('')}</defs>`:''}${bg}${contents}</svg>`;
}

let instance=0;
/** DOM-backed SVG adapter. Uses element APIs rather than inserting dynamic SVG markup. */
export function createSvgRenderer(options:SvgRenderOptions={}):RendererAdapter<HTMLElement|SVGSVGElement> {
  const prefix=safeId(options.idPrefix??`grapheox-${++instance}`);
  return {id:'svg',capabilities:{text:true,vectorExport:true,pixelExport:false,interactionPicking:true},
    mount(host:HTMLElement|SVGSVGElement,size:Size):RendererSession{
      const doc=host.ownerDocument;
      const isSvg=host.namespaceURI===NS;
      const svg=isSvg?host as SVGSVGElement:doc.createElementNS(NS,'svg');
      const previousChildren=isSvg?Array.from(svg.childNodes):[];
      const oldAttrs=isSvg?new Map(['role','aria-label','data-grapheox','width','height','viewBox'].map(k=>[k,svg.getAttribute(k)] as const)):null;
      if(!isSvg)host.appendChild(svg);
      svg.setAttribute('role','img');svg.setAttribute('aria-label',options.ariaLabel??'Grapheox chart');
      svg.setAttribute('data-grapheox','');svg.style.display='block';svg.style.maxWidth='100%';
      let pickIndex:ReturnType<typeof createPickIndex>|null=null;let disposed=false;
      const elt=(tag:string):SVGElement=>doc.createElementNS(NS,tag);
      const attr=(element:Element,name:string,value:string):void=>{element.setAttribute(name,value);};
      const clipDraw=(node:SceneNode,defs:SVGElement,renderNode:(n:SceneNode)=>SVGElement):SVGElement=>{
        const g=elt('g');let clipCount=defs.childNodes.length;
        if(node.kind==='group'){
          if(node.clip){const id=`${prefix}-clip-${clipCount}`;const cp=elt('clipPath');attr(cp,'id',id);const rectangle=elt('rect');
            for(const [key,val] of Object.entries(node.clip))attr(rectangle,key,number(val));cp.appendChild(rectangle);defs.appendChild(cp);attr(g,'clip-path',`url(#${id})`);}
          for(const child of node.children)g.appendChild(renderNode(child));
          if(node.opacity!==undefined)attr(g,'opacity',number(node.opacity));
        }
        return g;
      };
      const repaint=(frame:SceneFrame):void=>{
        if(disposed)throw new Error('Renderer was disposed');
        attr(svg,'width',number(frame.size.width));attr(svg,'height',number(frame.size.height));
        attr(svg,'viewBox',`0 0 ${number(frame.size.width)} ${number(frame.size.height)}`);
        const defs=elt('defs');const children:SVGElement[]=[defs];
        if(options.background){const bg=elt('rect');attr(bg,'x','0');attr(bg,'y','0');attr(bg,'width','100%');attr(bg,'height','100%');attr(bg,'fill',color(options.background));children.push(bg);}
        const renderNode=(node:SceneNode):SVGElement=>{
          if(node.kind==='group')return clipDraw(node,defs,renderNode);
          if(node.kind==='financial-batch'){
            const g=elt('g');attr(g,'data-gox-node',node.id);if(node.opacity!==undefined)attr(g,'opacity',number(node.opacity));
            const c=node.coordinates;for(let i=0;i<node.indices.length;i++){
              const j=i*6,x=c[j]!,hi=c[j+1]!,lo=c[j+2]!,op=c[j+3]!,cl=c[j+4]!,w=c[j+5]!;
              const ink=color(cl<op?node.upColor:cl>op?node.downColor:node.flatColor);
              const wick=elt('path');let d=`M${number(x)},${number(hi)} L${number(x)},${number(lo)}`;
              if(node.style==='ohlc')d+=` M${number(x-w)},${number(op)} L${number(x)},${number(op)} M${number(x)},${number(cl)} L${number(x+w)},${number(cl)}`;
              attr(wick,'d',d);attr(wick,'stroke',ink);attr(wick,'stroke-width','1.4');attr(wick,'fill','none');g.appendChild(wick);
              if(node.style==='candlestick'){const r=elt('rect');const body={x:x-w,y:Math.min(op,cl),width:w*2,height:Math.max(1,Math.abs(cl-op))};
                for(const [key,val] of Object.entries(body))attr(r,key,number(val));attr(r,'fill',ink);g.appendChild(r);}
            }return g;
          }
          if(node.kind==='cell-batch'){
            const g=elt('g');attr(g,'data-gox-node',node.id);if(node.opacity!==undefined)attr(g,'opacity',number(node.opacity));
            for(let i=0;i<node.colors.length;i++){const j=i*4,r=elt('rect');
              attr(r,'x',number(node.rectangles[j]!));attr(r,'y',number(node.rectangles[j+1]!));
              attr(r,'width',number(node.rectangles[j+2]!));attr(r,'height',number(node.rectangles[j+3]!));
              attr(r,'fill',color(node.colors[i]!));g.appendChild(r);
            }return g;
          }
          const tag=node.kind==='text'?'text':node.kind==='rect'?'rect':'path';const e=elt(tag);attr(e,'data-gox-node',node.id);
          if(node.kind==='rect')for(const [k,v] of Object.entries(node.rect))attr(e,k,number(v));
          if(node.kind==='path'){attr(e,'d',node.d);
            if(node.strokeWidth!==undefined)attr(e,'stroke-width',number(node.strokeWidth));
            if(node.dash?.length)attr(e,'stroke-dasharray',node.dash.map(number).join(','));
          }
          if(node.kind==='sector')attr(e,'d',sectorPath(node));
          if(node.kind==='polyline'){attr(e,'d',pathPoints(node.xy));attr(e,'stroke-width',number(node.lineWidth??2));attr(e,'stroke-linecap','round');attr(e,'stroke-linejoin','round');}
          if(node.kind==='point-batch')attr(e,'d',circles(node.xy,node.radius,node.radii,node.symbol));
          if(node.kind==='text'){
            attr(e,'x',number(node.at.x));attr(e,'y',number(node.at.y));attr(e,'text-anchor',textAnchor(node.anchor));
            const f=/^([\d.]+)px\s+(.+)$/.exec(node.fontToken);if(f){attr(e,'font-size',f[1]!);attr(e,'font-family',f[2]!);}else attr(e,'font-family',node.fontToken);e.textContent=node.value;
            if(node.rotate!==undefined)attr(e,'transform',`rotate(${number(node.rotate)} ${number(node.at.x)} ${number(node.at.y)})`);
          }
          if('stroke'in node&&node.stroke)attr(e,'stroke',color(node.stroke));
          if('fill'in node&&node.fill)attr(e,'fill',color(node.fill));else if(node.kind!=='text')attr(e,'fill','none');
          if('opacity'in node&&node.opacity!==undefined)attr(e,'opacity',number(node.opacity));
          return e;
        };
        for(const node of frame.nodes)children.push(renderNode(node));
        svg.replaceChildren(...children);
        pickIndex=createPickIndex(frame);
      };
      const session:RendererSession={
        render:repaint,
        resize(next){if(disposed)throw new Error('Renderer was disposed');attr(svg,'width',number(next.width));attr(svg,'height',number(next.height));},
        hitTest(point){return pickIndex?.hitTest(point)??null;},
        dispose(){if(disposed)return;disposed=true;pickIndex=null;if(!isSvg)svg.remove();else {svg.replaceChildren(...previousChildren);for(const [key,val] of oldAttrs!){if(val===null)svg.removeAttribute(key);else svg.setAttribute(key,val);}}}
      };
      session.resize(size);return session;
    }
  };
}

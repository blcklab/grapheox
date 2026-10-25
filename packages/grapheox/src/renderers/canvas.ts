/** Canvas 2D backend. Has no DOM side effects until mount(). */
import type {RendererAdapter, RendererSession, SceneFrame, SceneNode, Size} from '../core/types.js';
import {createPickIndex} from './picking.js';
import {validateSector} from '../polar/geometry.js';
import {markerVertices} from '../marks/symbols.js';

export interface CanvasRenderOptions {readonly ariaLabel?:string;readonly background?:string}
const safePaint=(value:string):string=>{
  if(!/^(#[a-f\d]{3,8}|[a-zA-Z]{2,24}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.%\s,+-]+\))$/i.test(value))throw new TypeError('Unsafe or invalid Canvas color');
  return value;
};
const sizeValue=(value:number):number=>Number.isFinite(value)?Math.max(0,value):0;
/** Fallback path interpreter for the Grapheox-generated M/L/Z path subset.
 * Native Path2D handles richer plugin-supplied path commands in browsers. */
function traceSimplePath(ctx:CanvasRenderingContext2D,d:string):void{
  const tokens=d.match(/[MLZmlz]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g)??[];
  const stripped=d.replace(/[MLZmlz\s,\d.+eE-]/g,'');
  if(stripped)throw new Error('Unsupported Canvas path without Path2D');
  let cmd='';let i=0;
  ctx.beginPath();
  while(i<tokens.length){
    const token=tokens[i]!;
    if(/^[MLZmlz]$/.test(token)){cmd=token;i++;if(cmd.toUpperCase()==='Z'){ctx.closePath();cmd='';}continue;}
    if(cmd!=='M'&&cmd!=='L')throw new Error('Unsupported Canvas fallback path');
    if(i+1>=tokens.length)throw new Error('Incomplete Canvas path');
    const x=Number(tokens[i]!),y=Number(tokens[i+1]!);
    if(!Number.isFinite(x)||!Number.isFinite(y))throw new Error('Invalid Canvas path coordinates');
    if(cmd==='M'){ctx.moveTo(x,y);cmd='L';}else ctx.lineTo(x,y);
    i+=2;
  }
}
const path2D=(d:string):Path2D|undefined=>typeof Path2D==='function'?new Path2D(d):undefined;
function paint(ctx:CanvasRenderingContext2D,node:SceneNode,draw:()=>void, path?:Path2D):void {
  if(node.kind==='group')return;
  if('fill'in node&&node.fill){ctx.fillStyle=safePaint(node.fill);if(path)ctx.fill(path);else{draw();ctx.fill();}}
  if('stroke'in node&&node.stroke){ctx.strokeStyle=safePaint(node.stroke);if(path)ctx.stroke(path);else{draw();ctx.stroke();}}
}
function drawNode(ctx:CanvasRenderingContext2D,node:SceneNode):void{
  ctx.save();
  try{
    if(node.opacity!==undefined)ctx.globalAlpha*=Math.max(0,Math.min(1,node.opacity));
    if(node.kind==='group'){
      if(node.clip){ctx.beginPath();ctx.rect(node.clip.x,node.clip.y,node.clip.width,node.clip.height);ctx.clip();}
      for(const child of node.children)drawNode(ctx,child);
    }else if(node.kind==='rect'){
      const r=node.rect;
      if(node.fill){ctx.fillStyle=safePaint(node.fill);ctx.fillRect(r.x,r.y,r.width,r.height);}
      if(node.stroke){ctx.strokeStyle=safePaint(node.stroke);ctx.strokeRect(r.x,r.y,r.width,r.height);}
    }else if(node.kind==='financial-batch'){
      const c=node.coordinates;
      for(let i=0;i<node.indices.length;i++){
        const j=i*6,x=c[j]!,hi=c[j+1]!,lo=c[j+2]!,op=c[j+3]!,cl=c[j+4]!,w=c[j+5]!;
        const ink=safePaint(cl<op?node.upColor:cl>op?node.downColor:node.flatColor);
        ctx.strokeStyle=ink;ctx.fillStyle=ink;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(x,hi);ctx.lineTo(x,lo);
        if(node.style==='ohlc'){ctx.moveTo(x-w,op);ctx.lineTo(x,op);ctx.moveTo(x,cl);ctx.lineTo(x+w,cl);}
        ctx.stroke();
        if(node.style==='candlestick')ctx.fillRect(x-w,Math.min(op,cl),w*2,Math.max(1,Math.abs(cl-op)));
      }
    }else if(node.kind==='cell-batch'){
      for(let i=0;i<node.colors.length;i++){
        const j=i*4;ctx.fillStyle=safePaint(node.colors[i]!);
        ctx.fillRect(node.rectangles[j]!,node.rectangles[j+1]!,node.rectangles[j+2]!,node.rectangles[j+3]!);
      }
    }else if(node.kind==='sector'){
      validateSector(node);
      ctx.beginPath();
      const s=node;
      ctx.moveTo(s.center.x+Math.cos(s.startAngle)*s.outerRadius,s.center.y+Math.sin(s.startAngle)*s.outerRadius);
      ctx.arc(s.center.x,s.center.y,s.outerRadius,s.startAngle,s.endAngle,s.endAngle<s.startAngle);
      if(s.innerRadius>0){
        ctx.lineTo(s.center.x+Math.cos(s.endAngle)*s.innerRadius,s.center.y+Math.sin(s.endAngle)*s.innerRadius);
        ctx.arc(s.center.x,s.center.y,s.innerRadius,s.endAngle,s.startAngle,s.endAngle>s.startAngle);
      }else ctx.lineTo(s.center.x,s.center.y);
      ctx.closePath();
      if(s.fill){ctx.fillStyle=safePaint(s.fill);ctx.fill();}
      if(s.stroke){ctx.strokeStyle=safePaint(s.stroke);ctx.stroke();}
    }else if(node.kind==='path'){
      ctx.lineWidth=node.strokeWidth??1;
      if(node.dash?.length && typeof ctx.setLineDash==='function')ctx.setLineDash([...node.dash]);
      const native=path2D(node.d);
      const trace=()=>traceSimplePath(ctx,node.d);
      paint(ctx,node,trace,native);
    }else if(node.kind==='polyline'){
      if(node.xy.length>=4){
        ctx.strokeStyle=safePaint(node.stroke);ctx.lineWidth=node.lineWidth??2;
        ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
        ctx.moveTo(node.xy[0]!,node.xy[1]!);
        for(let i=2;i<node.xy.length;i+=2)ctx.lineTo(node.xy[i]!,node.xy[i+1]!);
        ctx.stroke();
      }
    }else if(node.kind==='point-batch'){
      ctx.fillStyle=safePaint(node.fill);ctx.beginPath();
      for(let i=0;i<node.xy.length;i+=2){
        const x=node.xy[i]!,y=node.xy[i+1]!,radius=node.radii?.[i/2]??node.radius;
        if(!node.symbol||node.symbol==='circle'){
          ctx.moveTo(x+radius,y);ctx.arc(x,y,radius,0,Math.PI*2);
        }else{
          const vertices=markerVertices(node.symbol,radius);
          ctx.moveTo(x+vertices[0]![0],y+vertices[0]![1]);
          for(let j=1;j<vertices.length;j++)ctx.lineTo(x+vertices[j]![0],y+vertices[j]![1]);
          ctx.closePath();
        }
      }
      ctx.fill();
    }else if(node.kind==='text'){
      ctx.fillStyle=safePaint(node.fill);ctx.font=node.fontToken;
      ctx.textAlign=node.anchor==='middle'?'center':node.anchor==='end'?'right':'left';
      ctx.textBaseline='alphabetic';
      if(node.rotate!==undefined){ctx.translate(node.at.x,node.at.y);ctx.rotate(node.rotate*Math.PI/180);ctx.fillText(node.value,0,0);}
      else ctx.fillText(node.value,node.at.x,node.at.y);
    }
  }finally{ctx.restore();}
}
/** Pure drawing entry point; accepts an injected context for deterministic tests. */
export function renderCanvasFrame(ctx:CanvasRenderingContext2D,frame:SceneFrame,options:CanvasRenderOptions={}):void{
  const dpr=Math.max(0.1,Math.min(8,frame.size.dpr||1));
  ctx.save();
  try{
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,frame.size.width,frame.size.height);
    if(options.background){ctx.fillStyle=safePaint(options.background);ctx.fillRect(0,0,frame.size.width,frame.size.height);}
    for(const node of frame.nodes)drawNode(ctx,node);
  }finally{ctx.restore();}
}
/** Browser mounting adapter, without SVG or browser dependencies in the core. */
export function createCanvasRenderer(options:CanvasRenderOptions={}):RendererAdapter<HTMLElement>{
  return {id:'canvas',capabilities:{text:true,vectorExport:false,pixelExport:true,interactionPicking:true},
    mount(host:HTMLElement,size:Size):RendererSession{
      if(host.namespaceURI==='http://www.w3.org/2000/svg')throw new TypeError('Canvas renderer requires an HTML host');
      const ownsCanvas=host.tagName.toLowerCase()!=='canvas';
      const canvas=ownsCanvas?host.ownerDocument.createElement('canvas'):host as HTMLCanvasElement;
      const ctx=canvas.getContext('2d');
      if(!ctx)throw new Error('Canvas 2D rendering is unavailable');
      const previous=ownsCanvas?null:{width:canvas.width,height:canvas.height,cssWidth:canvas.style.width,cssHeight:canvas.style.height,display:canvas.style.display,maxWidth:canvas.style.maxWidth,label:canvas.getAttribute('aria-label'),role:canvas.getAttribute('role'),data:canvas.getAttribute('data-grapheox')};
      if(ownsCanvas)host.appendChild(canvas);
      canvas.setAttribute('role','img');canvas.setAttribute('aria-label',options.ariaLabel??'Grapheox data chart');canvas.setAttribute('data-grapheox','');
      canvas.style.display='block';canvas.style.maxWidth='100%';
      let disposed=false,index:ReturnType<typeof createPickIndex>|null=null;
      const resize=(next:Size)=>{
        if(disposed)throw new Error('Renderer was disposed');
        const ratio=Math.min(8,Math.max(0.1,next.dpr||1));
        const physicalWidth=Math.ceil(sizeValue(next.width)*ratio),physicalHeight=Math.ceil(sizeValue(next.height)*ratio);
        if(canvas.width!==physicalWidth)canvas.width=physicalWidth;
        if(canvas.height!==physicalHeight)canvas.height=physicalHeight;
        canvas.style.width=`${sizeValue(next.width)}px`;canvas.style.height=`${sizeValue(next.height)}px`;
      };
      try{resize(size);}catch(error){if(ownsCanvas)canvas.remove();throw error;}
      return {
        render(frame){if(disposed)throw new Error('Renderer was disposed');resize(frame.size);renderCanvasFrame(ctx,frame,options);index=createPickIndex(frame);},
        resize,
        hitTest(point){return index?.hitTest(point)??null;},
        dispose(){if(disposed)return;disposed=true;index=null;if(ownsCanvas)canvas.remove();else if(previous){canvas.width=previous.width;canvas.height=previous.height;canvas.style.width=previous.cssWidth;canvas.style.height=previous.cssHeight;canvas.style.display=previous.display;canvas.style.maxWidth=previous.maxWidth;for(const [k,v]of [['aria-label',previous.label],['role',previous.role]] as const){if(v===null)canvas.removeAttribute(k);else canvas.setAttribute(k,v);}if(previous.data===null)canvas.removeAttribute('data-grapheox');else canvas.setAttribute('data-grapheox',previous.data);}}
      };
    }
  };
}

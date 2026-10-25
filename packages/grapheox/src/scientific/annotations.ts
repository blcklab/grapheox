/** Renderer-neutral, JSON-safe scientific annotations. Text is plain Unicode, not HTML/LaTeX. */
import type {ChartModel, Rect, SceneNode, Size, TextMeasurer, ThemeTokens, Vec2} from '../core/types.js';

export type AnnotationPoint=Readonly<{
  space:'data'|'screen';
  x:number|string;
  y:number|string;
  /** 'right' selects the secondary Y axis for data-space points. */
  yAxis?:'left'|'right';
}>;
export type ScientificAnnotation=
  | Readonly<{id:string;type:'text'|'equation'|'significance';at:AnnotationPoint;text:string;color?:string;anchor?:'start'|'middle'|'end';fontSize?:number;rotate?:number;offsetX?:number;offsetY?:number;placement?:'fixed'|'auto'}>
  | Readonly<{id:string;type:'arrow';from:AnnotationPoint;to:AnnotationPoint;text?:string;color?:string;headSize?:number;lineWidth?:number;labelPlacement?:'fixed'|'auto'}>
  | Readonly<{id:string;type:'reference-line';axis:'x'|'y'|'yRight';value:number|string;text?:string;color?:string;dashed?:boolean;lineWidth?:number;labelPlacement?:'fixed'|'auto'}>;

const bounded=(value:number|undefined,min:number,max:number,key:string,defaultValue:number):number=>{
  const n=value??defaultValue;
  if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)throw new RangeError(`${key} must be a finite number in [${min},${max}]`);
  return n;
};
const pointCheck=(point:AnnotationPoint,context:string):void=>{
  if(!point||!['data','screen'].includes(point.space))throw new TypeError(`${context} must specify data or screen space`);
  for(const key of ['x','y'] as const){
    const v=point[key];
    if(typeof v!=='string'&&!(typeof v==='number'&&Number.isFinite(v)))throw new TypeError(`${context}.${key} must be a finite number or category string`);
    if(point.space==='screen'&&typeof v!=='number')throw new TypeError('Screen coordinates must be numbers');
  }
  if(point.yAxis!==undefined&&!['left','right'].includes(point.yAxis))throw new TypeError('Invalid annotation yAxis');
};
/** Validate before producing a frame; prevents partial geometry and huge labels. */
export function validateAnnotations(annotations:readonly ScientificAnnotation[]|undefined):void{
  if(annotations===undefined)return;
  if(!Array.isArray(annotations)||annotations.length>128)throw new RangeError('annotations must be an array of at most 128 entries');
  const ids=new Set<string>();
  const validColor=(v:string):boolean=>/^(#[a-f\d]{3,8}|[a-zA-Z]{2,24}|(?:rgb|rgba|hsl|hsla)\(\s*[\d.%\s,+-]+\))$/i.test(v);
  for(const a of annotations){
    if(!a||typeof a.id!=='string'||!a.id.trim()||a.id.length>128||ids.has(a.id))throw new TypeError('Annotation IDs must be unique nonempty strings of at most 128 characters');
    ids.add(a.id);
    if(a.color!==undefined&&(typeof a.color!=='string'||!validColor(a.color)))throw new TypeError('Invalid annotation color');
    if(a.type==='text'||a.type==='equation'||a.type==='significance'){
      pointCheck(a.at,a.id);if(typeof a.text!=='string'||a.text.length>1024)throw new TypeError('Annotation text must be a string of up to 1024 characters');
      if(a.anchor!==undefined&&!['start','middle','end'].includes(a.anchor))throw new TypeError('Invalid annotation anchor');
      bounded(a.fontSize,6,56,'fontSize',12);bounded(a.rotate,-360,360,'rotate',0);
      bounded(a.offsetX,-5000,5000,'offsetX',0);bounded(a.offsetY,-5000,5000,'offsetY',0);
      if(a.placement!==undefined&&!['fixed','auto'].includes(a.placement))throw new TypeError('Invalid annotation placement');
      if(a.placement==='auto'&&(a.rotate??0)!==0)throw new TypeError('Automatic placement does not support rotated labels');
    }else if(a.type==='arrow'){
      pointCheck(a.from,a.id);pointCheck(a.to,a.id);
      if(a.text!==undefined&&(typeof a.text!=='string'||a.text.length>1024))throw new TypeError('Arrow text must be a string of up to 1024 characters');
      bounded(a.headSize,2,40,'headSize',8);bounded(a.lineWidth,.2,12,'lineWidth',1.5);
      if(a.labelPlacement!==undefined&&!['fixed','auto'].includes(a.labelPlacement))throw new TypeError('Invalid arrow labelPlacement');
    }else if(a.type==='reference-line'){
      if(!['x','y','yRight'].includes(a.axis))throw new TypeError('Reference-line axis must be x, y, or yRight');
      if(typeof a.value!=='string'&&!(typeof a.value==='number'&&Number.isFinite(a.value)))throw new TypeError('Reference-line value must be numeric or categorical');
      if(a.text!==undefined&&(typeof a.text!=='string'||a.text.length>1024))throw new TypeError('Reference-line text must be a string of up to 1024 characters');
      bounded(a.lineWidth,.2,12,'lineWidth',1);
      if(a.labelPlacement!==undefined&&!['fixed','auto'].includes(a.labelPlacement))throw new TypeError('Invalid reference-line labelPlacement');
    }else throw new TypeError('Unsupported annotation type');
  }
}
function coordinates(at:AnnotationPoint,axes:ChartModel['coordinates']):Vec2 {
  if(at.space==='screen')return {x:at.x as number,y:at.y as number};
  if(!axes)throw new Error('Data-space annotation needs Cartesian chart coordinates');
  const y=at.yAxis==='right'?axes.yRight?.mapping:axes.y.mapping;
  if(!y)throw new Error('Annotation requested missing right Y axis');
  const px=axes.x.mapping.map(at.x),py=y.map(at.y);
  if(!Number.isFinite(px)||!Number.isFinite(py))throw new RangeError('Annotation point does not map to a finite chart coordinate');
  return {x:px,y:py};
}
/** Simple, stable collision avoidance for labels. Never changes data coordinates or data values. */
function makeLabelPlacer(theme:ThemeTokens,plot:Rect,measure?:TextMeasurer,size?:Size,existing:readonly SceneNode[]=[]){
  const occupied:Rect[]=[];
  const metrics=(text:string,font:string)=>measure?.(text,font)??{width:text.length*theme.fontSize*.55,ascent:theme.fontSize*.8,descent:theme.fontSize*.2};
  const bounds=(point:Vec2,text:string,font:string,anchor:'start'|'middle'|'end'):Rect=>{
    const m=metrics(text,font);
    return {x:point.x-(anchor==='middle'?m.width/2:anchor==='end'?m.width:0),y:point.y-m.ascent,width:m.width,height:m.ascent+m.descent};
  };
  const intersect=(a:Rect,b:Rect):number=>Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));
  const include=(node:SceneNode):void=>{
    if(node.kind==='group'){for(const child of node.children)include(child);return;}
    if(node.kind!=='text'||occupied.length>=1024)return;
    const rect=bounds(node.at,node.value,node.fontToken,node.anchor??'start');
    if(intersect(rect,plot)>0)occupied.push(rect);
  };
  for(const n of existing)include(n);
  const add=(pt:Vec2,text:string,font:string,anchor:'start'|'middle'|'end',auto:boolean,space:'data'|'screen'):Vec2=>{
    if(!auto){occupied.push(bounds(pt,text,font,anchor));return pt;}
    const limit=space==='screen'&&size?{x:4,y:4,width:size.width-8,height:size.height-8}:plot;
    const m=metrics(text,font),step=Math.max(12,m.ascent+m.descent+4),horizontal=Math.max(12,m.width/2+5);
    const offsets:readonly (readonly [number,number])[]=[
      [0,0],[0,-step],[0,step],[horizontal,0],[-horizontal,0],
      [horizontal,-step],[-horizontal,-step],[horizontal,step],[-horizontal,step],
      [0,-step*2],[0,step*2],[horizontal*2,0],[-horizontal*2,0]
    ];
    let best=pt,bestScore=Infinity;
    for(const [dx,dy] of offsets){
      const candidate={x:pt.x+dx,y:pt.y+dy};const rect=bounds(candidate,text,font,anchor);
      const ox=Math.max(0,limit.x-rect.x)-Math.max(0,rect.x+rect.width-(limit.x+limit.width));
      const oy=Math.max(0,limit.y-rect.y)-Math.max(0,rect.y+rect.height-(limit.y+limit.height));
      const adjusted={x:candidate.x+ox,y:candidate.y+oy};
      const adjustedRect=bounds(adjusted,text,font,anchor);
      // Overflow is reported in the score when the label cannot physically fit.
      const overflow=Math.max(0,adjustedRect.width-limit.width)+Math.max(0,adjustedRect.height-limit.height);
      const overlap=occupied.reduce((acc,rect)=>acc+intersect(adjustedRect,rect),0);
      const score=overlap*100+overflow*1000+Math.hypot(dx,dy)*.01;
      if(score<bestScore){best=adjusted;bestScore=score;}
      if(score===0)break;
    }
    occupied.push(bounds(best,text,font,anchor));return best;
  };
  return add;
}
export function annotationNodes(annotations:readonly ScientificAnnotation[]|undefined,axes:ChartModel['coordinates'],theme:ThemeTokens,measure?:TextMeasurer,size?:Size,existing:readonly SceneNode[]=[]):readonly SceneNode[]{
  validateAnnotations(annotations);
  if(!annotations?.length)return [];
  const output:SceneNode[]=[];
  const p=axes.plot;
  const place=makeLabelPlacer(theme,p,measure,size,existing);
  for(const a of annotations){
    const id=`annotation:${a.id}`,ink=a.color??theme.foreground;
    if(a.type==='text'||a.type==='equation'||a.type==='significance'){
      const pt=coordinates(a.at,axes),font=`${a.fontSize??(a.type==='significance'?theme.fontSize+2:theme.fontSize)}px ${theme.fontFamily}`;
      const anchor=a.anchor??'middle';
      const at=place({x:pt.x+(a.offsetX??0),y:pt.y+(a.offsetY??0)},a.text,font,anchor,a.placement==='auto',a.at.space);
      output.push({kind:'text',id,at,value:a.text,fill:ink,fontToken:font,
        anchor,...(a.rotate!==undefined?{rotate:a.rotate}:{})});
    }else if(a.type==='arrow'){
      const from=coordinates(a.from,axes),to=coordinates(a.to,axes),dx=to.x-from.x,dy=to.y-from.y;
      const length=Math.hypot(dx,dy),head=a.headSize??8;
      if(length<.001)throw new RangeError('Annotation arrow needs distinct endpoints');
      const ux=dx/length,uy=dy/length,nx=-uy,ny=ux;
      const a1={x:to.x-ux*head+nx*head*.5,y:to.y-uy*head+ny*head*.5};
      const a2={x:to.x-ux*head-nx*head*.5,y:to.y-uy*head-ny*head*.5};
      output.push({kind:'path',id,d:`M${from.x},${from.y} L${to.x},${to.y} M${a1.x},${a1.y} L${to.x},${to.y} L${a2.x},${a2.y}`,stroke:ink,strokeWidth:a.lineWidth??1.5});
      if(a.text){
        const font=`${theme.fontSize}px ${theme.fontFamily}`;
        output.push({kind:'text',id:`${id}:label`,value:a.text,at:place({x:(from.x+to.x)/2,y:(from.y+to.y)/2-7},a.text,font,'middle',a.labelPlacement==='auto',a.from.space==='screen'?'screen':'data'),fontToken:font,fill:ink,anchor:'middle'});
      }
    }else if(a.type==='reference-line'){
      const mapping=a.axis==='x'?axes.x.mapping:a.axis==='y'?axes.y.mapping:axes.yRight?.mapping;
      if(!mapping)throw new Error('Reference line requested missing right Y axis');
      const value=mapping.map(a.value);
      if(!Number.isFinite(value))throw new RangeError('Reference line must map to a finite chart coordinate');
      if(a.axis==='x'&&(value<p.x||value>p.x+p.width)||a.axis!=='x'&&(value<p.y||value>p.y+p.height))continue;
      const d=a.axis==='x'?`M${value},${p.y} L${value},${p.y+p.height}`:`M${p.x},${value} L${p.x+p.width},${value}`;
      output.push({kind:'path',id,d,stroke:ink,strokeWidth:a.lineWidth??1,...(a.dashed?{dash:[5,4]}:{})});
      if(a.text){
        const font=`${theme.fontSize}px ${theme.fontFamily}`,anchor=a.axis==='x'?'start':'end';
        const at=a.axis==='x'?{x:value+6,y:p.y+theme.fontSize+6}:{x:p.x+p.width-5,y:value-6};
        output.push({kind:'text',id:`${id}:label`,value:a.text,at:place(at,a.text,font,anchor,a.labelPlacement==='auto','data'),
          fill:ink,fontToken:font,anchor});
      }
    }
  }
  return output;
}

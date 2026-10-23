/** Browser-only deterministic PNG export of the renderer-independent scene. */
import type {SceneFrame} from '../core/types.js';
import {renderCanvasFrame} from '../renderers/canvas.js';
export interface PngOptions {readonly scale?:number}
export async function frameToPNG(frame:SceneFrame,doc:Document,options:PngOptions={}):Promise<Blob>{
  const scale=options.scale??1;
  if(!Number.isFinite(scale)||scale<.25||scale>4)throw new RangeError('PNG scale must be between 0.25 and 4');
  const width=Math.ceil(frame.size.width*scale),height=Math.ceil(frame.size.height*scale);
  if(!width||!height||width>16384||height>16384||width*height>25_000_000)throw new RangeError('PNG dimensions exceed supported export limits');
  const canvas=doc.createElement('canvas');canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Canvas 2D context unavailable for PNG export');
  renderCanvasFrame(ctx,{...frame,size:{...frame.size,dpr:scale}});
  return new Promise<Blob>((resolve,reject)=>{
    try{canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG encoding failed')),'image/png');}
    catch(error){reject(error);}
  });
}

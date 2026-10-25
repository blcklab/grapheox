/** Publication presets are framework-free design tokens, not journal compliance certifications. */
import type {ThemeTokens} from '../core/types.js';

export type PublicationPresetName='journal-single'|'journal-double'|'thesis'|'presentation';
export interface PublicationPreset {
  readonly name:PublicationPresetName;
  readonly columns:number;
  readonly panelWidth:number;
  readonly panelHeight:number;
  readonly gap:number;
  readonly background:string;
  readonly theme:ThemeTokens;
}
const theme=(fontFamily:string,fontSize:number,palette:readonly string[]):ThemeTokens=>Object.freeze({
  surface:'#ffffff',plotSurface:'#ffffff',foreground:'#161616',mutedForeground:'#444444',
  grid:'#d9d9d9',focus:'#205bba',palette:Object.freeze([...palette]),fontFamily,fontSize,
});
const printPalette=['#255da8','#c74734','#25836c','#a26f23','#765da0'];
const grayPalette=['#202020','#565656','#838383','#ababab'];
const presets:Readonly<Record<PublicationPresetName,PublicationPreset>>=Object.freeze({
  'journal-single':Object.freeze({name:'journal-single',columns:1,panelWidth:520,panelHeight:345,gap:18,background:'#ffffff',theme:theme('Arial, sans-serif',11,printPalette)}),
  'journal-double':Object.freeze({name:'journal-double',columns:2,panelWidth:525,panelHeight:350,gap:22,background:'#ffffff',theme:theme('Arial, sans-serif',11,printPalette)}),
  thesis:Object.freeze({name:'thesis',columns:2,panelWidth:560,panelHeight:390,gap:28,background:'#ffffff',theme:theme('Georgia, serif',12,grayPalette)}),
  presentation:Object.freeze({name:'presentation',columns:2,panelWidth:660,panelHeight:410,gap:28,background:'#ffffff',theme:theme('system-ui, sans-serif',15,printPalette)}),
});
/** Deterministic immutable tokens; callers can override size and layout through FigureOptions. */
export function getPublicationPreset(name:PublicationPresetName):PublicationPreset {
  if(!Object.prototype.hasOwnProperty.call(presets,name))throw new RangeError(`Unknown publication preset: ${String(name)}`);
  return presets[name];
}
export const publicationPresetNames=Object.freeze(Object.keys(presets) as PublicationPresetName[]);

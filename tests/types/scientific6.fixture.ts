import {composeSvgFigure,getPublicationPreset,inspectPublicationSvg,assertPublicationSvg} from '../../packages/grapheox/dist/figure/index.js';
import type {FigurePanel,FigureOptions,PublicationPresetName,PublicationSvgInspection} from '../../packages/grapheox/dist/figure/index.js';
import type {ScientificAnnotation} from '../../packages/grapheox/dist/scientific/index.js';
const marks:readonly ScientificAnnotation[]=[
  {id:'a',type:'equation',at:{space:'screen',x:10,y:25},text:'y=mx+b',placement:'auto'},
  {id:'r',type:'reference-line',axis:'yRight',value:5,labelPlacement:'auto',text:'5'},
];
void marks;
const name:PublicationPresetName='journal-single';
const preset=getPublicationPreset(name);
const panel:FigurePanel<{time:number;reading:number}>={data:[{time:0,reading:3}],spec:{layers:[{id:'line',type:'line',x:'time',y:'reading'}]}};
const opts:FigureOptions={preset:name,panelWidth:preset.panelWidth};
const svg=composeSvgFigure([panel],opts);
const result:PublicationSvgInspection=inspectPublicationSvg(svg);
assertPublicationSvg(svg);
void result;
// @ts-expect-error unknown preset should fail TypeScript
const invalid:PublicationPresetName='unknown';
void invalid;

import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const command=(exe,args,cwd=root)=>execFileSync(exe,args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
// Windows uses an npm.cmd shim that execFileSync cannot reliably launch directly.
// Invoke npm's JavaScript entry point with the running Node executable instead.
const nodeDir=dirname(process.execPath);
const npmCli=[
  process.env.npm_execpath,
  join(nodeDir,'node_modules','npm','bin','npm-cli.js'),
  join(nodeDir,'..','lib','node_modules','npm','bin','npm-cli.js'),
].find(path=>path && /\.[cm]?js$/i.test(path) && existsSync(path));
const npm=(args,cwd=root)=>{
  if(npmCli)return command(process.execPath,[npmCli,...args],cwd);
  if(process.platform==='win32')throw new Error('Cannot locate npm CLI. Run this check through `npm run check`, or reinstall npm alongside Node.js.');
  return command('npm',args,cwd);
};
const pkg=JSON.parse(npm(['pack','--dry-run','--json','-w','@blcklab/grapheox']));
const fileNames=pkg[0]?.files.map(file=>file.path)??[];
const must=['package.json','LICENSE','README.md','dist/index.js','dist/index.d.ts','dist/core/index.js','dist/core/index.d.ts','dist/themes/index.js','dist/themes/index.d.ts','dist/browser/index.js','dist/browser/index.d.ts','dist/renderers/index.js','dist/renderers/index.d.ts','dist/renderers/canvas.js','dist/renderers/canvas.d.ts','dist/renderers/picking.js','dist/motion/index.js','dist/interactions/index.js','dist/scientific/index.js','dist/scientific/index.d.ts','dist/streaming/index.js','dist/streaming/index.d.ts','dist/accessibility/data-table.js','dist/accessibility/data-table.d.ts','dist/export/png.js','dist/export/png.d.ts','dist/axes/readable.js','dist/polar/index.js','dist/polar/geometry.js','dist/polar/radial.js','dist/polar/radial.d.ts','dist/polar/faceted.js','dist/polar/faceted.d.ts','dist/figure/index.js','dist/figure/index.d.ts','dist/scientific/power-law.js','dist/bars/index.js','dist/bars/index.d.ts','dist/bars/layout.js','dist/curves/index.js','dist/curves/index.d.ts','dist/curves/layout.js','dist/areas/index.js','dist/areas/index.d.ts','dist/areas/stacked.js','dist/marks/symbols.js','dist/heatmap/index.js','dist/heatmap/index.d.ts','dist/heatmap/colors.js','dist/heatmap/geometry.js','dist/heatmap/matrix.js','dist/finance/index.js','dist/finance/index.d.ts','dist/finance/chart.js','dist/finance/aggregate.js','dist/statistics/index.js','dist/statistics/index.d.ts','dist/statistics/analysis.js','dist/statistics/geometry.js','dist/structures/index.js','dist/structures/index.d.ts','dist/structures/layout.js','dist/data/index.js','dist/data/index.d.ts','dist/data/prepare.js','dist/data/transforms.js'];
for(const file of must)if(!fileNames.includes(file))throw new Error(`Missing in npm tarball: ${file}`);
const forbidden=fileNames.filter(path=>!path.startsWith('dist/')&&!['package.json','LICENSE','README.md'].includes(path));
if(forbidden.length)throw new Error(`Unexpected published files: ${forbidden.join(', ')}`);
const tmp=mkdtempSync(join(tmpdir(),'grapheox-pack-'));
try {
  const output=JSON.parse(npm(['pack','--json','--pack-destination',tmp,'-w','@blcklab/grapheox']));
  mkdirSync(join(tmp,'consumer'));
  const archive=join(tmp,output[0].filename);
  npm(['install','--offline','--ignore-scripts','--no-audit','--no-fund',archive],join(tmp,'consumer'));
  const smoke=`import {createEngine,simpleSpec,createDataTable,serializeDataTableCSV} from '@blcklab/grapheox/core';
import {light} from '@blcklab/grapheox/themes';
import {createEngine as rootEngine,createChart,renderSvgToString as svgRoot} from '@blcklab/grapheox';
import {createSvgRenderer,renderSvgToString} from '@blcklab/grapheox/svg';
import {createCanvasRenderer} from '@blcklab/grapheox/canvas';
import {createChart as browserChart,frameToPNG} from '@blcklab/grapheox/browser';
import {createAnimationRunner} from '@blcklab/grapheox/motion';
import {zoomDomains} from '@blcklab/grapheox/interactions';
import {boxStatistics,histogram,linearRegression} from '@blcklab/grapheox/scientific';
import {StreamBuffer,createFrameBatcher} from '@blcklab/grapheox/stream';
import {sectorPath,containsSector,isRadialMark,polarPoint,facetedRadialChart} from '@blcklab/grapheox/polar';
import {composeSvgFigure} from '@blcklab/grapheox/figure';
import {powerLawRegression} from '@blcklab/grapheox/scientific';
import {makeBarLayout} from '@blcklab/grapheox/bars';
import {splinePoints,stepPoints} from '@blcklab/grapheox/curves';
import {stackedAreaRows} from '@blcklab/grapheox/areas';
import {correlationMatrix,createColorScale} from '@blcklab/grapheox/heatmap';
import {aggregateOHLC} from '@blcklab/grapheox/finance';
import {kernelDensity,normalQQ,empiricalCDF} from '@blcklab/grapheox/statistics';
import {buildHierarchy,buildFlow,timelineItems} from '@blcklab/grapheox/structures';
import {prepareData,aggregateRows} from '@blcklab/grapheox/data';
if(prepareData({data:{items:[{value:'2'}]}},{rows:'data.items',fields:{value:{path:'value',type:'number'}}})[0].value!==2)throw Error('M10.5 JSON data export failed');
if(aggregateRows([{group:'X',n:3}],[ 'group' ],{total:{field:'n',op:'sum'}})[0].total!==3)throw Error('M10.5 transforms export failed');
if(buildHierarchy({length:2,get:(i,k)=>[{id:'root',parent:null},{id:'leaf',parent:'root'}][i][k]??null,getNumeric:()=>null},{id:'id',parent:'parent'}).nodes.length!==2)throw Error('M10 hierarchy package export failed');
if(buildFlow({length:1,get:(i,k)=>({source:'A',target:'B',value:1})[k]??null,getNumeric:(i,k)=>k==='value'?1:null},'source','target','value').edges.length!==1)throw Error('M10 Sankey export failed');
if(typeof timelineItems!=='function')throw Error('M10 timeline export failed');
if(kernelDensity([1,2,3],{points:16}).length!==16||normalQQ([2,1]).length!==2||empiricalCDF([1,1,2]).length!==2)throw Error('M9 statistics exports failed');
const e=createEngine(); const rows=[{x:0,y:1},{x:1,y:2}];
const result=e.compile(simpleSpec('line','x','y'),{main:rows},{size:{width:300,height:200,dpr:1},measureText:s=>({width:s.length*7,ascent:10,descent:3})});
if(!result.frame.nodes.some(n=>n.id==='plot:marks')||!light.palette.length||typeof rootEngine!=='function'||typeof browserChart!=='function'||typeof createChart!=='function'||typeof createCanvasRenderer!=='function'||typeof createSvgRenderer!=='function'||typeof createAnimationRunner!=='function'||typeof zoomDomains!=='function'||boxStatistics([1,2,3]).median!==2||histogram([1,2,3],{bins:2}).length!==2||linearRegression([{x:0,y:1},{x:1,y:3}]).slope!==2||!renderSvgToString(result.frame).includes('<svg')||!svgRoot(result.frame).includes('<svg'))throw Error('Pack smoke failed');
if(!sectorPath({center:{x:0,y:0},innerRadius:0,outerRadius:20,startAngle:0,endAngle:Math.PI}).includes('A20')||!containsSector({center:{x:0,y:0},innerRadius:0,outerRadius:20,startAngle:0,endAngle:Math.PI},{x:0,y:10}))throw Error('M8.1 polar entry failed');
if(!isRadialMark('radar')||polarPoint({x:0,y:0},10,0).x!==10)throw Error('M8.4 packed radial exports failed');
const radar=e.compile({layers:[{id:'radar',type:'radar',category:'category',value:'value'}]}, {main:[{category:'A',value:1},{category:'B',value:2},{category:'C',value:3}]},{size:{width:300,height:200,dpr:1},measureText:s=>({width:s.length*7,ascent:10,descent:3})});if(!radar.frame.nodes.some(n=>n.id==='radial:marks'))throw Error('M8.4 packed radar failed');
const bars=makeBarLayout({id:'bars',type:'stacked-bar',x:'label',series:['a','b']},{length:1,get:(i,k)=>({label:'X',a:2,b:3})[k]??null,getNumeric:(i,k)=>({a:2,b:3})[k]??null});if(bars.extent[1]!==5)throw Error('M8.2 packed bars failed');
const curve=splinePoints([{x:0,y:0,index:0},{x:1,y:1,index:1},{x:2,y:0,index:2}]);
if(curve.xy.length<=6||stepPoints([{x:0,y:1,index:0},{x:1,y:2,index:1}]).xy.length!==6)throw Error('M8.3 packed curves failed');
const rowsArea=stackedAreaRows({id:'signed',type:'stacked-area',x:'label',series:['a','b']},{length:1,get:(i,k)=>({label:'X',a:2,b:-3})[k]??null,getNumeric:(i,k)=>({a:2,b:-3})[k]??null});
if(rowsArea[0].bands[1].low!==-3)throw Error('M8.3 packed area failed');
if(Math.abs(correlationMatrix([{a:1,b:2},{a:2,b:4}],['a','b'])[0].value-1)>1e-12 || !createColorScale([0,1]).map(.5).startsWith('#'))throw Error('M8.5 packed color/matrix exports failed');
const heat=e.compile({layers:[{id:'h',type:'heatmap',x:'x',y:'y',value:'value'}]},{main:[{x:'A',y:'B',value:3}]},{size:{width:300,height:200,dpr:1},measureText:s=>({width:s.length*7,ascent:10,descent:3})});if(!heat.frame.nodes.find(n=>n.id==='plot:marks').children.some(n=>n.kind==='cell-batch'))throw Error('M8.5 packed heatmap failed');
const fi=e.compile({layers:[{id:'price',type:'candlestick',x:'time',open:'open',high:'high',low:'low',close:'close'}]},{main:[{time:'Mon',open:2,high:5,low:1,close:4}]},{size:{width:300,height:200,dpr:1},measureText:s=>({width:s.length*7,ascent:10,descent:3})});if(!fi.frame.nodes.find(n=>n.id==='price:marks')?.children.some(n=>n.kind==='financial-batch'))throw Error('M8.6 packed financial chart failed');if(aggregateOHLC([{time:0,price:2},{time:1,price:3}],10)[0].close!==3)throw Error('M8.6 OHLC export failed');
const buffer=new StreamBuffer({maxPoints:2});buffer.appendBatch([{time:0,value:1},{time:1,value:2},{time:2,value:3}]);if(buffer.length!==2||buffer.get(0,'value')!==2||typeof createFrameBatcher!=='function')throw Error('Streaming pack smoke failed');
const table=createDataTable(simpleSpec('line','x','y'),{main:{length:1,get:(row,key)=>({x:1,y:2})[key]??null,getNumeric:(row,key)=>({x:1,y:2})[key]??null}},1);if(!serializeDataTableCSV(table).includes('dataId')||typeof frameToPNG!=='function')throw Error('M7 export smoke failed');e.dispose(); console.log('Packed consumer import verified');`;
  writeFileSync(join(tmp,'consumer','smoke.mjs'),smoke);
  command(process.execPath,['smoke.mjs'],join(tmp,'consumer'));
  console.log(`Package verification passed: ${fileNames.length} shipped files, packed Node ESM consumer passed.`);
}finally{rmSync(tmp,{recursive:true,force:true});}

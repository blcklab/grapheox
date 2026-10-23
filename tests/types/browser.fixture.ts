import {createChart,type BrowserChartOptions,type ChartHandle} from '../../packages/grapheox/dist/browser/index.js';
import {renderSvgToString,createCanvasRenderer,renderCanvasFrame,type SvgRenderOptions,type CanvasRenderOptions} from '../../packages/grapheox/dist/renderers/index.js';
interface Sample {month:string;value:number;lo:number;hi:number}
const input:BrowserChartOptions<Sample>={type:'line',data:[{month:'Jan',value:3,lo:2,hi:4}],x:'month',y:'value',theme:'auto',responsive:true,interactions:{zoom:true,pan:true,crosshair:true},animation:{duration:240,easing:'ease-out-cubic'}};
const canvasOptions:BrowserChartOptions<Sample>={...input,renderer:'canvas'};
const automatic:BrowserChartOptions<Sample>={...input,renderer:'auto'};
void canvasOptions;void automatic;
const layered:BrowserChartOptions<Sample>={data:{main:[{month:'Jan',value:3,lo:2,hi:4}]},theme:'dark',legend:true,layers:[{id:'a',type:'line',x:'month',y:'value',label:'Measurement',color:'#ee33ff'},{id:'band',type:'band',x:'month',y0:'lo',y1:'hi'}]};
declare const host:HTMLElement;
if(false){const chart:ChartHandle<Sample>=createChart(host,input);chart.setData({main:[{month:'Feb',value:4,lo:3,hi:5}]});chart.setTheme('dark');const selected:'svg'|'canvas'=chart.renderer;void selected;chart.render();chart.on('pointfocus',e=>{void e;});chart.zoomAt(1.2,{x:45,y:30});chart.panBy(10,-3);chart.resetZoom();void chart.viewport;chart.on('crosshairmove',evt=>{void evt.screen;});chart.destroy();}
void layered;void renderSvgToString;void createCanvasRenderer;void renderCanvasFrame;
const canvasRenderOptions:CanvasRenderOptions={ariaLabel:'Another chart'};void canvasRenderOptions;
const svgOptions:SvgRenderOptions={ariaLabel:'Sample chart',idPrefix:'sample-1'};void svgOptions;
// @ts-expect-error nonexistent data columns should reject at compile time
const bad:BrowserChartOptions<Sample>={type:'line',data:[],x:'wrong',y:'value'};void bad;

const scientificLayered:BrowserChartOptions<Sample>={data:[{month:'Jan',value:3,lo:2,hi:4}],layers:[{id:'err',type:'errorbar',x:'month',y:'value',low:'lo',high:'hi'}]};
void scientificLayered;

const liveOptions:BrowserChartOptions<{time:number;value:number}>={
  type:'line',data:[],x:'time',y:'value',renderer:'canvas',
  streaming:{maxPoints:500,windowMs:60_000,timeField:'time',maxFPS:30},
};
if(false){
  const live=createChart(host,liveOptions);
  const result=live.appendData({time:1000,value:5});
  live.appendBatch([{time:2000,value:8}]);live.pauseStream();live.resumeStream();live.flushStream();
  const len:number=live.streamStats().length;void len;void result;
  live.on('streamappend',event=>{void event.evicted;void event.dataId;});
  live.destroy();
}

const hardened:BrowserChartOptions<Sample>={...input,accessibility:{table:true,maxRows:24,description:'Measurements'}};
if(false){
  const chart=createChart(host,hardened);
  const csv:string=chart.toCSV({maxRows:100});void csv;
  const png:Promise<Blob>=chart.toPNG({scale:2});void png;
  const table=chart.accessibleData(25);void table.rows;void table.truncated;
  chart.destroy();
}

// M8.1 native polar chart: simple API with conventional name/value fields.
const donut:BrowserChartOptions<{name:string;value:number}>={
  type:'donut',data:[{name:'Engineering',value:65},{name:'Research',value:35}],
  innerRadius:.62,padAngle:2,startAngle:-90,theme:'scientific',renderer:'auto'
};
const polarLayers:BrowserChartOptions<{category:string;count:number}>={
  layers:[{id:'alloc',type:'pie',category:'category',value:'count',clockwise:false}],
  data:[{category:'A',count:15}],theme:'dark'
};
void donut;void polarLayers;
// @ts-expect-error type checks must reject missing category columns in polar layer specs.
const invalidPolar:BrowserChartOptions<{category:string;count:number}>={type:'donut',data:[],category:'missing',value:'count'};
void invalidPolar;

// M8.2 — advanced bar families are data driven and renderer-independent.
const groupedBars:BrowserChartOptions<{month:string;apples:number;oranges:number}>={
  type:'grouped-bar',x:'month',series:['apples','oranges'],data:[{month:'Jan',apples:12,oranges:8}],renderer:'auto',
};
const horizontalBars:BrowserChartOptions<{department:string;amount:number}>={
  type:'horizontal-bar',x:'department',y:'amount',data:[{department:'R&D',amount:-4}],
};
const waterfallBars:BrowserChartOptions<{stage:string;delta:number;isTotal:boolean}>={
  type:'waterfall',x:'stage',y:'delta',total:'isTotal',data:[{stage:'Start',delta:3,isTotal:false}],
};
void groupedBars;void horizontalBars;void waterfallBars;
// @ts-expect-error nonexistent series keys must reject at compile time
const invalidBars:BrowserChartOptions<{month:string;apples:number}>={type:'grouped-bar',x:'month',series:['nonexistent'],data:[]};
void invalidBars;

// M8.3 — renderer-neutral advanced Cartesian marks.
const spline:BrowserChartOptions<{time:number;signal:number}>={
  type:'spline',x:'time',y:'signal',data:[{time:0,signal:2}],renderer:'auto',
};
const stepped:BrowserChartOptions<{time:number;signal:number}>={
  type:'step-line',x:'time',y:'signal',stepPosition:'middle',data:[],
};
const bubble:BrowserChartOptions<{time:number;signal:number;magnitude:number}>={
  type:'bubble',x:'time',y:'signal',size:'magnitude',symbol:'diamond',minRadius:4,maxRadius:20,data:[],
};
const stackedArea:BrowserChartOptions<{time:number;a:number;b:number}>={
  type:'stacked-area',x:'time',series:['a','b'],data:[],
};
const diamondScatter:BrowserChartOptions<Sample>={type:'scatter',x:'month',y:'value',symbol:'diamond',radius:5,data:[]};
void spline;void stepped;void bubble;void stackedArea;void diamondScatter;
// @ts-expect-error bubbles must specify a size field
const missingBubbleSize:BrowserChartOptions<{x:number;y:number}>={type:'bubble',x:'x',y:'y',data:[]};
void missingBubbleSize;
// @ts-expect-error stacked-area requires series list
const missingAreaSeries:BrowserChartOptions<{x:number;y:number}>={type:'stacked-area',x:'x',data:[]};
void missingAreaSeries;
// @ts-expect-error non-existent key is rejected
const invalidBubbleSize:BrowserChartOptions<{x:number;y:number}>={type:'bubble',x:'x',y:'y',size:'not-a-key',data:[]};
void invalidBubbleSize;

// M8.4: simple radial APIs and headless composability remain strongly typed.
createChart('#radar-m84', {type:'radar', data:[{category:'Speed',value:72},{category:'Quality',value:87}],theme:'scientific'});
createChart('#polar-m84', {type:'polar-area', data:[{category:'A',value:15},{category:'B',value:45}],innerRadius:.2});
createChart('#bars-m84', {type:'radial-bar', data:[{category:'A',value:15}],maxValue:100});
createChart('#field-m84', {type:'radial-area', data:[{angle:0,value:12},{angle:180,value:8}]});

// M8.5 color-mapped heatmaps and composable matrices.
const heatmap:BrowserChartOptions<{day:string;hour:number;reading:number}>={
  type:'heatmap',data:[{day:'Mon',hour:8,reading:0.7}],
  x:'day',y:'hour',value:'reading',colors:{palette:'viridis',domain:[0,1]},cellGap:2,renderer:'auto'
};
const correlation:BrowserChartOptions<{x:string;y:string;value:number|null;n:number}>={
  type:'matrix',data:[{x:'A',y:'B',value:.5,n:20}],
  colors:{palette:'diverging',domain:[-1,1],center:0}
};
void heatmap;void correlation;
// @ts-expect-error unknown column must be rejected by heatmap's typed fields
const invalidHeat:BrowserChartOptions<{day:string;reading:number}>={type:'heatmap',x:'not-a-field',y:'day',value:'reading',data:[]};
void invalidHeat;

// M8.6: multi-series convenience, independently typed financial marks.
const three:BrowserChartOptions<{month:string;sales:number;costs:number;profit:number}>={
  type:'line',x:'month',series:['sales','costs','profit'],data:[{month:'Jan',sales:2,costs:1,profit:1}]
};
const finance:BrowserChartOptions<{time:string;open:number;high:number;low:number;close:number;volume:number}>={
  type:'candlestick',data:[{time:'Mon',open:2,high:4,low:1,close:3,volume:100}],
  x:'time',open:'open',high:'high',low:'low',close:'close',theme:'dark'
};
const dualFinance:BrowserChartOptions<{time:string;open:number;high:number;low:number;close:number;volume:number}>={
  layers:[{id:'p',type:'ohlc',x:'time',open:'open',high:'high',low:'low',close:'close'},
          {id:'v',type:'volume',x:'time',volume:'volume'}], data:[],
};
void three;void finance;void dualFinance;
// @ts-expect-error unknown multi-line field is not permitted
const invalidThree:BrowserChartOptions<{time:number;value:number}>={type:'line',x:'time',series:['wrong'],data:[]};
void invalidThree;
// @ts-expect-error invalid financial price column
const invalidFinance:BrowserChartOptions<{time:string;open:number;high:number;low:number;close:number}>={type:'candlestick',x:'time',open:'missing',high:'high',low:'low',close:'close',data:[]};
void invalidFinance;

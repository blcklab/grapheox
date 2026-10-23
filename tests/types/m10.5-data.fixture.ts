import {prepareData,createEngine,type ChartSpec,type ChartPlugin, type Row} from '../../packages/grapheox/dist/core/index.js';
import {createChart,type BrowserChartOptions} from '../../packages/grapheox/dist/browser/index.js';
import {aggregateRows,joinRows} from '../../packages/grapheox/dist/data/index.js';
const result=prepareData({data:{items:[{name:'Q1',metrics:{value:'12'}}]}},{rows:'data.items',fields:{period:'name',value:{path:'metrics.value',type:'number',required:true}}});
const grouped=aggregateRows(result,['period'],{revenue:{field:'value',op:'sum'}});
void grouped;void joinRows(result,result,'period','period');
const simple:BrowserChartOptions<{period:string;value:number}>={type:'line',data:[{period:'A',value:1}],x:'period',y:'value'};
declare const container:HTMLElement;
if(false){const chart=createChart(container,simple);chart.setSpec({type:'bar',x:'period',y:'value'});chart.update({spec:{type:'line',x:'period',series:['value']},data:[{period:'B',value:2}],theme:'dark'});chart.destroy();}
const plugin:ChartPlugin={id:'x',version:'1',apiVersion:1,setup(registry){registry.registerTransform('plugin:shift',view=>view);registry.registerInteraction('plugin:move',ctx=>({onKey(key){void key;ctx.readViewport();},dispose(){}}));}};
const spec:ChartSpec<Row>={layers:[{id:'x',type:'line',x:'period',y:'value'}],transforms:[{type:'plugin:shift'}],pluginInteractions:[{type:'plugin:move'}]};
const engine=createEngine({plugins:[plugin]});void engine.createInteractionControllers(spec,{chartId:'x',readViewport:()=>({x:0,y:0,width:1,height:1}),dispatch:()=>{}});engine.dispose();

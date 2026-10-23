import type {MarkSpec,SimpleChartSpec} from '../../packages/grapheox/src/core/types.js';
import {buildHierarchy,buildFlow,timelineItems} from '../../packages/grapheox/src/structures/index.js';
type Node = {id:string;parent:string|null;value:number};
const treemap:MarkSpec<Node>={id:'all',type:'treemap',idField:'id',parent:'parent',value:'value'};
const simple:SimpleChartSpec<Node>={type:'tree',idField:'id',parent:'parent'};
const sankey:SimpleChartSpec<{source:string;target:string;value:number}>={type:'sankey',source:'source',target:'target',value:'value'};
const timeline:SimpleChartSpec<{lane:string;start:number;end:number}>={type:'timeline',lane:'lane',start:'start',end:'end'};
void [treemap,simple,sankey,timeline,buildHierarchy,buildFlow,timelineItems];

export type * from './types.js';
export {createEngine, simpleSpec} from './engine.js';
export {createScale, domainForNumeric} from '../scales/scales.js';
export {dataView, DataStore} from '../data/view.js';
export {diffFrames, sceneFrame} from '../scene/scene.js';

export {createDataTable,serializeDataTableCSV} from '../accessibility/data-table.js';
export type {DataTableSnapshot,TabularRow} from '../accessibility/data-table.js';

export {splinePoints,stepPoints} from '../curves/index.js';
export {stackedAreaRows,stackedAreaNodes} from '../areas/index.js';

export {createColorScale,correlationMatrix} from '../heatmap/index.js';
export {aggregateOHLC} from '../finance/index.js';

export {prepareData,readPath,filterRows,sortRows,projectRows,aggregateRows,joinRows,pivotRows,unpivotRows} from '../data/index.js';

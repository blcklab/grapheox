/** M8.5: renderer-neutral compilation, SVG and Canvas charting. */
export * from './core/index.js';
export {createChart} from './browser/chart.js';
export {createAnimationRunner,interpolateFrames,easing} from './motion/timeline.js';
export type {AnimationOptions,FrameClock,EasingName} from './motion/timeline.js';
export {screenToData,dataToScreen,zoomDomains,panDomains} from './interactions/viewport.js';
export type {AxisSelection,ViewDomains,ChartCoordinates} from './interactions/viewport.js';
export type {BrowserChartOptions,ChartHandle} from './browser/chart.js';
export {renderSvgToString,createSvgRenderer} from './renderers/svg.js';
export type {SvgRenderOptions} from './renderers/svg.js';
export {createCanvasRenderer,renderCanvasFrame} from './renderers/canvas.js';
export type {CanvasRenderOptions} from './renderers/canvas.js';
export {builtInThemes,light,dark,scientific,minimal,validateTheme} from './themes/index.js';
export {StreamBuffer,createFrameBatcher} from './streaming/index.js';
export type {StreamOptions,StreamStats,AppendResult,StreamClock,FrameBatcher} from './streaming/index.js';

export {createDataTable,serializeDataTableCSV} from './accessibility/data-table.js';
export type {DataTableSnapshot,TabularRow} from './accessibility/data-table.js';
export {frameToPNG} from './export/png.js';
export type {PngOptions} from './export/png.js';

export {TAU,sectorPath,containsSector,validateSector,polarPoint,isRadialMark,radialChart} from './polar/index.js';

export {makeBarLayout,barNodes,advancedBarTypes} from './bars/layout.js';
export type {AdvancedBarMark,AdvancedBarType,BarLayout,BarSegment,BarOrientation} from './bars/layout.js';

export {stepPoints,splinePoints} from './curves/index.js';
export type {IndexedPoint,CurveGeometry} from './curves/index.js';
export {stackedAreaRows,stackedAreaNodes} from './areas/index.js';
export type {StackedAreaRow,StackedAreaMark} from './areas/index.js';

export {createColorScale,correlationMatrix,heatmapDomains,heatmapNodes} from './heatmap/index.js';
export {aggregateOHLC} from './finance/index.js';
export type {PriceTick,OHLCBar} from './finance/index.js';
export type {ColorScale,MatrixCell,HeatmapMark} from './heatmap/index.js';

export {silvermanBandwidth,kernelDensity,empiricalCDF,normalQuantile,normalQQ} from './statistics/analysis.js';
export type {DensityPoint,CDFPoint,QQPoint,DensityOptions} from './statistics/analysis.js';

export {buildHierarchy,buildFlow,timelineItems,hierarchyScene,sankeyScene,timelineScene} from './structures/index.js';
export type {Hierarchy,HierarchyNode,FlowGraph,FlowEdge,FlowNode,TimelineItem} from './structures/index.js';

export {prepareData,readPath,filterRows,sortRows,projectRows,aggregateRows,joinRows,pivotRows,unpivotRows} from './data/index.js';
export type {PrepareOptions,FieldMapping,FieldSelector,JsonPath,ValueType,AggregateOperation} from './data/index.js';

export {facetedRadialChart,validateFacetedRadialMark} from './polar/faceted.js';
export type {FacetedRadialMark} from './polar/faceted.js';

export {composeSvgFigure,getPublicationPreset,publicationPresetNames,inspectPublicationSvg,assertPublicationSvg} from './figure/index.js';
export type {FigurePanel,FigureOptions,PublicationPresetName,PublicationPreset,PublicationSvgInspection} from './figure/index.js';
export {powerLawRegression} from './scientific/power-law.js';
export type {PowerLawFit} from './scientific/power-law.js';

export {annotationNodes,validateAnnotations,publicationLegendNodes,validateLegend} from './scientific/index.js';
export type {ScientificAnnotation,AnnotationPoint,PublicationLegend,LegendEntry,LegendSymbol} from './scientific/index.js';

export {describe,quantile,boxStatistics,histogram,linearRegression,regressionLine} from './stats.js';
export type {DescriptiveStatistics,BoxStatistics,BoxOptions,HistogramBin,HistogramOptions,RegressionFit,XY} from './stats.js';

export {silvermanBandwidth,kernelDensity,empiricalCDF,normalQuantile,normalQQ} from '../statistics/analysis.js';
export type {DensityPoint,CDFPoint,QQPoint,DensityOptions} from '../statistics/analysis.js';

export {powerLawRegression} from './power-law.js';
export type {PowerLawFit} from './power-law.js';

export {annotationNodes,validateAnnotations} from './annotations.js';
export type {ScientificAnnotation,AnnotationPoint} from './annotations.js';
export {publicationLegendNodes,validateLegend} from './legends.js';
export type {PublicationLegend,LegendEntry,LegendSymbol} from './legends.js';

import {legendRows} from '../scientific/legends.js';
import type { ChartSpec, Rect, Size, TextMeasurer, ThemeTokens } from '../core/types.js';
export function createLayout(spec: ChartSpec, size: Size, measure: TextMeasurer, theme: ThemeTokens): Rect {
  if (![size.width,size.height,size.dpr].every(Number.isFinite) || size.width < 0 || size.height < 0 || size.dpr <= 0) {
    throw new RangeError('Size must have nonnegative width/height and positive DPR');
  }
  const sample = measure('0000', `${theme.fontSize}px ${theme.fontFamily}`);
  if (![sample.width,sample.ascent,sample.descent].every(Number.isFinite) || sample.width < 0 || sample.ascent < 0 || sample.descent < 0) throw new RangeError('TextMeasurer must return finite nonnegative metrics');
  const left = Math.max(54, 10 + sample.width + (spec.axes?.y?.title ? theme.fontSize + 10 : 0));
  const customLegend=typeof spec.legend==='object' ? spec.legend : undefined;
  const legendHeight=customLegend?14+(customLegend.title?theme.fontSize+11:0)+legendRows(customLegend)*(theme.fontSize+11):0;
  const bottom = Math.max(18, sample.ascent + sample.descent + 18 + (spec.axes?.x?.title ? theme.fontSize + 8 : 0)) + (customLegend?.position==='bottom'?legendHeight+8:0);
  const multiSeries=spec.layers.some(mark=>'series'in mark&&mark.series&&mark.series.length>1);
  const top = customLegend ? (customLegend.position==='bottom'?22:legendHeight+10) : spec.legend!==false && (spec.layers.length>1||multiSeries) ? 48 : 22;
  const secondary = spec.layers.some(mark=>mark.yAxis==='right');
  const right = secondary ? Math.max(66, 18 + sample.width + (spec.axes?.yRight?.title ? theme.fontSize + 10 : 0)) : 16;
  const x = Math.min(size.width, left), y = Math.min(size.height, top);
  return Object.freeze({x,y,width: Math.max(0, size.width-x-right), height: Math.max(0,size.height-y-bottom)});
}

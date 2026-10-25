# Dual Y-axes and shared domains

Grapheox can show scientific measurements with different units on one Cartesian chart. The secondary vertical axis is **not another chart**: its data, pixels, event IDs, legends and exports run through the regular renderer-neutral scene pipeline.

## One chart, two vertical scales

```ts
import {createChart} from '@blcklab/grapheox';

const chart = createChart('#study', {
  data: [
    { time: 0, removal: 10, uptake: 50 },
    { time: 5, removal: 40, uptake: 320 },
    { time: 10, removal: 72, uptake: 615 },
  ],
  layers: [
    { id: 'removal', type: 'line', x: 'time', y: 'removal', label: 'Removal', color: '#2669bf' },
    { id: 'uptake', type: 'line', x: 'time', y: 'uptake', yAxis: 'right', label: 'Uptake', color: '#e05e44' },
  ],
  axes: {
    x: { scale: { type: 'linear' }, title: 'Time', unit: 'min' },
    y: { scale: { type: 'linear', domain: [0, 100] }, title: 'Removal', unit: '%' },
    yRight: { scale: { type: 'linear', domain: [0, 800] }, title: 'Uptake', unit: 'mg/g' },
  },
  renderer: 'auto',
});

chart.setData(newRows);  // both scales reflect new data when auto-domained
chart.destroy();
```

`yAxis: 'right'` binds an individual supported layer to the right-side Y scale. All other marks remain left-bound by default; their behavior is unchanged. Either axis may have an explicit domain. If omitted, Grapheox independently infers and pads each domain. The right-side axis uses the same physical plot area; its labels and rotated title reserve their own margin.

**Supported on the right axis:** line, spline, step-line, scatter, bubble, area, band, errorbar and boxplot. Specialized charts (radial, financial, heatmap, stacked bars, KDE, treemaps, etc.) do **not** yet share this Cartesian axis mode. Both a left- and right-bound mark are required for a dual-axis chart. The secondary axis uses a built-in continuous scale (linear, time, log or symlog), not a categorical or plugin scale. If plotting units differ, use explicit axis titles and units.

Zoom, pan and reset now update both Y domains. The `screenToData()` convenience method continues to return left-axis coordinates; for right-axis conversions, the headless `ChartModel.coordinates.yRight.mapping` is available. Hover over a plotted series to inspect its original data rows.

Dual axes can make unrelated trends appear correlated; for publication, prefer small multiples with a shared domain when direct quantitative comparison is essential.

## Shared panel domains

`composeSvgFigure()` supports opt-in numeric-domain sharing for scientific figures:

```ts
import {composeSvgFigure} from '@blcklab/grapheox/figure';

const svg = composeSvgFigure([
  { title: 'Control', spec: controlSpec, data: controlRows },
  { title: 'Treatment', spec: treatmentSpec, data: treatmentRows },
], {
  columns: 2,
  sharedDomains: { x: true, y: true },
});
```

For panels with different units, set `domainGroup: 'efficiency'` (or another ID) on panels that belong together. Groups sharing the same axis must use the same scale type and unit. Numeric scales are currently supported; categorical domain sharing is not yet implemented. The composer uses two compilation passes and inserts explicit matching domains into each selected panel. Each SVG has independent clip IDs.

This is an **SVG export** API; it does not create a synchronized interactive browser dashboard. Use ordinary chart controllers and application state to synchronize interactive panels.

## Run the included examples

```bash
npm run build
node examples/publication/dual-axes.mjs
```

The script produces `.internal/scientific4-dual-axis.svg`, `.internal/scientific4-figure.svg`, and `.internal/scientific4-shared-domains.svg`. Values are synthetic; don't cite them as experimental results.

**Still planned:** journal-grade annotations, statistical letter placement, complex multi-part legends, interactive panel linking, and more publication templates.

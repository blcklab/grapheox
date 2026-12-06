# Dual Y-axes and shared domains

## Plot two units on one chart

Bind a layer to the right axis with `yAxis: 'right'`. Layers use the left axis by default.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#study', {
  data: [
    { time: 0, removal: 10, uptake: 50 },
    { time: 5, removal: 40, uptake: 320 },
    { time: 10, removal: 72, uptake: 615 },
  ],
  layers: [
    { id: 'removal', type: 'line', x: 'time', y: 'removal', label: 'Removal' },
    { id: 'uptake', type: 'line', x: 'time', y: 'uptake', yAxis: 'right', label: 'Uptake' },
  ],
  axes: {
    x: { scale: { type: 'linear' }, title: 'Time', unit: 'min' },
    y: { scale: { type: 'linear', domain: [0, 100] }, title: 'Removal', unit: '%' },
    yRight: { scale: { type: 'linear', domain: [0, 800] }, title: 'Uptake', unit: 'mg/g' },
  },
});
```

Include at least one layer on each side. The right axis supports line, spline, step-line, scatter, bubble, area, band, errorbar, and boxplot layers. Choose a built-in continuous scale (`linear`, `time`, `log`, or `symlog`). Omit `domain` to let Grapheox calculate the range from the layers on that axis.

Zoom, pan, and reset update both Y domains. `chart.screenToData()` returns left-axis coordinates. For right-axis conversions in a compiled chart model, use `model.coordinates.yRight.mapping`.

## Shared panel domains

Set `sharedDomains: { x: true, y: true }` in `composeSvgFigure()` to align X and left Y ranges across panels. Use `yRight: true` to share the right-side range when each panel has a right axis.

Every panel must have a continuous numeric scale for each shared axis. Panels in a group must have matching scale types and units. Set the same `domainGroup` on panels you want to compare and a different ID for panels with another unit.

[Multi-panel SVG example](scientific-figures.md#combine-charts-into-one-svg) ? [Runnable dual-axis example](../examples/publication/dual-axes.mjs)

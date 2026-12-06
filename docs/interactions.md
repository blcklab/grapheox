# Interactions and accessibility

## Add zoom and point selection

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'time',
  y: 'temperature',
  data: observations,
  interactions: { zoom: true, pan: true, crosshair: true },
  ariaLabel: 'Temperature over time',
  accessibility: { table: true, maxRows: 40 },
});

chart.on('pointactivate', ({ hit }) => {
  console.log('Original data row', hit.datumIndex);
});
```

SVG and Canvas support point selection. On charts with precise picking, `datumIndex` identifies the original row. Zoom and pan work on supported Cartesian scales. Donut and polar charts have their own selection behavior.

## Support keyboard and screen-reader use

Give each chart a clear title or `ariaLabel`. On compatible charts, users can zoom, pan, and reset with the keyboard. Chart animations follow reduced-motion preferences.

Charts mounted in an HTML container include an accessible data table by default. Set `accessibility.maxRows` to cap its size. For live charts, the table shows a subset of the rows still in the buffer. You can also export the chart's table data. [Exporting a chart](export.md)

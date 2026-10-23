# Interactions and accessibility

## Inspecting data

Enable compatible interactions in the chart specification:

```ts
const chart = createChart('#chart', {
  type: 'line', x: 'time', y: 'temperature', data: observations,
  interactions: { zoom: true, pan: true, crosshair: true },
  ariaLabel: 'Temperature over time',
  accessibility: { table: true, maxRows: 40 },
});

chart.on('pointactivate', ({ hit }) => {
  console.log('Original data row:', hit.datumIndex);
});
```

Pointer-based selection is normalized across SVG and Canvas and preserves original row indices where the chart family supports precise selection. Zoom/pan work on supported Cartesian scales; donut and polar charts have their own selection behavior.

## Keyboard and reduced motion

The browser controller offers keyboard zoom/pan/reset on applicable charts, and animations respect reduced-motion preferences. Give every meaningful chart a clear title or `ariaLabel` and use high-contrast palettes when possible.

## Accessible table

An optional HTML table exposes a bounded subset of the data behind the rendered figure. The table and CSV representation are useful alternatives when a visual shape alone does not communicate all values. Large live streams expose retained rather than already evicted rows.

Automated tests can't replace real assistive-technology checks. Before public deployment, verify keyboard paths and screen-reader output in the browsers you support.

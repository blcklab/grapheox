# Exporting a chart

## Export from the browser

```ts
const svg = chart.toSVG();
const png = await chart.toPNG({ scale: 2 });
const csv = chart.toCSV();
```

- `toSVG()` returns a vector image as a string.
- `toPNG()` returns an `image/png` Blob. `scale: 2` doubles both pixel dimensions.
- `toCSV()` returns the chart's table data as text and escapes spreadsheet formula prefixes.

## Export from Node.js

Use Node.js 22 or newer. Compile the chart with `createEngine()` from `@blcklab/grapheox/core` and pass its `frame` to `renderSvgToString()` from `@blcklab/grapheox/svg`. [Runnable SVG example](../examples/publication/dual-axes.mjs)

Use `composeSvgFigure()` to export several panels in one SVG. [Scientific publication figures](scientific-figures.md)

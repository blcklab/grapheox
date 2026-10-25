# Grapheox


**Data, beautifully understood.**

A framework-independent TypeScript visualization engine, with SVG/Canvas drawing, responsive themes, animation, streaming, statistical plots, complex-JSON preparation, and 39 built-in chart families.

```bash
npm install @blcklab/grapheox
```

Grapheox `0.2.0` adds scientific publication figures and annotation tooling to the 0.1.0 chart engine. The default installation uses npm’s `latest` dist-tag after publication.

## Quick example

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'month',
  series: ['sales', 'costs', 'profit'],
  data: [
    { month: 'Jan', sales: 120, costs: 80, profit: 40 },
    { month: 'Feb', sales: 180, costs: 100, profit: 80 },
  ],
  theme: 'auto',
  renderer: 'auto',
});

chart.setData(moreMonths);
chart.destroy();
```

Use `layers` instead of `series` when you need different datasets, colors, or chart marks together.

## Nested REST/JSON data

```ts
import { prepareData } from '@blcklab/grapheox/data';

const rows = prepareData(apiResponse, {
  rows: 'data.items',
  fields: {
    name: 'label',
    value: { path: 'metrics.total', type: 'number' },
  },
});
```

You can swap chart structures with `chart.setSpec(...)` or update specification, data, and theme together with `chart.update({ spec, data, theme })`.

## More than basic line charts

Choose from pie/donut, grouped and stacked bars, radar, polar, heatmap/matrix, candlestick and OHLC, violin and density, tree and treemap, Sankey, timeline, and more. Streaming charts can append records with `appendData()` and `appendBatch()`.

## Documentation

- [Getting started](https://github.com/blcklab/grapheox/blob/master/docs/getting-started.md)
- [Chart catalog](https://github.com/blcklab/grapheox/blob/master/docs/chart-types.md)
- [Complex JSON and transforms](https://github.com/blcklab/grapheox/blob/master/docs/data.md)
- [Dynamic charts](https://github.com/blcklab/grapheox/blob/master/docs/dynamic.md)
- [Full documentation](https://github.com/blcklab/grapheox/tree/master/docs)

## Modules

`@blcklab/grapheox` includes convenience chart APIs. Other public entrypoints include `/core`, `/browser`, `/svg`, `/canvas`, `/themes`, `/data`, `/statistics`, `/scientific`, `/stream`, `/motion`, `/interactions`, `/polar`, `/bars`, `/curves`, `/areas`, `/heatmap`, `/finance`, `/structures`, and `/figure`.

React, Vue, and other framework adapters are **separate packages**, not dependencies of Grapheox.

**Runtime:** Node.js >=22 for supported Node entrypoints; browser DOM features require a browser. **License:** MIT. [Source](https://github.com/blcklab/grapheox).

### Scientific annotations and publication figures

Use the JSON-safe `annotations` option for literal equations, significance letters, arrows and reference lines. Publication-style legends can be configured per Cartesian chart or across a composed SVG figure. The `@blcklab/grapheox/figure` export also supports reusable multi-panel scientific figures.

Publication presets and optional automatic annotation placement are available via `@blcklab/grapheox/figure`; see the repository documentation.

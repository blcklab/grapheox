# Grapheox

**Data, beautifully understood.**

Grapheox is a TypeScript charting library for dashboards, scientific plots, financial data, and interactive visualizations. Start with one chart, layer multiple series, or explore live data. It works in vanilla JavaScript or TypeScript: **no React or Vue required**.

- **39 built-in visualization families**, including line, bar, donut, radar, heatmap, candlestick, violin, Sankey, and timeline.
- **SVG and Canvas** rendering with a shared, renderer-neutral engine.
- **Live data** with bounded buffers, batching, and streaming controls.
- **Interactive charts** with animations, zoom/pan on compatible axes, and accessible data tables.
- **Modular, typed ESM exports** for the core, data utilities, statistics, and renderers.

> **Release: `@blcklab/grapheox@0.2.0`.** This version adds scientific publication figures, faceted radial bars, dual Y-axes, annotations, reusable legends, figure presets, and SVG export diagnostics. Framework adapters remain separate npm packages and must be tested against 0.2.0 independently.

## Install

```bash
npm install @blcklab/grapheox
```

This installs the latest stable release from npm after the `v0.2.0` tag is published. To try the repository before publishing, see **Develop locally** below.


## Interactive Scientific & Publication Gallery

Run `npm run build && npm run demo`, then open `http://localhost:4173` and scroll to the **Scientific & Publication Gallery** at the top. New panels include faceted radial comparisons with uncertainty intervals, nutrient profiles, dual-axis uptake studies, annotated power-law regression, and a downloadable multi-panel research figure. Use the global **SVG / Canvas / Auto** controls for mounted chart comparisons; the figure composer itself exports SVG with optional browser-generated PNG. All sample values are synthetic.

The original chart showcase and real-time telemetry remain below the new section. See [Scientific gallery guide](docs/scientific-gallery.md).

## Your first chart

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'month',
  series: ['revenue', 'costs', 'profit'],
  data: [
    { month: 'Jan', revenue: 120, costs: 80, profit: 40 },
    { month: 'Feb', revenue: 180, costs: 100, profit: 80 },
    { month: 'Mar', revenue: 240, costs: 130, profit: 110 },
  ],
  theme: 'auto',
  renderer: 'auto',
});

chart.setData(nextMonths); // update without remounting
chart.destroy();           // release event handlers/resources
```

Supply an element or selector that already exists in the browser DOM. `nextMonths` is your application's updated data.

## Complex JSON? No manual flattening required

```ts
import { createChart, prepareData } from '@blcklab/grapheox';

const response = { data: { monthly: [
  { month: 'Jan', results: { sales: '120' } },
  { month: 'Feb', results: { sales: '180' } },
] } };

const rows = prepareData(response, {
  rows: 'data.monthly',
  fields: { month: 'month', sales: { path: 'results.sales', type: 'number' } },
});

const chart = createChart('#chart', { type: 'bar', data: rows, x: 'month', y: 'sales' });
chart.setSpec({ type: 'line', x: 'month', y: 'sales' });
```

Paths are explicit and validated; Grapheox does not execute expressions from JSON.

## Documentation

Start with the **[documentation home](docs/README.md)** or jump straight to:

- [Installation and first chart](docs/getting-started.md)
- [All chart types](docs/chart-types.md)
- [JSON data and transformations](docs/data.md)
- [Dynamic charts and streaming](docs/dynamic.md)
- [Themes, rendering, and performance](docs/rendering.md)
- [Interactions and accessibility](docs/interactions.md)
- [Scientific and financial charts](docs/science-and-finance.md)
- [Scientific publication figures](docs/scientific-figures.md)
- [Publication presets and figure-quality checks](docs/publication-presets.md)
- [Export and server-side SVG](docs/export.md)
- [Plugins and extending Grapheox](docs/plugins.md)
- [Current limitations](docs/limitations.md)

## Develop locally

Requirements: Node.js **22 or newer** and npm. From the repository root:

```bash
npm ci
npm run check
npm run demo
```

Visit <http://localhost:4173> for the **chart gallery and scientific publication examples**. `npm run check` builds TypeScript, runs tests and fixtures, checks bounded streaming, verifies architecture separation, and installs the **packed npm package** into a temporary consumer. Run `npm pack --dry-run --json -w @blcklab/grapheox` to inspect exactly what npm would publish.

The GitHub repository has a private workspace root and a publishable `packages/grapheox/` workspace; only the latter is published. Documentation, showcase files, tests, and `.internal/` do **not** ship with the npm package.

Framework adapters (Vue, React, Angular, Svelte, and others) are **independent packages**, not bundled with this engine. Adapter versions compatible with Grapheox 0.2.0 require separate verification.

MIT licensed. Maintained by BLCKLAB. Source: <https://github.com/blcklab/grapheox>.

### Scientific 4: dual Y-axes and shared publication domains

Right-side Y scales are now supported on eligible Cartesian layers using `yAxis: 'right'` and `axes.yRight`. The SVG figure composer also supports `sharedDomains: {x:true, y:true}` for comparable numeric panel axes. See [scientific axis guide](docs/scientific-axes.md).

### Scientific annotations and publication legends

Annotation labels, equations, reference lines, arrows, and publication legends can now be configured in chart specs, while `composeSvgFigure()` supports a shared figure legend. See [Scientific annotation guide](docs/scientific-annotations.md).

### Publication presets and figure diagnostics

Publication presets, optional label collision avoidance, and SVG diagnostics help prepare reproducible research figures. See [publication presets](docs/publication-presets.md).

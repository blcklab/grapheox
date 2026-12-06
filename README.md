<p align="center">
  <img
    src="https://cdn.jsdelivr.net/gh/blcklab/grapheox@master/docs/logo.png"
    alt="Grapheox logo"
    width="110"
  />
</p>

# Grapheox

<p align="left">
  <img src="https://img.shields.io/npm/v/@blcklab/grapheox?style=flat-square" alt="npm version" />
  <img src="https://img.shields.io/npm/dm/@blcklab/grapheox?style=flat-square" alt="downloads" />
  <img src="https://github.com/blcklab/grapheox/actions/workflows/ci.yml/badge.svg?style=flat-square" alt="tests" />
  <img src="https://img.shields.io/github/license/blcklab/grapheox?style=flat-square" alt="license" />
</p>

Grapheox is a charting library for JavaScript and TypeScript. Use it for dashboards, live data, scientific figures, and financial charts. It draws in SVG or Canvas and works in a plain browser app.

## Install

```sh
npm install @blcklab/grapheox
```

## Draw a chart

Add `<div id="chart"></div>` to your page, then run this in your browser app.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'month',
  y: 'sales',
  data: [
    { month: 'Jan', sales: 120 },
    { month: 'Feb', sales: 180 },
    { month: 'Mar', sales: 155 },
  ],
});
```

Use `chart.setData(rows)` to update the values and `chart.destroy()` when you remove the chart.

## Explore Grapheox

| I want to | Guide |
| --- | --- |
| Set up my first chart | [Getting started](docs/getting-started.md) |
| Pick a chart type | [Chart catalog](docs/chart-types.md) |
| Plot nested JSON or live data | [Working with data](docs/data.md) and [Updating charts](docs/dynamic.md) |
| Build a figure for a paper | [Scientific publication figures](docs/scientific-figures.md) |
| Try the interactive examples | [Run the gallery locally](docs/scientific-gallery.md) |

[All guides](docs/README.md) ? [Changelog](CHANGELOG.md) ? [MIT license](LICENSE)

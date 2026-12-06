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

Grapheox draws interactive charts and publication figures in JavaScript or TypeScript. It supports SVG, Canvas, live data, and server-side SVG.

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

## Guides

- Add more series or combine different chart marks. [Chart catalog](https://github.com/blcklab/grapheox/blob/master/docs/chart-types.md)
- Map fields from a nested API response. [Working with data](https://github.com/blcklab/grapheox/blob/master/docs/data.md)
- Change a chart's type or stream new measurements. [Updating charts](https://github.com/blcklab/grapheox/blob/master/docs/dynamic.md)
- Save a chart as SVG, PNG, or CSV. [Exporting charts](https://github.com/blcklab/grapheox/blob/master/docs/export.md)
- Combine charts into one SVG for a paper. [Scientific publication figures](https://github.com/blcklab/grapheox/blob/master/docs/scientific-figures.md)

Use Node.js 22 or newer for server-side rendering. `createChart()` runs in a browser.

[All guides](https://github.com/blcklab/grapheox/tree/master/docs) ? [MIT license](https://github.com/blcklab/grapheox/blob/master/LICENSE)

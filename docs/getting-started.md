# Getting started

## Installation

Install the prerelease once it is available on npm:

```bash
npm install @blcklab/grapheox
```

Grapheox works without React, Vue, or any other UI framework.

## Draw a line chart

Add a container to your page:

```html
<div id="chart" style="height: 360px"></div>
```

Then create the chart after the element has mounted:

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'date',
  y: 'orders',
  data: [
    { date: 'Mon', orders: 24 },
    { date: 'Tue', orders: 36 },
    { date: 'Wed', orders: 29 },
  ],
  theme: 'auto',
  renderer: 'auto',
});
```

A single chart instance owns its browser listeners and rendering surface. Call `chart.destroy()` when the chart is no longer needed.

## Three lines without extra setup

Provide several fields to `series` instead of a single `y`:

```ts
const chart = createChart('#chart', {
  type: 'line', x: 'month',
  series: ['sales', 'costs', 'profit'],
  data: [
    { month: 'Jan', sales: 120, costs: 80, profit: 40 },
    { month: 'Feb', sales: 180, costs: 92, profit: 88 },
  ],
});

chart.setData(nextRows);
```

For individually controlled layers, use `layers: [{ id: 'sales', type: 'line', x: 'month', y: 'sales' }, ...]` instead.

## Next steps

- [Chart catalog](chart-types.md) to choose a chart.
- [Working with data](data.md) if your API responds with nested JSON.
- [Dynamic charts](dynamic.md) for live data and chart-type switching.
- [Rendering and themes](rendering.md) for SVG/Canvas and colors.

To develop Grapheox itself, run `npm ci`, `npm run check`, and `npm run demo` at the repository root.

# Getting started

## Install

```sh
npm install @blcklab/grapheox
```

Use these examples in a browser project that resolves npm imports. Grapheox works with JavaScript and TypeScript.

## Draw a line chart

Add a container to your page.

```html
<div id="chart"></div>
```

Run this code after the element is on the page.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#chart', {
  type: 'line',
  x: 'day',
  y: 'orders',
  data: [
    { day: 'Mon', orders: 24 },
    { day: 'Tue', orders: 36 },
    { day: 'Wed', orders: 29 },
  ],
});
```

The `x` and `y` options name fields in each data row. Replace the rows with `chart.setData(rows)`. Call `chart.destroy()` when you remove the chart.

## Draw several lines

Use `series` for several Y fields that share the same X field.

```ts
const sales = createChart('#chart', {
  type: 'line',
  x: 'month',
  series: ['online', 'retail'],
  data: [
    { month: 'Jan', online: 120, retail: 80 },
    { month: 'Feb', online: 180, retail: 92 },
  ],
});
```

Use this example in place of the first one. Use `layers` when you want to mix chart styles, customize each series, or plot different datasets. [Layering charts](plugins.md#combine-chart-layers)

- Find a chart for your data. [Chart catalog](chart-types.md)
- Pull values from an API response. [Working with data](data.md)
- Change the chart type or stream new rows. [Updating charts and live data](dynamic.md)

# Updating charts and live data

## Replace rows or change the chart type

Keep the chart instance and call an update method when your data or settings change.

```ts
chart.setData(newRows);
chart.setTheme('dark');
chart.setSpec({ type: 'bar', x: 'month', y: 'sales' });
```

`setData()` can animate changes on supported chart types. `setSpec()` preserves the chart element and event subscriptions. A valid spec redraws immediately and resets the affected view domains. An invalid spec leaves the current chart in place.

Use `update()` to change the spec, data, and theme together.

```ts
chart.update({
  spec: { type: 'line', x: 'month', series: ['sales', 'costs'] },
  data: nextRows,
  theme: 'scientific',
});
```

## Stream live measurements

Set `streaming` when you create the chart, then pass in a row or a batch as data arrives.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart<{ time: number; value: number }>('#sensor', {
  type: 'line',
  x: 'time',
  y: 'value',
  data: [],
  renderer: 'canvas',
  streaming: { maxPoints: 2000, timeField: 'time', windowMs: 60_000, maxFPS: 30 },
});

chart.appendData({ time: Date.now(), value: 27.3 });
chart.appendBatch([
  { time: Date.now(), value: 27.5 },
  { time: Date.now() + 1000, value: 27.6 },
]);
```

This example keeps up to 2,000 points within one minute of the newest timestamp and limits redraws to 30 frames per second. Grapheox stores incoming rows in a bounded buffer and redraws the retained window. Use `pauseStream()` and `resumeStream()` to control the stream.

Call `chart.destroy()` when you remove the chart. Close any WebSockets or other connections your app opened.

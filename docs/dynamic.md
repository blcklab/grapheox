# Updating charts and live data

Charts are **instances**, not one-shot images. Keep the instance and update what changes.

## Replace values

```ts
chart.setData(newRows);
chart.setTheme('dark');
```

`setData()` updates the existing chart and supports data-transition animation where that chart family allows it. You don't need to recreate the container.

## Change chart type or series

```ts
chart.setSpec({ type: 'bar', x: 'month', y: 'revenue' });
chart.setSpec({ type: 'line', x: 'month', series: ['revenue', 'profit'] });
```

The mounted drawing surface and chart subscriptions are preserved. Invalid specifications are rejected without replacing the previous chart. Successful structural changes redraw immediately and reset the affected view domains; **smooth cross-type morphing is not yet implemented**.

## Change everything together

```ts
chart.update({
  spec: { type: 'line', x: 'month', series: ['sales', 'costs'] },
  data: nextRows,
  theme: 'scientific',
});
```

## Stream live measurements

Turn streaming on when you create the chart:

```ts
const chart = createChart('#sensor', {
  type: 'line', x: 'time', y: 'value', data: [],
  renderer: 'canvas',
  streaming: { maxPoints: 2000, timeField: 'time', windowMs: 60000, maxFPS: 30 },
});

chart.appendData({ time: Date.now(), value: 27.3 });
chart.appendBatch([{ time: Date.now(), value: 27.5 }]);
chart.pauseStream();
chart.resumeStream();
chart.destroy();
```

Streaming uses a bounded ring buffer and coalesces redraw requests. **Ingestion is incremental; each visible frame still compiles the retained window.** Your application owns WebSockets, workers and network connections; close them when finished.

## Life cycle

Call `destroy()` on unmount. For browser resize, Grapheox can observe its container; explicit `resize()` is also available. Don't keep interacting with an instance after destruction.

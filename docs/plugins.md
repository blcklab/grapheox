# Plugins and chart layers

## Combine chart layers

Use `layers` to plot observations, a model, and an uncertainty band together. Put the band first so the points and line draw over it.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#experiment', {
  data: measurements,
  layers: [
    { id: 'range', type: 'band', x: 'time', y0: 'low', y1: 'high' },
    { id: 'model', type: 'line', x: 'time', y: 'predicted' },
    { id: 'points', type: 'scatter', x: 'time', y: 'observed' },
  ],
});
```

## Extend Grapheox

Plugins can register custom marks, scales, themes, data transforms, and interactions. Each engine owns its registrations. Your application registers the functions and the chart spec refers to them by ID.

Transforms run when the engine compiles a chart. Keep them lightweight for live data. Interaction controllers can handle pointer and keyboard events and are disposed when the chart is destroyed or reconfigured.

See the exported plugin types in `@blcklab/grapheox/core` and the repository examples. [Plugin tests](../packages/grapheox/tests/plugins.test.mjs)

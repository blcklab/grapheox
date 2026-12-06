# Annotations and legends

## Label a chart

Use `annotations` to show a threshold, fitted equation, significance letter, or arrow. Each annotation needs a unique ID.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#experiment', {
  type: 'line',
  x: 'time',
  y: 'removal',
  data: [
    { time: 0, removal: 12 },
    { time: 10, removal: 33 },
    { time: 20, removal: 52 },
  ],
  annotations: [
    { id: 'target', type: 'reference-line', axis: 'y', value: 50, text: 'Target', dashed: true },
    { id: 'group', type: 'significance', at: { space: 'data', x: 20, y: 52 }, text: 'a', offsetY: -14 },
    {
      id: 'increase',
      type: 'arrow',
      from: { space: 'data', x: 12, y: 45 },
      to: { space: 'data', x: 10, y: 33 },
      text: 'Faster removal',
    },
  ],
});
```

- Use `space: 'data'` to anchor a label to chart values. Add `yAxis: 'right'` to the point when it uses the right-side scale.
- Use `space: 'screen'` to position a label in CSS pixels from the chart's top-left corner, including on radial plots. Update those positions if the chart resizes.
- A `reference-line` can use `axis: 'x'`, `'y'`, or `'yRight'`. It appears when its value is in view.
- `equation` displays plain Unicode text. Pass the result of your own statistical test to a `significance` label.
- To let Grapheox look for open space for labels, enable automatic placement. [Automatic label placement](publication-presets.md#place-labels-automatically)

## Add a custom legend

Pass a `legend` object to a Cartesian chart or to `composeSvgFigure()` for one legend shared by all figure panels.

```ts
const legend = {
  title: 'Experimental treatments',
  position: 'bottom',
  boxed: true,
  columns: 2,
  items: [
    { label: 'Control', color: '#2669bf', symbol: 'line' },
    { label: 'Treatment', color: '#e05e44', symbol: 'diamond' },
  ],
} as const;
```

Available symbols are `line`, `square`, `circle`, `diamond`, and `triangle`. A legend can sit at the top or bottom. Labels that exceed their column width are shortened, so keep them brief or use fewer columns. For radial and other specialized charts, use a figure-level legend.

[Runnable annotation and legend example](../examples/publication/annotations.mjs)

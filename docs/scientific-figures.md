# Scientific publication figures

## Compare measurements with faceted radial bars

A faceted radial bar chart groups measurements into sectors. Bar length represents the value. Use a shared scale to compare values across sectors, or an independent scale to compare bars within each sector.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#research', {
  type: 'radial-faceted-bar',
  data: [
    { metric: 'Porosity', depth: '0-5 cm', treatment: 'A', value: 35, low: 32, high: 38 },
    { metric: 'Porosity', depth: '0-5 cm', treatment: 'B', value: 28, low: 26, high: 30 },
    { metric: 'Connectivity', depth: '0-5 cm', treatment: 'A', value: 2.8, low: 2.4, high: 3.1 },
  ],
  group: 'metric',
  category: 'depth',
  series: 'treatment',
  value: 'value',
  low: 'low',
  high: 'high',
  scaleMode: 'independent',
  centerLabel: 'Soil properties',
  theme: 'scientific',
});
```

Each group, category, and series combination must be unique. Grapheox skips missing values. If you include uncertainty bounds, provide both and keep them in the order `0 <= low <= value <= high`. Describe what the intervals represent in the caption.

| Option | What it controls |
| --- | --- |
| `scaleMode` | `independent` (default) gives each sector its own scale; `shared` uses one scale |
| `maxValue` | Sets the same explicit maximum for every sector |
| `colorBy` | Colors bars by series, category, or group |
| `startAngle`, `gapAngle`, `innerRadius` | Set rotation, spacing, and the size of the center opening |
| `showGrid`, `showCategoryLabels`, `centerLabel`, `valueUnit` | Control labels and grid lines |

Set `legend: false` to hide the default legend. Dense charts may hide long category labels. The underlying rows are still available in the chart's table and CSV export.

## Combine charts into one SVG

Use `composeSvgFigure()` from `@blcklab/grapheox/figure` in Node.js or in a browser. Each panel takes a chart spec with `layers` and its own data. The result is a single SVG string.

```ts
import { composeSvgFigure } from '@blcklab/grapheox/figure';

const svg = composeSvgFigure([
  {
    panelLabel: 'A',
    title: 'Control',
    spec: { layers: [{ id: 'control', type: 'line', x: 'time', y: 'value' }] },
    data: [{ time: 0, value: 2 }, { time: 5, value: 3 }],
  },
  {
    panelLabel: 'B',
    title: 'Treatment',
    spec: { layers: [{ id: 'treatment', type: 'line', x: 'time', y: 'value' }] },
    data: [{ time: 0, value: 2 }, { time: 5, value: 7 }],
  },
], {
  columns: 2,
  sharedDomains: { x: true, y: true },
});
```

Panels use independent scales by default. Use `sharedDomains` to give comparable panels the same range. [Shared panel domains](scientific-axes.md#shared-panel-domains)

## Fit a power law

`powerLawRegression()` fits `y = a * x^b` using ordinary least squares in log space. All X and Y values must be positive. Report which space your R? uses when sharing results (`rSquaredLog` or `rSquaredOriginal`).

```ts
import { powerLawRegression } from '@blcklab/grapheox/scientific';

const fit = powerLawRegression([
  { x: 1, y: 3.7 },
  { x: 2, y: 4.88 },
  { x: 3, y: 5.75 },
]);
const fittedLine = fit.sample(1, 3, 50);
```

Plot `fittedLine` as a line layer alongside the original points. Add the formatted equation and fit statistic as an annotation. [Annotations and legends](scientific-annotations.md)

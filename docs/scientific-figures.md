# Scientific publication figures

Grapheox can now draw **faceted radial bar charts** (circular sectors containing grouped measurements), fit power-law curves, and assemble existing plots into multi-panel SVG figures. These capabilities are included in Grapheox **0.2.0 and newer**.

## When to use faceted radial bars

Use them when measurements have multiple meaningful facets (for example soil properties, treatment groups, nutrients), and the circular arrangement genuinely helps comparison. Ordinary Cartesian grouped bars are usually easier to read. Never use circular bar *area* to claim the magnitude; the new mark encodes magnitude using **radial bar length**. Independent group scales aid within-group comparisons but not absolute comparisons between groups.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#research', {
  type: 'radial-faceted-bar',
  data: [
    { metric:'Porosity', depth:'0–5 cm', treatment:'MP', value:35, low:32, high:38 },
    { metric:'Porosity', depth:'0–5 cm', treatment:'NT', value:28, low:26, high:30 },
    { metric:'Connectivity', depth:'0–5 cm', treatment:'MP', value:2.8, low:2.4, high:3.1 },
  ],
  group: 'metric', category: 'depth', series: 'treatment', value: 'value',
  low: 'low', high: 'high', scaleMode: 'independent',
  innerRadius: 0.23, gapAngle: 5, centerLabel: 'Soil properties',
  theme: 'scientific', renderer: 'auto',
});

chart.setData(updatedMeasurements); // redraws without remounting
chart.destroy();
```

Every observation occupies one unique combination of `group + category + series`. Missing values are skipped; invalid values, duplicate keys, and reversed intervals raise an error. If supplied, `low` and `high` must be supplied together and must satisfy `0 <= low <= value <= high`. They are *displayed* intervals: the library does not infer whether they represent SD, SEM, or a confidence interval.

### Relevant options

- `scaleMode: 'independent' | 'shared'`: independent by default, or one common radial scale for all groups.
- `maxValue`: an explicit maximum for all groups (overrides automatic range inference).
- `colorBy: 'series' | 'category' | 'group'`: choose the color encoding.
- `startAngle`, `gapAngle`, `innerRadius`: control the radial layout.
- `showGrid`, `showCategoryLabels: 'auto' | true | false`, `centerLabel`, `valueUnit`: presentation.
- `legend: false` is available through the normal chart options.

Long category labels are automatically suppressed in dense charts; the original data remain available through chart interactions and accessible table/CSV. In scientific figures, include clear scale labels and describe intervals and units in the caption.

## Combine charts into a multi-panel figure

`composeSvgFigure` is a **headless** SVG composition helper. Each panel uses the existing Grapheox engine and can have a different chart type, axis scale, and dataset.

```ts
import { composeSvgFigure } from '@blcklab/grapheox/figure';

const svg = composeSvgFigure([
  { title: '(a) Porosity', spec: radialSpec, data: radialMeasurements },
  { title: '(b) Regression', spec: regressionSpec, data: { main: points, fit: fittedLine } },
  { title: '(c) Live experiment snapshot', spec: signalSpec, data: readings },
], { title: 'Study results', columns: 2, panelWidth: 650, panelHeight: 460 });
```

Each panel has an independent scale; they do **not** share domains or secondary axes. Figure composition currently exports SVG only. For browser interactivity, mount normal `createChart` instances; the compositor itself is not an interactive controller.

## Power-law regression

The optional scientific helper `powerLawRegression()` fits `y = a*x^b` via ordinary least squares in logarithmic space. It requires strictly positive x/y values. This method implicitly treats errors as multiplicative; it is **not a general nonlinear least-squares optimizer**. Report whether you use its `rSquaredLog` or `rSquaredOriginal`, because they measure different residual spaces.

```ts
import { powerLawRegression } from '@blcklab/grapheox/scientific';
const fit = powerLawRegression([{x:1,y:3.7},{x:2,y:4.88},{x:3,y:5.75}]);
const fittedLine = fit.sample(1,3,50); // use in an ordinary line layer
```

## Related chart foundations already in Grapheox 0.1.0

For multi-symbol scatter comparisons, compose multiple `scatter` layers with separate symbols and colors. For multi-line experimental plots, use `series` or separate line layers, optionally combined with `errorbar` or `band` layers. Existing scientific utilities include linear regression, quantiles, KDE and descriptive statistics.

## Still planned

True dual Y-axes within **one** plot, fine-grained significance-letter placement, arbitrary mathematical expression layout, vector arrows, constrained custom legends, shared-axis figure panels, and publication typography presets are **not implemented in this increment**. Complex example figures may require these next. We will add them to the core through reusable axis/annotation contracts, not special-case implementations.

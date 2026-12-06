# Scientific and financial charts

## Show measurements and uncertainty

Use `errorbar` for explicit intervals, `band` for shaded bounds, and `boxplot` or `violin` for distributions.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#uncertainty', {
  data: [
    { group: 'Control', mean: 8.3, low: 7.9, high: 8.8 },
    { group: 'Treatment', mean: 11.1, low: 10.6, high: 11.7 },
  ],
  layers: [
    { id: 'intervals', type: 'errorbar', x: 'group', y: 'mean', low: 'low', high: 'high' },
  ],
  theme: 'scientific',
});
```

Label what the bounds represent, such as a confidence interval or a measurement range. To compare several experiments in one exported SVG, use the figure composer. [Scientific publication figures](scientific-figures.md)

## Calculate statistics

`@blcklab/grapheox/scientific` includes regression, histogram, and descriptive statistics helpers. It uses sample variance and type-7 quantiles. `@blcklab/grapheox/statistics` includes kernel density, ECDF, and normal Q-Q helpers.

## Chart prices and volume

Use `candlestick` or `ohlc` for open, high, low, and close prices. Use `volume` for traded volume. To build bars from ticks, pass timestamp-ordered ticks and a bucket size in milliseconds to `aggregateOHLC()` from `@blcklab/grapheox/finance`.

```ts
import { createChart } from '@blcklab/grapheox';

const chart = createChart('#market', {
  type: 'candlestick',
  x: 'day',
  open: 'open',
  high: 'high',
  low: 'low',
  close: 'close',
  data: [
    { day: 'Mon', open: 20, high: 24, low: 18, close: 23 },
    { day: 'Tue', open: 23, high: 26, low: 21, close: 25 },
  ],
});
```

# Scientific and financial charts

Grapheox includes scientific, statistical and financial plots. Where correctness matters, use explicit fields and scales rather than relying on inferred semantics.

## Scientific plots

Use `errorbar` for known interval endpoints, `band` for a shaded lower/upper bound, and `boxplot` or `violin` for distributions. Density, empirical CDF, normal Q-Q, beeswarm, and ridgeline charts are also built in.

```ts
const chart = createChart('#uncertainty', {
  type: 'errorbar', x: 'group', y: 'mean', low: 'low', high: 'high',
  data: [
    { group: 'Control', mean: 8.3, low: 7.9, high: 8.8 },
    { group: 'Treatment', mean: 11.1, low: 10.6, high: 11.7 },
  ],
  theme: 'scientific',
});
```

Grapheox doesn't infer whether bounds represent confidence intervals, standard errors or measurement limits. Your application must label them correctly.

## Statistical helpers

`@blcklab/grapheox/scientific` provides regression, histograms, box statistics and descriptive statistics; `@blcklab/grapheox/statistics` provides kernel density estimates, ECDF and Q-Q helpers. Conventions include sample variance with Bessel's correction and type-7 quantiles. Check data assumptions before interpreting results.

## Financial plots

`candlestick`, `ohlc` and `volume` accept ordered financial records. A price-and-volume view can use aligned panels with separate vertical scales. `@blcklab/grapheox/finance` provides `aggregateOHLC()`.

```ts
const chart = createChart('#market', {
  type: 'candlestick',
  x: 'time', open: 'open', high: 'high', low: 'low', close: 'close',
  data: [{ time: 'Mon', open: 20, high: 24, low: 18, close: 23 }],
  theme: 'dark',
});
```

Grapheox is a charting engine, not a market feed or trading service. Your application provides market data and must verify its validity.

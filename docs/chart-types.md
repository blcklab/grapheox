# Chart catalog

There are **39 native mark families** in the 0.2.0 release. Several styles, such as histogram and regression, can be assembled from existing marks and scientific helpers instead of introducing duplicate chart engines.

## Everyday and business charts

| Chart `type` | Good for |
| --- | --- |
| `line` | Trends and multiple series |
| `spline` | Smoothed trend curves |
| `step-line` | Measurements that change at discrete boundaries |
| `scatter` | Relationships between two variables |
| `bubble` | Relationships with a third magnitude field |
| `bar` | Simple category comparisons |
| `grouped-bar` | Several series side by side |
| `stacked-bar` | Absolute contribution by category |
| `stacked-100-bar` | Relative contribution percentages |
| `horizontal-bar` | Rankings and long category names |
| `diverging-bar` | Positive/negative comparisons |
| `waterfall` | Cumulative changes with totals |
| `area` | Trends with filled regions |
| `stacked-area` | Series composition over time |
| `band` | Lower and upper bounds or uncertainty |
| `pie`, `donut` | Part-to-whole comparisons |

## Polar and statistical

| Chart `type` | Good for |
| --- | --- |
| `radar` | Several comparable scores by category |
| `polar-area` | Circular area-encoded magnitudes |
| `radial-bar` | Circular length-encoded magnitudes |
| `radial-faceted-bar` | Scientific circular bar panels with grouped categories and optional uncertainty intervals |
| `radial-area` | Directional/angular measurements |
| `boxplot` | Quartiles, whiskers and outliers |
| `errorbar` | Explicit uncertainty intervals |
| `violin` | Distribution shape by group |
| `beeswarm` | Individual observations by group |
| `density` | Gaussian kernel density estimates |
| `ecdf` | Empirical cumulative distribution |
| `qq` | Quantile comparison against normality |
| `ridgeline` | Several distributions in one view |

## Matrix, finance and structures

| Chart `type` | Good for |
| --- | --- |
| `heatmap`, `matrix` | Value grids, activity and correlations |
| `candlestick`, `ohlc` | Open/high/low/close price data |
| `volume` | Volume by time/category |
| `treemap` | Hierarchies sized by value |
| `tree` | Parent-child relationships |
| `sankey` | Directed, acyclic flows |
| `timeline` | Task/event intervals (numeric coordinates) |

## Example: donut chart

```ts
createChart('#chart', {
  type: 'donut',
  data: [
    { name: 'Engineering', value: 41 },
    { name: 'Research', value: 27 },
    { name: 'Other', value: 32 },
  ],
  theme: 'dark',
});
```

## Example: grouped bar

```ts
createChart('#chart', {
  type: 'grouped-bar', x: 'region', series: ['online', 'retail'],
  data: [
    { region: 'North', online: 25, retail: 18 },
    { region: 'South', online: 20, retail: 30 },
  ],
});
```

Charts share one rendering and event system. Some chart families have specialized data requirements and don't support Cartesian zoom or arbitrary mark combinations. See [Current limitations](limitations.md).

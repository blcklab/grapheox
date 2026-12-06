# Working with data

Start with an array of records. The chart's `x` and `y` options tell Grapheox which fields to read.

```ts
const rows = [
  { month: 'Jan', sales: 120 },
  { month: 'Feb', sales: 180 },
];
```

## Read a nested API response

Use `prepareData()` to pick fields and convert values before plotting.

```ts
import { prepareData } from '@blcklab/grapheox/data';

const response = {
  data: {
    monthly: [
      { month: 'Jan', metrics: { sales: '120' }, seen: '2026-01-01T00:00:00Z' },
      { month: 'Feb', metrics: { sales: '180' }, seen: '2026-02-01T00:00:00Z' },
    ],
  },
};

const rows = prepareData(response, {
  rows: 'data.monthly',
  fields: {
    month: 'month',
    sales: { path: 'metrics.sales', type: 'number', required: true },
    timestamp: { path: 'seen', type: 'date-ms' },
  },
});
```

`rows` points to the array. Each entry in `fields` names a column in the output and tells Grapheox where to find its value. Use `type: 'number'` for numeric strings and `type: 'date-ms'` to turn ISO timestamps with a time zone into milliseconds since the Unix epoch. Use an array path such as `['daily.results', 0, 'total']` for keys that contain dots or for array indices.

The mapper copies scalar values from the input. Use `required: true` to reject a missing path, or set `default` to fill missing values. Missing optional fields default to `null`.

## Filter, group, or reshape rows

Import these helpers from `@blcklab/grapheox/data`.

| Helper | What it does |
| --- | --- |
| `filterRows` | Keep rows that match a condition |
| `sortRows` | Order rows by selected fields |
| `projectRows` | Select fields |
| `aggregateRows` | Group rows and compute counts, sums, means, or extremes |
| `joinRows` | Combine datasets by a shared key |
| `pivotRows` / `unpivotRows` | Switch between wide and long formats |

```ts
import { aggregateRows } from '@blcklab/grapheox/data';

const totals = aggregateRows(
  [
    { region: 'North', sales: 10 },
    { region: 'North', sales: 30 },
    { region: 'South', sales: 20 },
  ],
  ['region'],
  { total: { field: 'sales', op: 'sum' } },
);
```

For large numeric datasets, Grapheox also accepts column data backed by typed arrays. To plot several datasets together, pass a named data object and set a `dataId` on each layer. [Layering charts](plugins.md#combine-chart-layers)

# Working with data

Grapheox accepts row objects, column-oriented collections, and typed arrays through its core data contracts. Simple rows are easiest for most apps:

```ts
const rows = [{ month: 'Jan', sales: 120 }, { month: 'Feb', sales: 180 }];
```

## Nested REST/JSON responses

You don't have to flatten every API result yourself. Map just the fields you need with `prepareData()`:

```ts
import { prepareData } from '@blcklab/grapheox/data';

const response = { data: { monthly: [
  { month: 'Jan', metrics: { sales: '120' }, seen: '2026-01-01T00:00:00Z' },
  { month: 'Feb', metrics: { sales: '180' }, seen: '2026-02-01T00:00:00Z' },
] } };

const rows = prepareData(response, {
  dataId: 'monthly',
  rows: 'data.monthly',
  fields: {
    month: 'month',
    sales: { path: 'metrics.sales', type: 'number', required: true },
    timestamp: { path: 'seen', type: 'date-ms' },
  },
});
```

`rows` selects an array. Each `fields` entry names the output field and its source path. Numeric strings require an explicit `number` conversion. `date-ms` accepts ISO timestamps with explicit time zones and returns epoch milliseconds. Paths may also be arrays for keys that contain dots or for numeric array indices.

For safety, this mapper rejects prototype-sensitive paths, inherited properties, accessors, invalid numeric values, and nested values mapped directly into scalar fields. It does not run JavaScript embedded in a response.

## Transformations

Import independent data helpers through `@blcklab/grapheox/data`:

| Helper | Use it when |
| --- | --- |
| `filterRows` | Keep matching rows |
| `sortRows` | Put rows in a predictable order |
| `projectRows` | Select fields for a chart |
| `aggregateRows` | Group rows and calculate count/sum/mean/min/max |
| `joinRows` | Combine datasets by a shared key |
| `pivotRows` / `unpivotRows` | Switch between wide and long data formats |

Example: group revenue by region:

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

The data preparation helpers produce owned scalar row snapshots; they are not a zero-copy solution for massive datasets. For large numeric sources, use the columnar/typed-array or bounded streaming paths.

For multiple datasets in one chart, the composable `layers` API can reference named `dataId`s. Data-transform plugins can be applied at compilation time when registered explicitly by your application.

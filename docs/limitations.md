# Chart behavior and limits

- `setSpec()` redraws immediately when switching chart types. Data updates can animate on supported chart types. [Updating charts](dynamic.md)
- `renderer: 'auto'` picks a renderer when the chart mounts. Create a new chart to choose again. [Renderers and themes](rendering.md)
- Streaming keeps a bounded window of rows and recompiles that window on each visible frame. [Live data](dynamic.md#stream-live-measurements)
- Zoom and pan are available on compatible Cartesian axes. Specialized chart types may use their own layout and interactions. [Interactions](interactions.md)
- Sankey data must describe a directed acyclic graph. Link selection uses the midpoint. Tree data must describe valid parent-child relationships.
- Timelines plot numeric start and end values. Convert dates to numbers before charting.

When reporting a problem, include a small dataset, chart spec, renderer, and the browser or Node.js version. [Report an issue](https://github.com/blcklab/grapheox/issues)

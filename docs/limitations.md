# Current limitations (alpha)

Grapheox is feature-rich, but it's still a **0.1.0 prerelease**. The following boundaries are deliberate or awaiting more validation:

- `prepareData` requires explicit paths and produces scalar snapshots. It does not infer arbitrary API schemas or convert nested objects into chart values automatically.
- A successful `setSpec()` change redraws the chart immediately; morphing between unrelated chart families is not yet supported.
- `renderer: 'auto'` selects a backend once at mount. It does not switch when streaming density increases.
- Streaming ingestion is incremental and memory bounded, but visual frames still recompile the visible window. It is not incremental GPU rendering.
- Cartesian zoom/pan do not apply to every polar, matrix or structural chart.
- Sankey currently requires a directed acyclic graph and performs midpoint-based link picking. Node trees require valid parent-child data.
- Timeline positions are numeric intervals, not automatically locale/time-zone-aware calendar objects.
- Some chart families have specialized layouts and cannot be freely mixed in one Cartesian plot.
- Browser-rendered output, screen reader behaviors, high-FPS streaming and platform-specific details require testing on supported browsers and devices. Simulated DOM tests and Node benchmarks are not substitutes.
- React and Vue integrations are planned but are **not bundled** with the core.

Please report reproducible issues with a minimal dataset and chart specification, browser and Node versions (where applicable), renderer choice, and expected result.

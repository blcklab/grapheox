# Changelog

## 0.2.0 — Scientific publication visualizations

This release builds on Grapheox 0.1.0 without changing the framework-independent architecture.

- Add `radial-faceted-bar` with grouped circular measurements, optional intervals, and per-facet or shared radial scales.
- Add the independent `/figure` export for multi-panel SVG composition, shared compatible numeric domains, and panel labels.
- Add `powerLawRegression()` for power-law fitting with documented log-space assumptions.
- Support independent right-side Y axes on compatible Cartesian layers, including zoom/pan and data-coordinate conversion.
- Add declarative scientific annotations, equations as literal text, significance labels, arrows, and reference lines.
- Add customizable chart and shared figure legends, publication presets, optional collision-aware label placement, and SVG quality diagnostics.
- Add an interactive Scientific & Publication Gallery, figure examples, and an HTTP regression test for demo module loading.
- Preserve existing M0–M10.5 chart, streaming, export, and interaction APIs, with added regression coverage.

**Scope:** Publication presets are starting points, not guarantees of a particular journal's requirements. Framework adapters are released independently and must be verified against Grapheox 0.2.0.

## 0.1.0 — First official release

Grapheox is a framework-agnostic TypeScript visualization engine. This first 0.x release includes:

- 38 visualization families, including Cartesian, polar, statistical, financial, hierarchy, and flow charts.
- SVG and Canvas rendering, dynamic chart specifications, animation, interactions, and themes.
- Live streaming with bounded buffers and batching.
- Safe nested JSON preparation, transforms, and multi-series charts.
- Accessible data tables and SVG, PNG, and CSV exports.
- Optional subpath exports for scientific, statistical, data, and rendering utilities.

React, Vue, and other framework adapters will be released as independent packages.

This is the first officially tagged release, not a 1.0.0 compatibility guarantee.

# Exporting a chart

The browser controller exposes SVG, PNG and CSV exports:

```ts
const svg = chart.toSVG();
const png = await chart.toPNG({ scale: 2 }); // image/png Blob
const csv = chart.toCSV();
```

`toSVG()` returns an SVG string suitable for saving or displaying. PNG export rasterizes a chart using the existing scene description; use a sensible `scale` and output dimensions to avoid excessively large images. `toCSV()` quotes fields and guards dangerous spreadsheet-formula prefixes.

For Node/server uses, the independent headless engine can compile a frame, and `renderSvgToString()` can serialize that frame without a browser DOM. Browser APIs that require a mounted element or Canvas context cannot be used directly in Node.

The public `files` allowlist publishes only compiled `dist/` artifacts plus `README.md`, `LICENSE`, and package metadata. Documentation, fixtures and internal reports remain in the source repository, not the npm tarball.

# Grapheox Playground

Interactive charts, scientific plots and live data.

- **Analytics Studio** — Explore synthetic observatory data with native SVG and Canvas charts.
- **Telemetry Observatory** — A bounded synthetic signal stream with pause, resume and adjustable amplitude.
- **Financial Observatory** — Inspect synthetic OHLC prices. No market feed or trading recommendations.
- **Radial Research Studio** — Compare grouped synthetic measurements and explicitly supplied uncertainty bounds.
- **Power-law Laboratory** — Fit positive synthetic measurements with the actual scientific regression helper.
- **Publication Composer** — Compose independent chart panels into a real SVG figure; inspect its source.
- **Data Mapping & Export** — Convert editable nested JSON into chart rows and inspect the SVG or CSV output.

All data are synthetic. This patch uses the public browser chart controller, figure composer, scientific helper and data mapper. The SVG source and CSV are inspectable in the sandbox; browser downloads are not required. For a screenshot, open Analytics Studio, select SVG and expand the preview. Scientific independent radial scales are for within-group comparisons.

## Local verification

```bash
node scripts/verify-principia-grapheox.mjs
CHECK_DIR=$(mktemp -d)
npm install --prefix "$CHECK_DIR" --no-save --ignore-scripts @blcklab/grapheox@0.2.0
node scripts/verify-principia-grapheox.mjs "$CHECK_DIR/node_modules"
```

Run every example in Principia before publishing portfolio screenshots. The static checks do not establish live package or browser compatibility.

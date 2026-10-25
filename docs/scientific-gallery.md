# Scientific & Publication Gallery

The browser gallery demonstrates Grapheox `0.2.0` scientific features without introducing another visualization engine. Build and launch using:

```sh
npm ci
npm run check
npm run demo
```

Open `http://localhost:4173` and visit **Scientific & Publication Gallery** near the top. It includes:

- **Faceted radial chart:** pore properties, depths, MP/NT treatments and explicit low/high intervals. Switch between independent and shared scales.
- **Nutrient profiles:** grouped radial bars for soil/root/stem/leaf values.
- **Dual axes:** removal (%) and capacity (mg/g) with separate Y axes, a threshold and an arrow.
- **Fitted response:** a log-space power-law fit, a plotted prediction series, an equation and R² label.
- **Multi-panel composer:** choose a publication preset, preview SVG, export SVG or browser-generated PNG. The two-panel comparison mode can share a Y domain because both panels use the same percentage unit.

Change measurements, toggle annotations, and switch the mounted charts between SVG, Canvas and Auto. The `composeSvgFigure()` output is **static SVG**, not an interactive chart instance. This distinction matters when building applications.

All displayed measurements are synthetic test values; they are not research findings. Independent radial scales require clear legends and should not be used to compare raw magnitudes between unlike properties. Power-law fitting assumes positive values and uses logarithmic-space OLS, not general nonlinear least squares. Significance letters in the demo are decorative and not calculated p-values.

To generate a standalone SVG from Node instead, run:

```sh
node examples/publication/presets.mjs
```

The browser demo source is in `examples/showcase/index.html` and `examples/showcase/scientific-gallery.js`. No runtime chart features were changed in this demo milestone. The gallery runs against the Grapheox 0.2.0 engine, while the npm package excludes demo assets.

## Blank chart troubleshooting

If the gallery panels appear blank, check the browser Network tab. The entry point at
`http://localhost:4173/` must load `/examples/showcase/scientific-gallery.js`
with HTTP **200**, and the built `/packages/grapheox/dist/` modules must also load.
The demo's HTTP route test runs automatically with `npm run check` to guard this.
A missing favicon or other asset should return HTTP **404**, not **500**.
If you upgraded from the previous ZIP, restart `npm run demo` and hard-refresh
the browser (`Ctrl+Shift+R` on Windows).

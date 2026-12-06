# Run the chart gallery

From a Grapheox checkout, use Node.js 22 or newer and run these commands at the repository root.

```sh
npm ci
npm run build
npm run demo
```

Open <http://localhost:4173>. The **Scientific & Publication Gallery** is at the top. The general chart showcase and live telemetry examples are below it.

- Compare grouped measurements and uncertainty intervals in faceted radial bars.
- See nutrient profiles as grouped radial bars and removal and uptake on separate Y-axes.
- Plot a fitted power-law curve alongside the original measurements.
- Preview a multi-panel figure, choose a preset, and download SVG or PNG.

Use the **SVG**, **Canvas**, and **Auto** controls to compare the interactive charts. The multi-panel preview comes from a static SVG export. All examples use synthetic data.

If the gallery is empty, run `npm run build`, restart `npm run demo`, and reload the page.

To generate a sample SVG from Node.js, run `node examples/publication/presets.mjs` after building. [Publication presets](publication-presets.md)

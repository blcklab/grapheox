# Renderers and themes

Grapheox uses a DOM-independent scene model rendered by SVG or Canvas 2D. Most apps should start with `renderer: 'auto'`.

```ts
createChart('#chart', {
  type: 'scatter', x: 'x', y: 'y', data: measurements,
  renderer: 'auto', theme: 'auto',
});
```

## Choosing a renderer

- **SVG:** crisp vector output, easy-to-inspect elements, and small-to-medium charts.
- **Canvas:** better suited to dense marks, large scatter series and heatmaps.
- **Auto:** selects a backend based on the initial chart scene; selection stays fixed for that instance.

The same chart specification drives both backends, but browser FPS is hardware- and data-dependent. If your data shape changes dramatically, create a new chart instance to reconsider automatic backend choice.

## Themes

Choose `light`, `dark`, `scientific`, `minimal`, or `auto`. `auto` follows browser color scheme. The theme system also supports custom tokens and scoped registration through the engine API.

```ts
chart.setTheme('scientific');
```

## Responsiveness and animation

Grapheox can respond to container sizing and limit crowded axis labels. Motion supports interruptible updates and respects reduced-motion settings. Graph-specific interactions (zoom, pan) apply only to compatible axes.

## Performance tips

Prefer Canvas for dense charts, cap streaming retention with `maxPoints`, keep transformations pure, and measure in the browsers you support. The repository includes Node benchmarks, but those are **not** browser FPS guarantees.

# Renderers and themes

## Choose a renderer

| Option | When to use it |
| --- | --- |
| `'svg'` | Vector graphics and chart elements you can inspect in the browser |
| `'canvas'` | Dense scatter plots, large heatmaps, or frequent redraws |
| `'auto'` | Choose based on the first chart scene and keep that renderer for the life of the chart |

Set `renderer` when you call `createChart()`. Both renderers use the same chart spec.

## Set a theme

Choose `light`, `dark`, `scientific`, `minimal`, or `auto`. The `auto` theme follows the browser's color scheme. You can also register custom themes on the engine.

```ts
chart.setTheme('scientific');
```

## Resize and animate

Grapheox can observe container size changes. Call `chart.resize()` when your app manages the size directly. The chart limits crowded axis labels and respects the browser's reduced-motion preference.

For a live chart, set a limit on the number of retained points and measure redraw performance with your real data. [Updating charts and live data](dynamic.md)

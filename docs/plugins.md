# Plugins and custom visualization behavior

Grapheox deliberately separates **the engine** from **framework adapters**. Plugins extend the independent engine, and the engine scopes each registration to its owner; there is no shared global chart registry.

## Core extensions

The plugin registry supports custom marks, scales, themes, data transforms and interactions through the public engine contracts. Registered data transforms can run during compilation; plugin interaction controllers receive scoped pointer/keyboard events and are disposed with the chart or updated configuration.

You can also compose ordinary layers without writing plugins:

```ts
createChart('#experiment', {
  data: measurements,
  layers: [
    { id: 'points', type: 'scatter', x: 'time', y: 'observed' },
    { id: 'model', type: 'line', x: 'time', y: 'predicted' },
    { id: 'range', type: 'band', x: 'time', y0: 'low', y1: 'high' },
  ],
});
```

Plugin configuration uses serializable IDs, while executable functions are registered by **trusted application code**, never evaluated from untrusted JSON. Transform operations are recomputed when the engine compiles, so avoid expensive work in high-frequency streams.

## Framework integrations

Future `@blcklab/grapheox-vue`, `@blcklab/grapheox-react`, and other adapters are **independently published npm packages**. They depend on `@blcklab/grapheox` public APIs and manage only lifecycle/prop integration—not duplicate renderers or chart algorithms.

function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

const measurements = ['Porosity', 'Retention', 'Connectivity'].flatMap((metric, g) =>
  ['Surface', 'Deep'].flatMap((depth, d) => ['Control', 'Treatment'].map((treatment, t) => {
    const value = 20 + g * 9 + d * 3 + t * 7;
    return { metric, depth, treatment, value, low: value - 2, high: value + 2 };
  })));

export function run({ module }) {
  const events = new AbortController();
  let chart;
  function render() {
    chart?.destroy();
    chart = module.createChart(element('plot'), {
      type: 'radial-faceted-bar', data: measurements,
      group: 'metric', category: 'depth', series: 'treatment', value: 'value', low: 'low', high: 'high',
      scaleMode: element('scale').value,
      innerRadius: Number(element('radius').value) / 100,
      gapAngle: Number(element('gap').value),
      centerLabel: 'Soil study', theme: 'scientific', renderer: 'svg',
    });
  }
  for (const id of ['scale', 'radius', 'gap']) element(id).addEventListener('input', render, { signal: events.signal });
  render();
  return () => { events.abort(); chart?.destroy(); };
}

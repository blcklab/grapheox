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

export function run({ imports }) {
  const events = new AbortController();
  function render() {
    const svg = imports.figure.composeSvgFigure([
      { title: '(a) Soil metrics', spec: { type: 'radial-faceted-bar', group: 'metric', category: 'depth', series: 'treatment', value: 'value', low: 'low', high: 'high' }, data: measurements },
      { title: '(b) Calibration signal', spec: { type: 'line', x: 'step', y: 'signal' }, data: Array.from({ length: 12 }, (_, i) => ({ step: i + 1, signal: 12 + Math.sqrt(i + 1) * 5 })) },
    ], { title: 'Synthetic research figure', columns: Number(element('columns').value), panelWidth: 530, panelHeight: 380 });
    const image = document.createElement('img');
    image.alt = 'Two independent research chart panels';
    image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    element('figure').replaceChildren(image);
    element('source').value = svg;
    element('status').textContent = `${svg.length.toLocaleString()} SVG characters`;
  }
  element('render').addEventListener('click', render, { signal: events.signal });
  element('columns').addEventListener('change', render, { signal: events.signal });
  render();
  return () => events.abort();
}

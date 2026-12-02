function element(id) {
  const node = document.getElementById(`grapheox-${id}`);

  if (!node) {
    throw new Error(`Missing Playground element: grapheox-${id}`);
  }

  return node;
}

const measurements = ['Porosity', 'Retention', 'Connectivity'].flatMap(
  (metric, groupIndex) => ['Surface', 'Deep'].flatMap(
    (depth, depthIndex) => ['Control', 'Treatment'].map(
      (treatment, treatmentIndex) => {
        const value = 20 + groupIndex * 9 + depthIndex * 3 + treatmentIndex * 7;

        return {
          metric,
          depth,
          treatment,
          value,
          low: value - 2,
          high: value + 2,
        };
      },
    ),
  ),
);

const calibration = Array.from({ length: 12 }, (_, index) => ({
  step: index + 1,
  signal: 12 + Math.sqrt(index + 1) * 5,
}));

export function run({ imports }) {
  const events = new AbortController();

  function render() {
    // The headless figure composer requires complete ChartSpec layers,
    // unlike the shorthand accepted by createChart().
    const panels = [
      {
        title: '(a) Soil metrics',
        data: measurements,
        spec: {
          layers: [
            {
              id: 'soil-metrics',
              type: 'radial-faceted-bar',
              group: 'metric',
              category: 'depth',
              series: 'treatment',
              value: 'value',
              low: 'low',
              high: 'high',
              scaleMode: 'independent',
              centerLabel: 'Soil study',
            },
          ],
        },
      },
      {
        title: '(b) Calibration signal',
        data: calibration,
        spec: {
          layers: [
            {
              id: 'calibration-signal',
              type: 'line',
              x: 'step',
              y: 'signal',
            },
          ],
          axes: {
            x: { scale: { type: 'linear' }, title: 'Step' },
            y: { scale: { type: 'linear' }, title: 'Signal' },
          },
        },
      },
    ];

    const svg = imports.figure.composeSvgFigure(panels, {
      title: 'Synthetic research figure',
      columns: Number(element('columns').value),
      panelWidth: 530,
      panelHeight: 380,
    });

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

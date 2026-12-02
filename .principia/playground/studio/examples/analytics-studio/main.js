function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

export function run({ module }) {
  const { createChart } = module;
  const events = new AbortController();
  let revision = 0;
  let chart;
  let share;

  function dataset() {
    return Array.from({ length: 12 }, (_, index) => ({
      month: String(index + 1).padStart(2, '0'),
      signal: Math.round(64 + 22 * Math.sin(index * 0.62 + revision) + index * 3),
      reference: Math.round(42 + 12 * Math.cos(index * 0.45 + revision) + index * 2),
    }));
  }

  function render() {
    chart?.destroy();
    share?.destroy();
    const data = dataset();
    const type = element('chart').value;
    const theme = element('theme').value;
    const renderer = element('renderer').value;
    const series = ['bar', 'area'].includes(type)
      ? { y: 'signal' }
      : { series: ['signal', 'reference'] };

    chart = createChart(element('plot'), {
      type, x: 'month', ...series, data, theme, renderer,
    });
    share = createChart(element('share'), {
      type: 'donut', theme, renderer,
      data: [
        { name: 'Signal', value: data.reduce((sum, row) => sum + row.signal, 0) },
        { name: 'Reference', value: data.reduce((sum, row) => sum + row.reference, 0) },
      ],
    });
    const values = data.map((row) => row.signal);
    element('total').textContent = String(data.length);
    element('peak').textContent = String(Math.max(...values));
    element('mean').textContent = (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
    element('status').textContent = `${type} · ${renderer} · ${theme}`;
  }
  for (const id of ['chart', 'theme', 'renderer']) {
    element(id).addEventListener('change', render, { signal: events.signal });
  }
  element('refresh').addEventListener('click', () => {
    revision++;
    render();
  }, { signal: events.signal });
  render();
  return () => { events.abort(); chart?.destroy(); share?.destroy(); };
}

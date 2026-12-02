function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

export function run({ module, imports }) {
  const events = new AbortController();
  let chart;
  element('json').value = JSON.stringify({ data: { monthly: ['Jan', 'Feb', 'Mar', 'Apr'].map((month, i) => ({ month, metrics: { sales: String(120 + i * 37) } })) } }, null, 2);
  function render() {
    try {
      const rows = imports.data.prepareData(JSON.parse(element('json').value), {
        rows: 'data.monthly', fields: { month: 'month', sales: { path: 'metrics.sales', type: 'number', required: true } },
      });
      if (chart) chart.setData(rows);
      else chart = module.createChart(element('plot'), { type: 'bar', x: 'month', y: 'sales', data: rows, theme: 'dark', renderer: 'svg' });
      element('rows').textContent = JSON.stringify(rows, null, 2);
      element('status').textContent = 'Data mapped successfully';
    } catch (error) { element('status').textContent = error.message; }
  }
  element('apply').addEventListener('click', render, { signal: events.signal });
  element('svg').addEventListener('click', () => { if (chart) element('export').value = chart.toSVG(); }, { signal: events.signal });
  element('csv').addEventListener('click', () => { if (chart) element('export').value = chart.toCSV(); }, { signal: events.signal });
  render();
  return () => { events.abort(); chart?.destroy(); };
}

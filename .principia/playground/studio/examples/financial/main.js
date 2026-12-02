function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

export function run({ module }) {
  const events = new AbortController();
  const data = [];
  let price = 100;
  let chart;

  function append() {
    const index = data.length;
    const open = price;
    const close = Math.round((open + Math.sin(index * 1.7) * 4 + 0.7) * 100) / 100;
    data.push({ time: String(index + 1), open, high: Math.max(open, close) + 2, low: Math.min(open, close) - 2, close });
    price = close;
  }
  for (let index = 0; index < 22; index++) append();

  function render() {
    chart?.destroy();
    chart = module.createChart(element('plot'), {
      type: element('chart').value, x: 'time', open: 'open', high: 'high', low: 'low', close: 'close',
      data: data.slice(-36), theme: element('theme').value, renderer: 'svg',
    });
    element('close').textContent = price.toFixed(2);
    element('count').textContent = String(data.length);
  }

  for (const id of ['chart', 'theme']) element(id).addEventListener('change', render, { signal: events.signal });
  element('next').addEventListener('click', () => { append(); render(); }, { signal: events.signal });
  render();
  return () => { events.abort(); chart?.destroy(); };
}

function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

export function run({ module }) {
  const chart = module.createChart(element('plot'), {
    type: 'line', x: 'time', y: 'value', theme: 'dark', renderer: 'canvas',
    data: Array.from({ length: 40 }, (_, i) => ({ time: i, value: 50 + 12 * Math.sin(i / 6) })),
    streaming: { maxPoints: 240, maxFPS: 30 },
  });
  const events = new AbortController();
  let timer = null;
  let sample = 40;

  function stop() {
    clearInterval(timer);
    timer = null;
    chart.pauseStream();
    element('toggle').textContent = 'Start stream';
    element('status').textContent = 'Paused';
  }

  function start() {
    chart.resumeStream();
    timer = setInterval(() => {
      const amplitude = Number(element('amplitude').value);
      chart.appendData({ time: sample, value: 50 + amplitude * Math.sin(sample / 6) });
      element('count').textContent = String(++sample);
    }, Number(element('interval').value));
    element('toggle').textContent = 'Pause stream';
    element('status').textContent = 'Streaming locally';
  }

  element('toggle').addEventListener('click', () => timer === null ? start() : stop(), { signal: events.signal });
  element('interval').addEventListener('change', () => { if (timer !== null) { stop(); start(); } }, { signal: events.signal });
  return () => { clearInterval(timer); events.abort(); chart.destroy(); };
}

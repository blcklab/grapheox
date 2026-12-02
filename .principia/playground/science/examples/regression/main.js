function element(id) {
  const node = document.getElementById('grapheox-' + id);
  if (!node) throw new Error(`Missing Playground element: grapheox-${id}`);
  return node;
}

export function run({ module, imports }) {
  const events = new AbortController();
  let chart;
  function render() {
    const exponent = Number(element('exponent').value) / 100;
    const noise = Number(element('noise').value) / 100;
    const points = Array.from({ length: 18 }, (_, i) => {
      const x = i + 1;
      return { x, y: 3 * x ** exponent * (1 + noise * Math.sin(i * 1.9)) };
    });
    const fit = imports.science.powerLawRegression(points);
    const rows = points.map(({ x, y }) => ({ x, measured: y, fitted: fit.sample(x, x + 0.0001, 2)[0].y }));
    chart?.destroy();
    chart = module.createChart(element('plot'), { type: 'line', x: 'x', series: ['measured', 'fitted'], data: rows, theme: 'scientific', renderer: 'svg' });
    element('r2').textContent = Number(fit.rSquaredLog).toFixed(3);
    element('original').textContent = Number(fit.rSquaredOriginal).toFixed(3);
  }
  for (const id of ['exponent', 'noise']) element(id).addEventListener('input', render, { signal: events.signal });
  render();
  return () => { events.abort(); chart?.destroy(); };
}

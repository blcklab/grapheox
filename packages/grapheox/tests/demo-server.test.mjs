import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createDemoServer } from '../../../scripts/serve-demo.mjs';

// Exercise real HTTP routes: node --test doesn't execute inline HTML modules.
test('browser demo resolves scientific gallery and all imported engine modules', async () => {
  const server = createDemoServer();
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const { port } = server.address();
    const origin = `http://127.0.0.1:${port}`;
    const get = async pathname => fetch(new URL(pathname, origin));
    const documentResponse = await get('/');
    assert.equal(documentResponse.status, 200);
    const html = await documentResponse.text();
    assert.match(html, /from ['"]\/examples\/showcase\/scientific-gallery\.js['"]/);
    assert.match(html, /href="\/examples\/showcase\/favicon\.svg"/);

    const gallery = await get('/examples/showcase/scientific-gallery.js');
    assert.equal(gallery.status, 200);
    assert.match(gallery.headers.get('content-type'), /javascript/);
    assert.match(await gallery.text(), /export function mountScientificGallery/);

    for (const module of [
      '/packages/grapheox/dist/index.js',
      '/packages/grapheox/dist/figure/index.js',
      '/packages/grapheox/dist/scientific/index.js',
    ]) {
      const response = await get(module);
      assert.equal(response.status, 200, `${module} must load`);
      assert.match(response.headers.get('content-type'), /javascript/);
    }

    const favicon = await get('/examples/showcase/favicon.svg');
    assert.equal(favicon.status, 200);
    assert.match(favicon.headers.get('content-type'), /image\/svg\+xml/);
    assert.equal((await get('/favicon.ico')).status, 404);
    assert.equal((await get('/scientific-gallery.js')).status, 404);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const types = {
  '.js': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
};

/** Serve demo assets directly from the workspace, including built package modules. */
export function createDemoServer() {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const pathname = decodeURIComponent(url.pathname === '/' ? '/examples/showcase/index.html' : url.pathname);
      const target = resolve(root, pathname.slice(1));
      if (target !== root && !target.startsWith(root + sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!(await stat(target)).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const content = await readFile(target);
      res.writeHead(200, {
        'Content-Type': types[extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(content);
    } catch (error) {
      const code = error?.code;
      const status = code === 'ENOENT' || code === 'ENOTDIR' || code === 'EISDIR' ? 404
        : error instanceof URIError ? 400 : 500;
      res.writeHead(status);
      res.end(status === 404 ? 'Not found' : status === 400 ? 'Bad request' : 'Server error');
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  createDemoServer().listen(port, () => console.log(`Grapheox demo: http://localhost:${port}`));
}

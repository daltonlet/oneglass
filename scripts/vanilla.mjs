// Serve the TypeScript playground as native browser modules, including its module worker.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { publication } from '../playground/publication.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.PORT ?? 4173);
/** The site's clip and picture. Safari plays a video only from a server that answers for parts of it. */
async function media(route, req, res) {
  const body = await readFile(path.join(root, 'apps/site/public', route));
  const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '') ?? [];
  const start = Number(from ?? 0),
    end = Math.min(body.length - 1, to ? Number(to) : Infinity);
  const headers = { 'Content-Type': route.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
  if (from) headers['Content-Range'] = `bytes ${start}-${end}/${body.length}`;
  res.writeHead(from ? 206 : 200, headers).end(body.subarray(start, end + 1));
}
http
  .createServer(async (req, res) => {
    try {
      const route = new URL(req.url, 'http://localhost').pathname;
      if (/^\/media\/[\w-]+\.(mp4|jpg)$/.test(route)) return await media(route, req, res);
      let file =
        route === '/'
          ? 'playground/index.html'
          : route === '/lab.css'
            ? 'playground/lab.css'
            : route.slice(1);
      if (!/^(playground|packages\/oneglass\/(src|dist))\/[\w./-]+$/.test(file) || file.includes('..')) {
        res.writeHead(404).end();
        return;
      }
      if (!path.extname(file)) file += '.ts';
      const source = await readFile(path.join(root, file), 'utf8'),
        ext = path.extname(file);
      if (!['.ts', '.mjs', '.js', '.html', '.css'].includes(ext)) {
        res.writeHead(404).end();
        return;
      }
      const body =
        ext === '.ts'
          ? ts.transpileModule(source, {
              compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
            }).outputText
          : file === 'playground/index.html'
            ? source.replace('<!-- publication -->', publication('/playground/studies.html'))
            : source;
      res
        .writeHead(200, {
          'Content-Type':
            ext === '.ts' || ext === '.mjs' || ext === '.js' ? 'text/javascript' : ext === '.css' ? 'text/css' : 'text/html',
          'Cache-Control': 'no-store',
        })
        .end(body);
    } catch {
      res.writeHead(404).end();
    }
  })
  // HOST=0.0.0.0 serves the playground to a phone on the same network.
  .listen(port, process.env.HOST ?? '127.0.0.1', () =>
    console.log('TypeScript playground at http://' + (process.env.HOST ?? '127.0.0.1') + ':' + port),
  );

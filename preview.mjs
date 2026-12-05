import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = fileURLToPath(new URL('dist/', import.meta.url));
const prefix = process.env.BASE_PATH?.replace(/^\/*|\/*$/g, '') || '';
const mount = prefix ? '/' + prefix : '';
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
try { await stat(path.join(dist, 'index.html')); } catch { throw new Error('請先執行 npm run build。'); }
createServer(async (req, res) => {
  try {
    const address = new URL(req.url, 'http://localhost');
    if (mount && address.pathname !== mount && !address.pathname.startsWith(mount + '/')) throw new Error('outside mount');
    const pathname = decodeURIComponent(address.pathname.slice(mount.length));
    let file = path.resolve(dist, '.' + (pathname || '/'));
    if (file !== path.resolve(dist) && !file.startsWith(dist)) throw new Error('outside dist');
    if ((await stat(file)).isDirectory()) {
      if (!address.pathname.endsWith('/')) {
        res.writeHead(308, { Location: address.pathname + '/' + address.search }).end();
        return;
      }
      file = path.join(file, 'index.html');
    }
    if (!(await stat(file)).isFile()) throw new Error('not file');
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    const stream = createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () =>
  console.log(`Preview path: ${mount}/`));

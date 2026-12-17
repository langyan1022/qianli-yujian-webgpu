// Local HTTPS preview for WebGPU. Only expose the packaged game on the
// selected adapter, with the certificate passed in by lan-preview.ps1.
import { readFileSync, accessSync } from 'node:fs';
import { createServer } from 'node:http';
import { BlockList, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const host = process.argv[2];
const adapter = Object.values(networkInterfaces()).flat()
  .find(n => n.address === host && n.family === 'IPv4' && !n.internal);
if (!adapter?.cidr) throw Error('指定的局域网 IPv4 地址当前不可用');
const lan = new BlockList();
const network = host.split('.').map((part, i) => part & adapter.netmask.split('.')[i]).join('.');
lan.addSubnet(network, Number(adapter.cidr.split('/')[1]));

const root = fileURLToPath(new URL('../', import.meta.url));
accessSync(new URL('../dist/index.html', import.meta.url));
const pfx = Buffer.from(readFileSync(0, 'utf8').trim(), 'base64');
const origin = 'https://' + host;

function allow(req, res, next) {
  const remote = req.socket.remoteAddress;
  const authority = req.headers[':authority'] ?? req.headers.host;
  if (!isIPv4(remote) || !lan.check(remote) ||
      ![host, host + ':443', host + ':80'].includes(authority)) {
    res.writeHead(403).end();
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  next();
}

const server = await preview({
  root, configFile: false, appType: 'mpa',
  plugins: [{
    name: 'local-game-preview',
    configurePreviewServer(server) { server.middlewares.use(allow); },
  }],
  preview: {
    host, port: 443, strictPort: true, open: false, cors: false, https: { pfx },
    headers: { 'X-Frame-Options': 'SAMEORIGIN', 'X-Content-Type-Options': 'nosniff' },
  },
});
console.log('千里江山  ' + origin + '/');
const redirect = createServer((req, res) => {
  allow(req, res, () => {
    res.writeHead(307, { Location: origin + (req.url.startsWith('/') ? req.url : '/') }).end();
  });
});
redirect.on('error', e => console.warn('HTTP 跳转未启用', e.message));
redirect.listen(80, host);
server.httpServer.once('close', () => redirect.close());

// سيرفر محلي للمعاينة والتجربة: يقدّم الملفات الثابتة + نفس API الموقع.
// التشغيل: OWNER_PASSPHRASE=... OPEN_AT=... node server.mjs
import http from 'node:http';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handle } from './src/handler.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 8787);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
};

async function serveStatic(res, urlPath) {
  const rel = urlPath === '/' ? '/index.html' : urlPath === '/owner' ? '/owner.html' : urlPath;
  const file = path.join(PUBLIC, path.normalize(rel));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end('forbidden'); }
  let data;
  try {
    data = await fsp.readFile(file);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('not found');
  }
  const ext = path.extname(file).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.woff2' ? 'public, max-age=31536000, immutable' : 'no-store',
  });
  res.end(data);
}

http
  .createServer(async (req, res) => {
    const p = new URL(req.url, 'http://localhost').pathname;
    if (p.startsWith('/api/')) return handle(req, res);
    if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(res, p);
    res.writeHead(405);
    res.end();
  })
  .listen(PORT, '127.0.0.1', () => {
    console.log(`http://127.0.0.1:${PORT}`);
  });

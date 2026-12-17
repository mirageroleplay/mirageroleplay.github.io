// Serves the Mirage website and the /api/streams endpoint the streamer sections use.
//
// Run it (Node 20.6 or newer, nothing to install):
//   node --env-file=server/.env server/server.mjs
// then open http://localhost:8080
//
// Setup: copy server/.env.example to server/.env and fill in your Twitch app's id and secret.
// Partnered streamers are listed in server/partners.json.

import { readFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStreams } from './twitch.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..'); // the website folder
const { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, STREAM_KEYWORD = 'mirage', PORT = '8080', HOST = '0.0.0.0' } = process.env;

const partners = JSON.parse(await readFile(path.join(here, 'partners.json'), 'utf8'))
  .map(name => String(name).trim().toLowerCase())
  .filter(Boolean);

const getStreams = TWITCH_CLIENT_ID && TWITCH_CLIENT_SECRET
  ? createStreams({ clientId: TWITCH_CLIENT_ID, clientSecret: TWITCH_CLIENT_SECRET, partners, keyword: STREAM_KEYWORD })
  : null;
if (!getStreams) console.warn('TWITCH_CLIENT_ID or TWITCH_CLIENT_SECRET is not set: the site works, but /api/streams will answer 503.');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};
// never serve these: the server code and its secrets, old backups, or dotfiles like .env
const privateFolders = new Set(['server', '_backup', 'node_modules']);

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'X-Content-Type-Options': 'nosniff', ...headers });
  res.end(body);
};

async function streamsApi(req, res) {
  if (!getStreams) return send(res, 503, JSON.stringify({ error: 'Streams are not set up on this server' }), { 'Content-Type': 'application/json' });
  try {
    const data = await getStreams();
    send(res, 200, req.method === 'HEAD' ? '' : JSON.stringify(data), {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=60',
    });
  } catch (e) {
    console.error('streams:', e.message);
    send(res, 503, JSON.stringify({ error: 'Streams are unavailable right now' }), { 'Content-Type': 'application/json' });
  }
}

async function staticFile(req, res, pathname) {
  let p;
  try { p = decodeURIComponent(pathname); } catch { return send(res, 400, 'Bad request'); }
  if (p.endsWith('/')) p += 'index.html';
  else if (!path.extname(p)) p += '.html';
  const file = path.join(root, path.normalize(p));
  const rel = path.relative(root, file);
  const parts = rel.split(path.sep);
  const blocked = !file.startsWith(root + path.sep) || privateFolders.has(parts[0]) || parts.some(s => s.startsWith('.'));
  const type = types[path.extname(file).toLowerCase()];
  if (blocked || !type) return send(res, 404, 'Not found');
  try {
    const body = await readFile(file);
    send(res, 200, req.method === 'HEAD' ? '' : body, { 'Content-Type': type });
  } catch {
    send(res, 404, 'Not found');
  }
}

http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api/streams') return streamsApi(req, res);
  return staticFile(req, res, pathname);
}).listen(Number(PORT), HOST, () => {
  console.log(`Mirage site running at http://localhost:${PORT} (${partners.length} partner${partners.length === 1 ? '' : 's'})`);
});

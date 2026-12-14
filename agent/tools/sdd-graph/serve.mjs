#!/usr/bin/env node
/** 静态服务器：node serve.mjs <dir> [port] */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const dir = path.resolve(process.argv[2] || '.');
const port = Number(process.argv[3] || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };

http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  let file = path.join(dir, url === '/' ? 'index.html' : url);
  if (!path.resolve(file).startsWith(dir + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => {
  console.log(`SDD Graph: http://127.0.0.1:${port}/`);
});

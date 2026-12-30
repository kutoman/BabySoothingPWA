#!/usr/bin/env node
/*
 * Shush – Dev-Server (Node 18+, keine Abhängigkeiten)
 *
 *   node dev/serve.mjs                  → http://localhost:8787/ (nur lokal)
 *   node dev/serve.mjs --lan            → zusätzlich im WLAN erreichbar
 *   node dev/serve.mjs --port 8788      → anderer Port
 *   node dev/serve.mjs --help
 *
 * Dev-Eigenschaften: Cache-Control: no-store (keine veralteten Dateien),
 * Range-Requests für Audio-Streaming, keine Verzeichnislistings, keine
 * Dotfiles (.git, .gitignore …). Nicht für den Produktivbetrieb gedacht.
 */

import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';

const DEV_DIR = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_ROOT = resolve(join(DEV_DIR, '..'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function printHelp() {
  console.log(`Shush dev server

Usage:
  node dev/serve.mjs [options]

Options:
  --lan             Listen on all interfaces (0.0.0.0) so phones in the same
                    Wi-Fi/LAN can reach the server. Default: 127.0.0.1 only.
  --port <number>   Port to listen on (default: 8787, env PORT).
  --host <address>  Explicit listen address (overrides --lan).
  --root <dir>      Directory to serve (default: repository root).
  -h, --help        Show this help.

Notes:
  * Service Worker, offline cache, install prompt, Wake Lock and persistent
    storage need a secure context: http://localhost or https://.
    A plain http://<LAN-IP>:<port>/ URL is fine for UI/audio tests only.
  * For full PWA tests over the network use dev/tunnel.ps1 (HTTPS tunnel).
  * Every response is sent with "Cache-Control: no-store" so edits to
    tracks.json, CSS or JS show up immediately.
`);
}

function parseArgs(argv) {
  const opts = {
    port: Number(process.env.PORT) || 8787,
    host: '127.0.0.1',
    root: DEFAULT_ROOT,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      const value = argv[i + 1];
      if (value === undefined) {
        console.error(`Missing value for ${arg}`);
        process.exit(2);
      }
      i += 1;
      return value;
    };
    if (arg === '--lan') opts.host = '0.0.0.0';
    else if (arg === '--port') opts.port = Number(next());
    else if (arg.startsWith('--port=')) opts.port = Number(arg.slice('--port='.length));
    else if (arg === '--host') opts.host = next();
    else if (arg === '--root') opts.root = resolve(next());
    else if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(0);
    } else {
      console.error(`Unknown option: ${arg}\n`);
      printHelp();
      process.exit(2);
    }
  }
  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    console.error(`Invalid port: ${opts.port}`);
    process.exit(2);
  }
  opts.root = resolve(opts.root);
  return opts;
}

function lanAddresses() {
  const result = [];
  const interfaces = networkInterfaces();
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const address of addresses || []) {
      if (address.family === 'IPv4' && !address.internal) {
        result.push({ name, address: address.address });
      }
    }
  }
  return result;
}

function printBanner(opts) {
  const wildcard = opts.host === '0.0.0.0' || opts.host === '::';
  console.log('');
  console.log('Shush dev server');
  console.log(`  Root:  ${opts.root}`);
  console.log(`  Local: http://localhost:${opts.port}/`);
  if (wildcard) {
    const addresses = lanAddresses();
    if (addresses.length) {
      for (const entry of addresses) {
        console.log(`  LAN:   http://${entry.address}:${opts.port}/   (${entry.name})`);
      }
    } else {
      console.log('  LAN:   (no IPv4 LAN address found)');
    }
    console.log('');
    console.log('  LAN URLs are plain HTTP: UI and audio work, but Service Worker,');
    console.log('  offline cache, install prompt and Wake Lock need HTTPS or localhost.');
    console.log('  Full PWA test from a phone: run dev/tunnel.ps1 (HTTPS tunnel).');
  } else {
    console.log('');
    console.log('  Localhost only. To reach it from a phone in your network:');
    console.log('    dev/serve-lan.ps1   (plain HTTP, UI/audio test)');
    console.log('    dev/tunnel.ps1      (HTTPS tunnel, full PWA test)');
  }
  console.log('');
  console.log('  Stop: Ctrl+C');
  console.log('');
}

function sendText(res, status, text, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  });
  res.end(text);
}

function parseRange(header, size) {
  // Supports a single "bytes=start-end", "bytes=start-" or "bytes=-suffix".
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(header).trim());
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(size - 1, Number(match[2]));
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return { invalid: true };
  }
  return { start, end };
}

function createDevServer(opts) {
  const rootWithSep = opts.root.endsWith(sep) ? opts.root : opts.root + sep;

  return createServer((req, res) => {
    const startedAt = Date.now();
    const method = req.method || 'GET';
    let requestPath = '-';
    let status = 200;

    res.on('finish', () => {
      const ms = Date.now() - startedAt;
      console.log(`${method} ${requestPath} → ${status} (${ms} ms)`);
    });

    if (method !== 'GET' && method !== 'HEAD') {
      status = 405;
      sendText(res, status, '405 Method Not Allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let pathname;
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      pathname = decodeURIComponent(url.pathname);
      requestPath = url.pathname + url.search;
    } catch {
      status = 400;
      sendText(res, status, '400 Bad Request');
      return;
    }

    // No dotfiles/dot-directories (.git, .gitignore, .playwright-mcp, …).
    if (pathname.split('/').some((segment) => segment.startsWith('.') && segment.length > 1)) {
      status = 404;
      sendText(res, status, '404 Not Found');
      return;
    }

    if (pathname.endsWith('/')) pathname += 'index.html';

    const filePath = resolve(opts.root, '.' + pathname);
    if (filePath !== opts.root && !filePath.startsWith(rootWithSep)) {
      status = 403;
      sendText(res, status, '403 Forbidden');
      return;
    }

    let stat;
    try {
      stat = statSync(filePath);
    } catch {
      stat = null;
    }
    if (!stat || !stat.isFile()) {
      status = 404;
      sendText(res, status, '404 Not Found');
      return;
    }

    const size = stat.size;
    const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
    const headers = {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'Accept-Ranges': 'bytes',
      'X-Content-Type-Options': 'nosniff',
      'Last-Modified': stat.mtime.toUTCString(),
    };

    let start = 0;
    let end = size - 1;
    status = 200;

    const rangeHeader = req.headers.range;
    if (rangeHeader && size > 0) {
      const range = parseRange(rangeHeader, size);
      if (range && range.invalid) {
        status = 416;
        res.writeHead(status, {
          'Content-Range': `bytes */${size}`,
          'Cache-Control': 'no-store',
          'Accept-Ranges': 'bytes',
        });
        res.end();
        return;
      }
      if (range) {
        start = range.start;
        end = range.end;
        status = 206;
        headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      }
    }

    headers['Content-Length'] = String(size === 0 ? 0 : end - start + 1);
    res.writeHead(status, headers);

    if (method === 'HEAD' || size === 0) {
      res.end();
      return;
    }

    const stream = createReadStream(filePath, { start, end });
    stream.on('error', () => {
      res.destroy();
    });
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

const opts = parseArgs(process.argv.slice(2));
const server = createDevServer(opts);

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error('');
    console.error(`Port ${opts.port} is already in use. Try another port, e.g. --port ${opts.port + 1}`);
    console.error('');
    process.exit(1);
  }
  if (error.code === 'EACCES') {
    console.error('');
    console.error(`Permission denied for port ${opts.port}. Try a port above 1024.`);
    console.error('');
    process.exit(1);
  }
  console.error(error);
  process.exit(1);
});

server.listen(opts.port, opts.host, () => {
  printBanner(opts);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 500).unref();
  });
}

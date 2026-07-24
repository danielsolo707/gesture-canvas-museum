import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { downloadHandler } from './download-server.mjs';

const scriptPath = fileURLToPath(import.meta.url);
const scriptDirectory = path.dirname(scriptPath);
export const DIST_DIRECTORY = path.resolve(scriptDirectory, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

export function resolveStaticPath(distDirectory, requestUrl) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(requestUrl ?? '/', 'http://localhost').pathname);
  } catch {
    return { statusCode: 400, message: 'Bad request' };
  }

  // Treat backslashes like forward slashes so Windows-style traversal (%5c..%5c)
  // is rejected consistently on both Windows and Linux runners.
  const normalizedPath = pathname.replace(/\\/g, '/');
  const relativePath = normalizedPath === '/' ? 'index.html' : normalizedPath.replace(/^\/+/, '');
  const filePath = path.resolve(distDirectory, relativePath);
  const insideDist = filePath === distDirectory || filePath.startsWith(`${distDirectory}${path.sep}`);

  if (!insideDist) return { statusCode: 403, message: 'Forbidden' };
  return { statusCode: 200, filePath, pathname };
}

function sendFile(req, res, filePath, callback) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      callback(error);
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader('Content-Type', MIME_TYPES[extension] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', extension === '.html' ? 'no-cache' : 'public, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', data.length);
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

export function createStaticHandler(distDirectory = DIST_DIRECTORY) {
  const indexPath = path.join(distDirectory, 'index.html');

  return function handleStaticRequest(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      res.end('Method not allowed');
      return;
    }

    const resolved = resolveStaticPath(distDirectory, req.url);
    if (resolved.statusCode !== 200) {
      res.statusCode = resolved.statusCode;
      res.end(resolved.message);
      return;
    }

    sendFile(req, res, resolved.filePath, (error) => {
      const isSpaRoute = error.code === 'ENOENT' && path.extname(resolved.pathname) === '';
      if (isSpaRoute) {
        sendFile(req, res, indexPath, () => {
          res.statusCode = 500;
          res.end('Internal error');
        });
        return;
      }

      res.statusCode = error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500;
      res.end(res.statusCode === 404 ? 'Not found' : 'Internal error');
    });
  };
}

export function createMuseumServer(distDirectory = DIST_DIRECTORY) {
  const handleStaticRequest = createStaticHandler(distDirectory);
  return http.createServer((req, res) => {
    if (!downloadHandler(req, res)) handleStaticRequest(req, res);
  });
}

function startServer() {
  const port = Number.parseInt(process.env.PORT || '3000', 10);
  const host = process.env.HOST || '0.0.0.0';
  const server = createMuseumServer();

  server.listen(port, host, () => {
    const addresses = [];
    for (const interfaces of Object.values(os.networkInterfaces())) {
      for (const address of interfaces ?? []) {
        if (address.family === 'IPv4' && !address.internal) addresses.push(address.address);
      }
    }

    console.log(`\n  🖼️  Gesture Canvas — Production Server`);
    console.log('  ────────────────────────────────');
    console.log(`  Local:    http://localhost:${port}`);
    for (const address of addresses) console.log(`  Network:  http://${address}:${port}`);
    console.log('  QR Download API active at /api/upload → /api/download/:id\n');
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === scriptPath) {
  startServer();
}

import crypto from 'node:crypto';

export const DEFAULT_DOWNLOAD_LIMITS = Object.freeze({
  maxUploadBytes: 8 * 1024 * 1024,
  blobTtlMs: 5 * 60 * 1000,
  maxBlobs: 200,
});

const DOWNLOAD_PATH = /^\/api\/download\/([a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12})$/i;

function setApiHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function send(res, statusCode, body = '') {
  res.statusCode = statusCode;
  setApiHeaders(res);
  res.end(body);
}

/**
 * Creates an isolated in-memory snapshot router. The factory keeps the storage
 * lifecycle testable while the exported default router is shared by Vite and
 * the production server.
 */
export function createDownloadRouter(options = {}) {
  const limits = { ...DEFAULT_DOWNLOAD_LIMITS, ...options };
  const blobs = new Map();

  function pruneBlobs(now = Date.now()) {
    for (const [id, entry] of blobs) {
      if (entry.expiresAt <= now) blobs.delete(id);
    }
  }

  function makeRoomForUpload() {
    while (blobs.size >= limits.maxBlobs) {
      const oldestId = blobs.keys().next().value;
      if (oldestId === undefined) break;
      blobs.delete(oldestId);
    }
  }

  function handleUpload(req, res) {
    pruneBlobs();
    makeRoomForUpload();

    const declaredLength = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > limits.maxUploadBytes) {
      send(res, 413, 'Payload too large');
      req.resume();
      return;
    }

    const chunks = [];
    let receivedBytes = 0;
    let finished = false;

    req.on('data', (chunk) => {
      if (finished) return;
      receivedBytes += chunk.length;
      if (receivedBytes > limits.maxUploadBytes) {
        finished = true;
        chunks.length = 0;
        send(res, 413, 'Payload too large');
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (finished) return;
      finished = true;

      const id = crypto.randomUUID();
      blobs.set(id, {
        data: Buffer.concat(chunks, receivedBytes),
        expiresAt: Date.now() + limits.blobTtlMs,
      });

      setApiHeaders(res);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ downloadUrl: `/api/download/${id}` }));
    });

    const failUpload = () => {
      if (finished) return;
      finished = true;
      chunks.length = 0;
      if (!res.headersSent) send(res, 400, 'Upload failed');
    };
    req.on('aborted', failUpload);
    req.on('error', failUpload);
  }

  return function routeDownloadRequest(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';

    if (method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      send(res, 204);
      return true;
    }

    if (url.pathname === '/api/upload') {
      if (method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        send(res, 405, 'Method not allowed');
      } else {
        handleUpload(req, res);
      }
      return true;
    }

    const match = url.pathname.match(DOWNLOAD_PATH);
    if (match) {
      if (method !== 'GET' && method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD, OPTIONS');
        send(res, 405, 'Method not allowed');
        return true;
      }

      pruneBlobs();
      const entry = blobs.get(match[1]);
      if (!entry) {
        send(res, 404, 'Not found');
        return true;
      }

      setApiHeaders(res);
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Disposition', `attachment; filename="gesture-canvas-${Date.now()}.jpg"`);
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Length', entry.data.length);
      res.end(method === 'HEAD' ? undefined : entry.data);
      return true;
    }

    if (url.pathname.startsWith('/api/download/')) {
      send(res, 404, 'Not found');
      return true;
    }

    return false;
  };
}

const routeDownloadRequest = createDownloadRouter();

export function addDownloadRoutes(server) {
  server.middlewares.use((req, res, next) => {
    if (!routeDownloadRequest(req, res)) next();
  });
}

export function downloadHandler(req, res) {
  return routeDownloadRequest(req, res);
}

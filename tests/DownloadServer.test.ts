import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createDownloadRouter } from '../scripts/download-server.mjs';

interface TestResponse {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

const servers: Server[] = [];

async function startServer(router: ReturnType<typeof createDownloadRouter>): Promise<number> {
  const server = http.createServer((req, res) => {
    if (!router(req, res)) {
      res.statusCode = 404;
      res.end('Not found');
    }
  });
  servers.push(server);

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

function request(
  port: number,
  pathname: string,
  options: { method?: string; headers?: http.OutgoingHttpHeaders; body?: Buffer } = {},
): Promise<TestResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: pathname,
      method: options.method ?? 'GET',
      headers: options.headers,
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      res.on('end', () => resolve({
        statusCode: res.statusCode ?? 0,
        headers: res.headers,
        body: Buffer.concat(chunks),
      }));
    });
    req.on('error', reject);
    req.end(options.body);
  });
}

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  })));
});

describe('download server', () => {
  it('uploads and serves a snapshot with safe response headers', async () => {
    const port = await startServer(createDownloadRouter());
    const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

    const upload = await request(port, '/api/upload', { method: 'POST', body: image });
    expect(upload.statusCode).toBe(200);
    const { downloadUrl } = JSON.parse(upload.body.toString('utf8')) as { downloadUrl: string };

    const download = await request(port, downloadUrl);
    expect(download.statusCode).toBe(200);
    expect(download.headers['content-type']).toBe('image/jpeg');
    expect(download.headers['cache-control']).toBe('no-store');
    expect(download.body).toEqual(image);
  });

  it('rejects oversized uploads without storing them', async () => {
    const port = await startServer(createDownloadRouter({ maxUploadBytes: 3 }));

    const response = await request(port, '/api/upload', {
      method: 'POST',
      headers: { 'Content-Length': 4 },
      body: Buffer.alloc(4),
    });

    expect(response.statusCode).toBe(413);
  });

  it('evicts the oldest snapshot when the store reaches its limit', async () => {
    const port = await startServer(createDownloadRouter({ maxBlobs: 1 }));
    const first = await request(port, '/api/upload', { method: 'POST', body: Buffer.from('first') });
    const second = await request(port, '/api/upload', { method: 'POST', body: Buffer.from('second') });
    const firstUrl = (JSON.parse(first.body.toString()) as { downloadUrl: string }).downloadUrl;
    const secondUrl = (JSON.parse(second.body.toString()) as { downloadUrl: string }).downloadUrl;

    expect((await request(port, firstUrl)).statusCode).toBe(404);
    expect((await request(port, secondUrl)).statusCode).toBe(200);
  });

  it('returns method and identifier errors from the API instead of the SPA', async () => {
    const port = await startServer(createDownloadRouter());

    expect((await request(port, '/api/upload')).statusCode).toBe(405);
    expect((await request(port, '/api/download/not-a-uuid')).statusCode).toBe(404);
  });
});

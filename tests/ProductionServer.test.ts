import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveStaticPath } from '../scripts/serve-prod.mjs';

describe('production static path resolution', () => {
  const distDirectory = path.resolve('dist');

  it('resolves normal assets inside dist and ignores query strings', () => {
    const result = resolveStaticPath(distDirectory, '/assets/app.js?v=1');

    expect(result.statusCode).toBe(200);
    expect(result.filePath).toBe(path.join(distDirectory, 'assets', 'app.js'));
  });

  it('rejects encoded Windows path traversal', () => {
    const result = resolveStaticPath(distDirectory, '/%5c..%5cpackage.json');

    expect(result.statusCode).toBe(403);
  });

  it('rejects malformed URL encoding', () => {
    expect(resolveStaticPath(distDirectory, '/%E0%A4%A').statusCode).toBe(400);
  });
});

import { describe, expect, it, vi } from 'vitest';
import worker from '../src/index.js';

describe('Worker routing with local bindings', () => {
  it('forwards a frontend request to the asset binding', async () => {
    const request = new Request('https://unit.test/inbox');
    const assets = { fetch: vi.fn(async () => new Response('local UI')) };
    const response = await worker.fetch(request, { assets }, {});
    expect(assets.fetch).toHaveBeenCalledWith(request);
    expect(await response.text()).toBe('local UI');
  });

  it('rejects an invalid initialization key before accessing storage', async () => {
    const request = new Request('https://unit.test/api/init/invalid');
    const response = await worker.fetch(request, { jwt_secret: 'unit-test-only' }, {});
    expect(await response.text()).toContain('JWT secret mismatch');
  });
});

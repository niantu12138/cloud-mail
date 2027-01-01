import { vi } from 'vitest';

vi.stubGlobal('fetch', async () => {
  throw new Error('Unexpected network request in offline tests');
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ApiModule from '@/lib/api';

const GET = vi.hoisted(() => vi.fn());
const POST = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof ApiModule>()),
  api: { GET, POST },
  unwrap: async (p: Promise<unknown>) => p,
}));

import { fetchA4Document, fetchA4Preview, renderA4Pdf } from '@/features/accounting/api';

const ok = { data: { id: 'job', status: 'ready', url: 'https://f/x.pdf', filename: 'x.pdf', html: '' } };

describe('a shop invoice opened as its receipt', () => {
  beforeEach(() => {
    GET.mockReset().mockResolvedValue(ok);
    POST.mockReset().mockResolvedValue(ok);
  });

  it.each(['shop-accounting', 'shop-platform'] as const)(
    '%s: preview, document and PDF ask the API for kind=receipt',
    async (kind) => {
      await fetchA4Preview({ kind, id: 'i1', receipt: true }, 'original');
      expect(GET.mock.calls[0]?.[1].params.query).toEqual({ mode: 'original', kind: 'receipt' });
      await fetchA4Document({ kind, id: 'i1', receipt: true });
      expect(GET.mock.calls[1]?.[1].params.query).toEqual({ kind: 'receipt' });
      await renderA4Pdf({ kind, id: 'i1', receipt: true }, 'original');
      expect(POST.mock.calls[0]?.[1].body).toEqual({ mode: 'original', kind: 'receipt' });
    },
  );

  it('without receipt the shop invoice is asked for as the invoice, an own document sends no kind', async () => {
    await fetchA4Preview({ kind: 'shop-platform', id: 'i1' }, 'both');
    expect(GET.mock.calls[0]?.[1].params.query).toEqual({ mode: 'both', kind: 'invoice' });
    await fetchA4Preview({ kind: 'document', id: 'd1' }, 'both');
    expect(GET.mock.calls[1]?.[1].params.query).toEqual({ mode: 'both' });
  });
});

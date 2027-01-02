import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InvoicesPage } from '@/features/platform/pages/invoices-page';

/** The slip a shop attached, in the rows of the invoice list (paid bills too); the "รอยืนยันรับเงิน" queue stays as it was. */

const h = vi.hoisted(() => ({
  invoices: [] as unknown[],
  permissions: ['platform:billing'],
  poll: undefined as number | undefined,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('@/lib/membership', () => ({ useMembership: () => ({ permissions: h.permissions }) }));
vi.mock('@/features/accounting/components/a4-actions', () => ({ A4Link: () => null }));
vi.mock('@/features/platform/api', () => {
  const idle = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false });
  return {
    useInvoices: (_q: unknown, poll?: number) => {
      h.poll = poll;
      return { isPending: false, isError: false, data: h.invoices };
    },
    useShopPicker: () => ({ data: [] }),
    usePlans: () => ({ data: [] }),
    useAddons: () => ({ data: undefined }),
    useConfirmPayment: idle,
    useRejectSlip: idle,
    usePatchInvoice: idle,
    useCreateInvoice: idle,
    useGenerateInvoices: idle,
    useCreateOtherInvoice: idle,
    useSendInvoice: idle,
    useDeleteInvoice: idle,
  };
});
// a plain select: the status filter is what decides between the queue and the other lists
vi.mock('@/components/ui/select', () => ({
  Select: (p: { value: string; onValueChange: (v: string) => void; children: React.ReactNode }) => (
    <select value={p.value} onChange={(e) => p.onValueChange(e.target.value)}>
      {p.children}
    </select>
  ),
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }: { children: React.ReactNode }) => children,
  SelectItem: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <option value={value}>{children}</option>
  ),
}));

const PNG = 'https://files.example/slip.png?sig=abc';
const PDF = 'https://files.example/slip.pdf?sig=abc';
const check = (status: string, reasons: string[] = []) => ({
  status,
  reasons,
  amountMinor: 99_000,
  receiverName: null,
  receiverAccountMasked: null,
  transRef: null,
  paidAt: null,
  checkedAt: '2026-10-02T03:01:00.000Z',
});
const invoice = (over: Record<string, unknown> = {}) => ({
  id: 'inv-1',
  number: 'INV-202610-0001',
  tenantId: 'shop-1',
  tenantName: 'ร้านสปา',
  source: 'subscription',
  sourceId: null,
  status: 'paid',
  issuedOn: '2026-10-01',
  dueOn: '2026-10-15',
  amountMinor: 99_000,
  vatMinor: 0,
  totalMinor: 99_000,
  slipUrl: PNG,
  slipUploadedAt: '2026-10-02T03:00:00.000Z',
  slipNote: null,
  slipCheck: check('passed'),
  planName: 'Pro',
  periodStart: null,
  periodEnd: null,
  receiptNumber: 'RE-1',
  payUrl: 'https://app.coreup.pro/pay/tok',
  termsAcceptance: null,
  otherLines: [] as unknown[],
  recipients: [] as string[],
  planLines: [] as unknown[],
  note: null,
  emailedAt: null,
  paidMethod: null,
  ...over,
});

/** The list under "ทุกสถานะ"; each invoice is drawn twice (phone card and table): `row` is the phone card. */
const showAll = (...rows: unknown[]) => {
  h.invoices = rows;
  render(<InvoicesPage />);
  fireEvent.change(screen.getAllByRole('combobox')[0] as HTMLElement, { target: { value: '__all__' } });
  return screen.getAllByRole('listitem')[0] as HTMLElement;
};

beforeEach(() => {
  h.permissions = ['platform:billing'];
});
afterEach(cleanup);

describe('the slip in the invoice list', () => {
  it('a paid bill shows it with the time and the check result, and a tap opens it large', () => {
    const row = showAll(invoice());
    expect(screen.getAllByTestId('slip-peek')).toHaveLength(2);
    expect(row.textContent).toContain('invoices.slip.attachedAt');
    expect(within(row).getByTestId('slip-check-badge')).toBeTruthy();
    // the team has decided: no "แจ้งโอนแล้ว"
    expect(row.textContent).not.toContain('invoices.slip.badge');
    fireEvent.click(within(row).getByTestId('slip-peek'));
    const big = within(screen.getByRole('dialog')).getByRole('img', { name: 'invoices.slip.file' });
    expect(big.getAttribute('src')).toBe(PNG);
  });

  it('a PDF is a link to a new tab, no broken picture', () => {
    const row = showAll(invoice({ slipUrl: PDF, slipCheck: null }));
    const link = within(row).getByTestId('slip-peek');
    expect(link.getAttribute('href')).toBe(PDF);
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.textContent).toBe('invoices.slip.viewPdf');
    expect(row.querySelector('img')).toBeNull();
    expect(within(row).queryByTestId('slip-check-badge')).toBeNull();
  });

  it('a picture that cannot be read leaves the button', () => {
    const row = showAll(invoice());
    fireEvent.error(row.querySelector('img') as HTMLImageElement);
    expect(row.querySelector('img')).toBeNull();
    expect(within(row).getByTestId('slip-peek').textContent).toBe('invoices.slip.view');
  });

  it('a bill without a slip, and one whose slip was rejected (its old verdict stays on the invoice), show nothing', () => {
    const none = { slipUrl: null, slipUploadedAt: null };
    showAll(
      invoice({ ...none, slipCheck: null }),
      invoice({ id: 'b', ...none, status: 'issued', slipNote: 'ยอดไม่ตรง', slipCheck: check('failed') }),
    );
    expect(screen.queryByTestId('slip-peek')).toBeNull();
    expect(screen.queryByTestId('slip-check-badge')).toBeNull();
  });

  it('a slip that failed the check says why', () => {
    const row = showAll(invoice({ status: 'issued', slipCheck: check('failed', ['amount_low']) }));
    expect(within(row).getByTestId('slip-peek')).toBeTruthy();
    expect(within(row).getByTestId('slip-check-badge').textContent).toBe('invoices.slip.check.badge');
    expect(row.textContent).toContain('invoices.slip.badge');
  });

  it('the queue of slips to confirm keeps its rows as they were', () => {
    h.invoices = [invoice({ status: 'issued' })];
    render(<InvoicesPage />);
    expect(screen.queryByTestId('slip-peek')).toBeNull();
    expect(screen.getAllByText('invoices.slip.badge')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'invoices.slip.review' })).toHaveLength(2);
  });

  it('only for who may confirm money, and the list is read again before the links die (5 minutes)', () => {
    h.permissions = ['platform:sales'];
    showAll(invoice());
    expect(screen.queryByTestId('slip-peek')).toBeNull();
    expect(h.poll).toBeLessThan(5 * 60_000);
  });
});

describe('the slip in the detail sheet', () => {
  const openSheet = (o: Record<string, unknown>) => {
    const row = showAll(invoice(o));
    const name =
      o.status === 'issued' && o.slipUploadedAt !== null ? 'invoices.slip.review' : 'invoices.detail';
    fireEvent.click(within(row).getByRole('button', { name }));
    return screen.getByRole('dialog');
  };
  const verdict = {
    ...check('passed'),
    receiverName: 'CoreUp',
    transRef: 'REF123',
    paidAt: '2026-10-02T01:00:00.000Z',
  };

  it('a paid bill shows its slip and the check, with nothing to confirm or send back', () => {
    const sheet = openSheet({ slipCheck: verdict });
    expect(within(sheet).getByRole('img', { name: 'invoices.slip.file' }).getAttribute('src')).toBe(PNG);
    expect(within(sheet).getByText('invoices.slip.open').closest('a')?.getAttribute('href')).toBe(PNG);
    for (const k of ['amount', 'receiver', 'paidAt', 'ref'])
      expect(within(sheet).getByTestId('slip-check').textContent).toContain(`invoices.slip.check.${k}`);
    expect(within(sheet).queryByTestId('slip-confirm')).toBeNull();
    expect(sheet.textContent).not.toContain('invoices.slip.reject');
    expect(sheet.textContent).not.toContain('invoices.slip.description');
  });

  it('a slip waiting for the team shows once, with the confirm button and what to compare', () => {
    const sheet = openSheet({ status: 'issued', slipCheck: verdict });
    expect(within(sheet).getAllByRole('img', { name: 'invoices.slip.file' })).toHaveLength(1);
    expect(within(sheet).getByTestId('slip-confirm')).toBeTruthy();
    expect(sheet.textContent).toContain('invoices.slip.description');
  });

  it('a bill without a slip, or with a slip that was sent back, shows neither a slip nor its old check', () => {
    const sheet = openSheet({
      status: 'issued',
      slipUrl: null,
      slipUploadedAt: null,
      slipNote: 'ยอดไม่ตรง',
      slipCheck: check('failed'),
    });
    expect(within(sheet).queryByTestId('slip-check')).toBeNull();
    expect(within(sheet).queryByRole('img')).toBeNull();
    expect(sheet.textContent).not.toContain('invoices.slip.description');
  });
});

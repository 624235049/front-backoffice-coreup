import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PayLinkCard } from '@/features/accounting/components/pay-link-card';
import accounting from '@/locales/th/accounting.json';

const h = vi.hoisted(() => ({ link: { data: undefined as unknown, isPending: false, isError: false } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/accounting/api', async (orig) => ({
  ...(await orig<typeof import('@/features/accounting/api')>()),
  usePayLink: () => h.link,
  useCreatePayLink: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'th',
    resources: { th: { accounting } },
    defaultNS: 'accounting',
    interpolation: { escapeValue: false },
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const invoice = { id: 'd1', type: 'invoice' as const, number: 'IV-202612-0001' };
const show = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <PayLinkCard doc={invoice} />
    </I18nextProvider>,
  );

describe('PayLinkCard on an accounting invoice', () => {
  it('a linked shop, no link yet: one button makes it', () => {
    h.link.data = { shopName: 'Softfit.plus', invoice: null, stale: false };
    show();
    expect(screen.getByTestId('pay-link-create')).toBeTruthy();
    expect(screen.queryByTestId('pay-link-url')).toBeNull();
  });

  it('a link: the URL with copy / open / LINE share (the invoice number and total in the LINE text) and the invoice wording', () => {
    h.link.data = {
      shopName: 'Softfit.plus',
      invoice: {
        id: 'b1',
        number: 'INV-202612-0007',
        status: 'open',
        totalMinor: 550_000,
        payUrl: 'https://coreup.biz/pay/tok.sig',
      },
      stale: true,
    };
    show();
    expect((screen.getByTestId('pay-link-url') as HTMLInputElement).value).toBe(
      'https://coreup.biz/pay/tok.sig',
    );
    expect(screen.getByText('เปิดหน้าจ่ายเงิน').closest('a')?.getAttribute('href')).toBe(
      'https://coreup.biz/pay/tok.sig',
    );
    const share = decodeURIComponent(screen.getByTestId('pay-link-line').getAttribute('href') ?? '');
    expect(share).toContain('https://line.me/R/share?text=');
    expect(share).toContain('IV-202612-0001');
    expect(share).toContain('https://coreup.biz/pay/tok.sig');
    // a stale link on an invoice names the invoice (part payment / credit note), not the quotation
    expect(screen.getByTestId('pay-link-stale').textContent).toContain('ใบแจ้งหนี้');
    expect(screen.getByTestId('pay-link-create')).toBeTruthy();
    expect(screen.getByText(/ใบแจ้งหนี้นี้ขึ้นว่าชำระแล้ว/)).toBeTruthy();
  });

  it('a contact with no shop: a clear Thai alert says why and what to do, no create button', () => {
    h.link.data = { shopName: null, invoice: null, stale: false };
    show();
    const alert = screen.getByTestId('pay-link-unlinked');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(alert.textContent).toContain('ยังไม่ได้ผูกกับร้านในระบบ');
    expect(screen.queryByTestId('pay-link-create')).toBeNull();
  });

  it('copy puts the link on the clipboard', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    h.link.data = {
      shopName: 'Softfit.plus',
      invoice: {
        id: 'b1',
        number: 'INV-1',
        status: 'open',
        totalMinor: 100,
        payUrl: 'https://coreup.biz/pay/x',
      },
      stale: false,
    };
    show();
    fireEvent.click(screen.getByTestId('pay-link-copy'));
    expect(writeText).toHaveBeenCalledWith('https://coreup.biz/pay/x');
  });
});

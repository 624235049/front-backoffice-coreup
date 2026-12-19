import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AddonsCard } from '@/features/platform/components/addons-card';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({ save: vi.fn() }));
const tier = (
  key: string,
  name: string,
  monthlyMinor: number,
  includedMessages: number,
  features: string[],
) => ({
  key,
  monthlyMinor,
  includedMessages,
  th: { name, features },
  en: { name, features },
});
const text = (name: string) => ({ name, text: '' });
const settings = {
  aiChat: {
    tiers: [
      tier('sales', 'AI Sales', 299_000, 4667, ['ตอบแชท 24 ชม.']),
      tier('booking', 'AI Booking', 499_000, 8667, ['รับจองผ่านแชท']),
      tier('bookingPro', 'AI Booking Pro', 799_000, 14667, ['token มาก']),
    ],
    topupMinor: 40_000,
    topupMessages: 667,
    setupMinor: 99_000,
    th: text('AI ตอบแชท'),
    en: text('AI chat'),
  },
  extras: { seatMonthlyMinor: 9900, branchMonthlyMinor: 49_000 },
  setupService: { priceMinor: 300_000, th: text('ตั้งค่าร้าน'), en: text('Set-up') },
  migration: { tiers: [{ upToCustomers: 100, priceMinor: 150_000 }], th: text('ย้ายข้อมูล'), en: text('Move') },
};
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/features/platform/api', () => ({
  useAddons: () => ({ data: { settings, updatedAt: null }, isPending: false, isError: false }),
  useSaveAddons: () => ({ mutate: h.save, isPending: false }),
}));

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'th',
    resources: { th: { platform } },
    defaultNS: 'platform',
    interpolation: { escapeValue: false },
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const open = () => {
  render(
    <I18nextProvider i18n={i18n}>
      <AddonsCard />
    </I18nextProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: /แก้ไข|Edit/ }));
};
const saveButton = () => screen.getByRole('button', { name: platform.plans.save });

describe('AddonsCard: the three AI packages', () => {
  it('lists each package with price, messages and tokens, and the top-up', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <AddonsCard />
      </I18nextProvider>,
    );
    expect(screen.getByTestId('addon-tier-booking').textContent).toContain('AI Booking');
    expect(screen.getByTestId('addon-tier-booking').textContent).toContain('8,667');
    expect(screen.getByTestId('addon-tier-booking').textContent).toContain('130 ล้าน');
    expect(screen.getByTestId('addons-card').textContent).toContain('10 ล้าน token');
  });

  it('edits a package: price, features one per line; the save body carries the tiers', () => {
    open();
    fireEvent.change(
      screen.getByLabelText(platform.plans.addons.field.features.th, {
        selector: '#ad-tier-booking-th-features',
      }),
      {
        target: { value: 'รับจองผ่านแชท\n\n  เช็กคิวว่าง  \n' },
      },
    );
    fireEvent.change(document.querySelector('#ad-tier-booking-month') as HTMLInputElement, {
      target: { value: '5,490' },
    });
    fireEvent.click(saveButton());
    const body = h.save.mock.calls[0]?.[0];
    const booking = body.aiChat.tiers.find((x: { key: string }) => x.key === 'booking');
    expect(booking.th.features).toEqual(['รับจองผ่านแชท', 'เช็กคิวว่าง']);
    expect(booking.monthlyMinor).toBe(549_000);
    expect(body.aiChat.tiers.map((x: { key: string }) => x.key)).toEqual(['sales', 'booking', 'bookingPro']);
  });

  it('refuses more than 10 features or a feature over 200 characters', () => {
    open();
    const box = document.querySelector('#ad-tier-sales-th-features') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: Array.from({ length: 11 }, (_, i) => `ข้อ ${i}`).join('\n') } });
    expect(
      (saveButton() as HTMLButtonElement).getAttribute('aria-disabled') === 'true' ||
        (saveButton() as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(box, { target: { value: 'ก'.repeat(201) } });
    expect(
      (saveButton() as HTMLButtonElement).getAttribute('aria-disabled') === 'true' ||
        (saveButton() as HTMLButtonElement).disabled,
    ).toBe(true);
    fireEvent.change(box, { target: { value: 'ข้อเดียว' } });
    fireEvent.click(saveButton());
    expect(h.save).toHaveBeenCalledTimes(1);
  });
});

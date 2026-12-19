import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewsPage } from '@/features/platform/pages/reviews-page';
import type { AdminReview, ReviewShop } from '@/features/platform/reviews-api';
import { reviewLineMessage } from '@/features/platform/reviews-format';
import common from '@/locales/th/common.json';
import reviews from '@/locales/th/reviews.json';

const h = vi.hoisted(() => ({
  list: { items: [], staff: [], counts: { pending: 0, approved: 0, hidden: 0 } } as {
    items: unknown[];
    staff: unknown[];
    counts: { pending: number; approved: number; hidden: number };
  },
  shops: [] as unknown[],
  autoSend: false,
  setStatus: vi.fn(),
  setAuto: vi.fn(),
  send: vi.fn(),
  link: vi.fn(),
  optOut: vi.fn(),
}));

const done = (data: unknown) => ({ data, isPending: false, isError: false });
vi.mock('@/features/platform/reviews-api', () => ({
  useReviews: () => done(h.list),
  useReviewShops: () => done(h.shops),
  useReviewSettings: () => done({ autoSend: h.autoSend, generalLink: 'https://coreup.pro/review' }),
  useSetReviewStatus: () => ({ mutate: h.setStatus, isPending: false }),
  useSetAutoSend: () => ({ mutate: h.setAuto, isPending: false }),
  useSendReviewNow: () => ({ mutate: h.send, isPending: false }),
  useShopLink: () => ({ mutate: h.link, isPending: false }),
  useSetOptedOut: () => ({ mutate: h.optOut, isPending: false }),
}));

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'th',
    resources: { th: { common, reviews } },
    defaultNS: 'reviews',
    interpolation: { escapeValue: false },
  });
});
beforeEach(() => {
  h.list = { items: [], staff: [], counts: { pending: 0, approved: 0, hidden: 0 } };
  h.shops = [];
  h.autoSend = false;
  for (const f of [h.setStatus, h.setAuto, h.send, h.link, h.optOut]) f.mockReset();
});
afterEach(cleanup);

const view = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <ReviewsPage />
    </I18nextProvider>,
  );

const review = (over: Partial<AdminReview> = {}): AdminReview => ({
  id: 'r1',
  shopTenantId: null,
  shopName: 'ร้านชุดสวย',
  businessType: 'ร้านเช่าชุด',
  rating: 5,
  likes: ['easy', 'good_team'],
  comment: 'ใช้ง่าย ตัวเลขเงินตรง',
  staffMembershipId: 'm1',
  staffName: 'ลดา',
  staffRating: 4,
  reviewerName: 'คุณมะลิ',
  reviewerRole: 'เจ้าของร้าน',
  consentWeb: true,
  logoUrl: null,
  status: 'pending',
  fromLink: false,
  createdAt: '2026-12-10T03:00:00.000Z',
  decidedAt: null,
  ...over,
});
const shop = (over: Partial<ReviewShop> = {}): ReviewShop => ({
  tenantId: 't1',
  name: 'ร้านชุดสวย',
  slug: 'suay',
  tenantStatus: 'active',
  state: 'not_sent',
  sentAt: null,
  sendCount: 0,
  link: null,
  hasOwnerEmail: true,
  ...over,
});

describe('the reviews tab', () => {
  it('shows a waiting review with the stars, the staff rating, what they liked, and approves it', () => {
    h.list.items = [review()];
    view();
    const card = screen.getByTestId('review-card');
    expect(card.textContent).toContain('ร้านชุดสวย');
    expect(card.textContent).toContain('รออนุมัติ');
    expect(card.textContent).toContain('ใช้ง่าย');
    expect(card.textContent).toContain('ให้คะแนน ลดา');
    expect(card.textContent).toContain('ยินยอมให้แสดงบนเว็บไซต์');
    fireEvent.click(screen.getByRole('button', { name: /อนุมัติให้ขึ้นเว็บ/ }));
    expect(h.setStatus).toHaveBeenCalledWith({ id: 'r1', status: 'approved' });
  });

  it('private feedback (no consent) has no approve button', () => {
    h.list.items = [review({ consentWeb: false, status: 'hidden' })];
    view();
    expect(screen.getByTestId('review-card').textContent).toContain('ส่วนตัว');
    expect(screen.queryByRole('button', { name: /อนุมัติให้ขึ้นเว็บ/ })).toBeNull();
  });

  it('stars only: the approve button is off and says why', () => {
    h.list.items = [review({ comment: null })];
    view();
    expect((screen.getByRole('button', { name: /อนุมัติให้ขึ้นเว็บ/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('review-card').textContent).toContain('จึงอนุมัติให้ขึ้นเว็บไม่ได้');
  });

  it('an approved review can be taken off the website', () => {
    h.list.items = [review({ status: 'approved' })];
    view();
    fireEvent.click(screen.getByRole('button', { name: 'เอาออกจากเว็บ' }));
    expect(h.setStatus).toHaveBeenCalledWith({ id: 'r1', status: 'hidden' });
  });

  it('empty says what to do next', () => {
    view();
    expect(screen.getByText('ไม่มีรีวิวที่รออนุมัติ', { exact: false })).toBeTruthy();
  });
});

describe('the staff tab', () => {
  it('lists each CoreUp person with the average and how many rated', () => {
    h.list.staff = [{ membershipId: 'm1', name: 'ลดา', average: 4.5, count: 6 }];
    view();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'คะแนนทีมงาน' }), { button: 0 });
    fireEvent.click(screen.getByRole('tab', { name: 'คะแนนทีมงาน' }));
    const row = screen.getByTestId('review-staff-row');
    expect(row.textContent).toContain('ลดา');
    expect(row.textContent).toContain('4.5');
    expect(row.textContent).toContain('6');
  });
});

describe('the shops tab', () => {
  const open = () => {
    view();
    fireEvent.mouseDown(screen.getByRole('tab', { name: 'ลิงก์ของแต่ละร้าน' }), { button: 0 });
    fireEvent.click(screen.getByRole('tab', { name: 'ลิงก์ของแต่ละร้าน' }));
  };

  it('shows the state of each shop: not sent, sent with the date, reviewed, switched off', () => {
    h.shops = [
      shop({ tenantId: 'a', name: 'ร้านเอ' }),
      shop({ tenantId: 'b', name: 'ร้านบี', state: 'sent', sentAt: '2026-12-01T03:00:00.000Z' }),
      shop({ tenantId: 'c', name: 'ร้านซี', state: 'reviewed' }),
      shop({ tenantId: 'd', name: 'ร้านดี', state: 'opted_out' }),
    ];
    open();
    const rows = screen.getAllByTestId('review-shop-row').map((r) => r.textContent ?? '');
    expect(rows[0]).toContain('ยังไม่ส่ง');
    expect(rows[1]).toContain('ส่งแล้ว');
    expect(rows[1]).toMatch(/2569|2026/);
    expect(rows[2]).toContain('รีวิวแล้ว');
    expect(rows[3]).toContain('ปิดไม่ส่ง');
  });

  it('"ส่งตอนนี้" asks first, and only then sends', () => {
    h.shops = [shop()];
    open();
    fireEvent.click(screen.getByRole('button', { name: /ส่งตอนนี้/ }));
    expect(h.send).not.toHaveBeenCalled();
    expect(screen.getByText('ส่งลิงก์รีวิวให้ ร้านชุดสวย ตอนนี้ไหม')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'ส่งตอนนี้' }).at(-1) as HTMLElement);
    expect(h.send).toHaveBeenCalledWith('t1');
  });

  it('a shop without an owner email says only the app notice goes', () => {
    h.shops = [shop({ hasOwnerEmail: false })];
    open();
    expect(screen.getByTestId('review-shop-row').textContent).toContain('ส่งได้เฉพาะแจ้งเตือนในแอป');
  });

  it('opt-out switch changes the shop', () => {
    h.shops = [shop()];
    open();
    fireEvent.click(screen.getByRole('switch', { name: 'ปิดไม่ส่ง' }));
    expect(h.optOut).toHaveBeenCalledWith({ tenantId: 't1', optedOut: true });
  });
});

describe('the automatic switch', () => {
  it('is off by default and says nothing is sent; turning it on asks first', () => {
    view();
    expect(screen.getByText('ปิดอยู่', { exact: false })).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'ส่งลิงก์รีวิวให้ร้านอัตโนมัติ' }));
    expect(h.setAuto).not.toHaveBeenCalled();
    expect(screen.getByText('เปิดการส่งลิงก์รีวิวอัตโนมัติ')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'เปิดการส่ง' }));
    expect(h.setAuto).toHaveBeenCalledWith(true, expect.anything());
  });

  it('turning it off needs no question', () => {
    h.autoSend = true;
    view();
    fireEvent.click(screen.getByRole('switch', { name: 'ส่งลิงก์รีวิวให้ร้านอัตโนมัติ' }));
    expect(h.setAuto).toHaveBeenCalledWith(false);
  });
});

describe('the LINE message', () => {
  it('is short, keeps the link alone on its line and never says "บริษัท"', () => {
    const msg = reviewLineMessage('ชุดสวย', 'https://coreup.pro/review/abc');
    const lines = msg.split('\n');
    expect(lines).toHaveLength(4);
    expect(lines.at(-1)).toBe('https://coreup.pro/review/abc');
    expect(lines[0]).toBe('สวัสดีค่ะ ร้าน ชุดสวย');
    expect(msg).not.toContain('บริษัท');
    expect(reviewLineMessage('ร้านชุดสวย', 'x').split('\n')[0]).toBe('สวัสดีค่ะ ร้านชุดสวย');
  });
});

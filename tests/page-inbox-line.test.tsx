import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as PageApi from '@/features/page-inbox/api';
import { ApiError } from '@/lib/api';

const h = vi.hoisted(() => ({
  send: vi.fn(),
  review: vi.fn(),
  reviewOn: true,
  retry: vi.fn(),
  read: vi.fn(),
  patch: vi.fn(),
  unread: vi.fn(),
  setShop: vi.fn(),
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
  setTags: vi.fn(),
  shops: [] as { id: string; slug: string; name: string }[],
  detail: null as unknown,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}${JSON.stringify(o)}` : k),
  }),
}));
vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    search,
    params: _params,
    ...rest
  }: {
    children: ReactNode;
    to: string;
    search?: Record<string, string>;
    params?: unknown;
  }) => (
    <a href={`${to}${search ? `?lead=${search.lead}` : ''}`} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));
vi.mock('@/lib/membership', () => ({ useTenant: () => ({ locale: 'th', timezone: 'Asia/Bangkok' }) }));
vi.mock('@/lib/permissions', () => ({ useCan: () => true }));
vi.mock('@/features/platform/api', () => ({ useShopPicker: () => ({ data: [] }) }));
vi.mock('@/features/accounting/lib/use-debounced', () => ({ useDebounced: (v: unknown) => v }));
vi.mock('@/features/platform/components/onboard-dialog', () => ({ OnboardDialog: () => null }));
vi.mock('@/features/page-inbox/api', async (orig) => ({
  ...(await orig<typeof PageApi>()),
  useSendLine: () => ({ mutate: h.send, isPending: false }),
  reviewDraft: h.review,
  usePageStatus: () => ({ data: { settings: { assist: { review: h.reviewOn, suggest: false } } } }),
  useSendMessage: () => ({ mutate: h.send, isPending: false }),
  checkDraft: async () => [],
  useRetryLine: () => ({ mutate: h.retry, isPending: false }),
  useMarkRead: () => ({ mutate: h.read }),
  usePageConversation: () => ({ isPending: false, isError: false, data: h.detail }),
  usePatchConversation: () => ({ mutate: h.patch, isPending: false }),
  useMarkUnread: () => ({ mutate: h.unread, isPending: false }),
  useSetShop: () => ({ mutate: h.setShop, isPending: false }),
  useAddNote: () => ({ mutate: h.addNote, isPending: false }),
  useUpdateNote: () => ({ mutate: h.updateNote, isPending: false }),
  useDeleteNote: () => ({ mutate: h.deleteNote, isPending: false }),
  useSetTags: () => ({ mutate: h.setTags, isPending: false }),
  useShopSearch: () => ({ data: h.shops, isFetching: false }),
  uploadLineImage: vi.fn(),
}));

import type { PageConversation, PageDetail, PageList } from '@/features/page-inbox/api';
import { Composer } from '@/features/page-inbox/components/composer';
import { Conversation } from '@/features/page-inbox/components/conversation';
import { LineComposer } from '@/features/page-inbox/components/line-composer';
import { SidePanel } from '@/features/page-inbox/components/side-panel';
import { ThreadList } from '@/features/page-inbox/components/thread-list';

const NOW = new Date().toISOString();
const conv = (over: Partial<PageConversation> = {}): PageConversation => ({
  id: 'c1',
  channel: 'line',
  name: 'คุณมะลิ',
  adId: null,
  shopType: null,
  stage: 'new',
  hot: false,
  leadId: null,
  tenantId: null,
  tenantName: null,
  preview: 'ขอราคาหน่อย',
  lastMessageAt: NOW,
  lastCustomerMessageAt: NOW,
  lastPageMessageAt: null,
  needsReply: true,
  needsStaff: false,
  window: 'free',
  windowFreeEndsAt: null,
  windowHumanEndsAt: null,
  followUpStep: null,
  aiPaused: false,
  unread: false,
  readAt: null,
  readBy: null,
  status: 'new',
  statusAt: null,
  assignee: null,
  shop: null,
  tags: [],
  pictureUrl: null,
  blocked: false,
  ...over,
});
const quota = (used: number, limit: number | null = 1000) => ({
  used,
  limit,
  checkedAt: NOW,
  warn: limit !== null && used / limit >= 0.8,
  low: limit !== null && limit - used < limit * 0.1,
  exhausted: limit !== null && used >= limit,
});
const list = (items: PageConversation[], q = quota(120)): PageList => ({
  items,
  counts: {
    all: items.length,
    needsReply: 1,
    needsStaff: items.filter((i) => i.needsStaff).length,
    hot: 0,
    followUp: 0,
    unread: 2,
    new: 3,
    inProgress: 1,
    waitingCustomer: 2,
    done: 4,
  },
  line: { accountName: 'CoreUP.Pro', quota: q },
  ads: [],
  tags: [],
});

const q = (o: Partial<Record<string, unknown>> = {}) => ({ filter: 'all' as const, ...o });

describe('one list for LINE, Facebook and Instagram', () => {
  const render_ = (data: PageList, query = q(), onQuery = vi.fn()) => {
    render(
      <ThreadList
        data={data}
        loading={false}
        error={false}
        query={query}
        onQuery={onQuery}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    return onQuery;
  };

  it('every row has its channel icon; an unread chat has the badge, a blocked one says so', () => {
    render_(
      list([
        conv({ id: 'a', unread: true }),
        conv({ id: 'b', channel: 'messenger', name: 'FB', unread: false }),
        conv({ id: 'c', channel: 'instagram', name: 'IG', unread: false }),
        conv({ id: 'd', blocked: true, name: 'ปิดกั้น' }),
      ]),
    );
    const rows = screen.getAllByTestId('page-row');
    expect(within(rows[0] as HTMLElement).getByTestId('channel-line')).toBeTruthy();
    expect(within(rows[0] as HTMLElement).getByTestId('unread-badge')).toBeTruthy();
    expect(within(rows[1] as HTMLElement).getByTestId('channel-messenger')).toBeTruthy();
    expect(within(rows[1] as HTMLElement).queryByTestId('unread-badge')).toBeNull();
    expect(within(rows[2] as HTMLElement).getByTestId('channel-instagram')).toBeTruthy();
    expect(rows[3]?.textContent).toContain('row.blocked');
  });

  it('a chat that asked for a person has the red chip; the "needs staff" tab carries its count and filters', () => {
    const onQuery = render_(
      list([conv({ id: 'a', needsStaff: true, status: 'needs_staff' }), conv({ id: 'b' })]),
    );
    const rows = screen.getAllByTestId('page-row');
    expect(within(rows[0] as HTMLElement).getByTestId('needs-staff-chip').textContent).toBe(
      'status.needs_staff',
    );
    expect(within(rows[1] as HTMLElement).queryByTestId('needs-staff-chip')).toBeNull();
    const tab = screen.getByRole('tab', { name: /tabs\.needs_staff/ });
    expect(tab.textContent).toContain('1');
    fireEvent.click(tab);
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'needs_staff' });
  });

  it('the channel filter picks one channel (all clears it)', () => {
    const onQuery = render_(list([conv()]));
    fireEvent.click(screen.getByTestId('channel-filter-line'));
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'all', channel: 'line' });
    fireEvent.click(screen.getByTestId('channel-filter-instagram'));
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'all', channel: 'instagram' });
    fireEvent.click(screen.getByTestId('channel-filter-all'));
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'all', channel: undefined });
  });

  it('on the LINE tab the Facebook-only filters (ad, shop type) are gone', () => {
    render_(list([conv()]), q({ channel: 'line' }));
    expect(screen.queryByLabelText('filters.adLabel')).toBeNull();
    expect(screen.queryByLabelText('filters.typeLabel')).toBeNull();
  });

  it('the header shows the OA, the monthly push quota used / limit, and the OA Manager note', () => {
    render_(list([conv()]));
    expect(screen.getByTestId('line-quota').textContent).toContain('CoreUP.Pro');
    expect(screen.getByTestId('line-quota-count').textContent).toBe(
      'quota.usedOf{"used":"120","limit":"1,000"}',
    );
    expect(screen.queryByTestId('line-quota-low')).toBeNull();
    expect(screen.getByTestId('line-oa-note').textContent).toBe('quota.oaManagerNote');
  });

  it('under 10 % left the header warns; used up says so; no quota data is said too; Facebook tab has no strip', () => {
    const { unmount } = render(
      <ThreadList
        data={list([conv()], quota(950))}
        loading={false}
        error={false}
        query={q()}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('line-quota-low').textContent).toBe('quota.low');
    unmount();
    const b = render(
      <ThreadList
        data={list([conv()], quota(1000))}
        loading={false}
        error={false}
        query={q()}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('line-quota-low').textContent).toBe('quota.exhausted');
    b.unmount();
    render(
      <ThreadList
        data={{ ...list([conv()]), line: { accountName: 'CoreUP.Pro', quota: null } }}
        loading={false}
        error={false}
        query={q({ channel: 'messenger' })}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('line-quota')).toBeNull();
  });
});

const detail = (
  over: Partial<NonNullable<PageDetail['line']>> = {},
  c: Partial<PageConversation> = {},
): PageDetail => ({
  conversation: conv(c),
  messages: [],
  suggestion: null,
  followUpDraft: null,
  notes: [],
  line: { canReply: true, replyBlock: null, freeReplyUntil: null, quota: quota(100), lead: null, ...over },
});

describe('the LINE reply box', () => {
  beforeEach(() => {
    h.send.mockReset();
    h.retry.mockReset();
    h.read.mockReset();
    h.review.mockReset();
    h.review.mockResolvedValue({ verdict: 'ok', issues: [], rewrite: null });
  });
  const type = (text: string) =>
    fireEvent.change(screen.getByTestId('composer-text'), { target: { value: text } });

  it('a fresh customer message = a free reply: AI checks it, it is ok, it goes at once', async () => {
    render(
      <LineComposer
        detail={detail({ freeReplyUntil: new Date(Date.now() + 40_000).toISOString(), quota: quota(990) })}
      />,
    );
    expect(screen.getByTestId('line-free').textContent).toBe('composer.freeHint');
    // the quota is low but a free reply never asks
    expect(screen.queryByTestId('quota-low-note')).toBeNull();
    type('สวัสดีค่ะ');
    fireEvent.click(screen.getByTestId('send-button'));
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
    expect(h.review.mock.calls[0]?.[0]).toMatchObject({ conversationId: 'c1', text: 'สวัสดีค่ะ' });
    expect(h.send.mock.calls[0]?.[0]).toMatchObject({ id: 'c1', text: 'สวัสดีค่ะ', images: [] });
  });

  it('the AI check switched off (as it starts): the reply goes out as typed, nobody asks the AI', async () => {
    h.reviewOn = false;
    try {
      render(
        <LineComposer detail={detail({ freeReplyUntil: new Date(Date.now() + 40_000).toISOString() })} />,
      );
      type('สวัสดีค่ะ');
      fireEvent.click(screen.getByTestId('send-button'));
      await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
      expect(h.review).not.toHaveBeenCalled();
    } finally {
      h.reviewOn = true;
    }
  });

  it('the AI found issues: nothing is sent; the rewrite, as typed, or edit by hand', async () => {
    h.review.mockResolvedValue({
      verdict: 'issues',
      issues: [{ code: 'ai_fact', message: 'ทดลองฟรี 1 เดือน', severity: 'error' }],
      rewrite: 'ทดลองฟรี 1 เดือนค่ะ',
    });
    render(<LineComposer detail={detail()} />);
    type('ทดลองฟรี 7 วัน');
    fireEvent.click(screen.getByTestId('send-button'));
    expect((await screen.findByTestId('draft-review')).textContent).toContain('ทดลองฟรี 1 เดือน');
    expect(h.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('review-edit'));
    expect(screen.queryByTestId('draft-review')).toBeNull();
    fireEvent.click(screen.getByTestId('send-button'));
    fireEvent.click(await screen.findByTestId('review-use-rewrite'));
    expect(h.send.mock.calls[0]?.[0]).toMatchObject({ text: 'ทดลองฟรี 1 เดือนค่ะ' });
    fireEvent.click(screen.getByTestId('send-button'));
    fireEvent.click(await screen.findByTestId('review-send-original'));
    expect(h.send.mock.calls[1]?.[0]).toMatchObject({ text: 'ทดลองฟรี 7 วัน' });
  });

  it('a failed check never blocks the team: it sends', async () => {
    h.review.mockRejectedValue(new Error('down'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    render(<LineComposer detail={detail()} />);
    type('ข้อความ');
    fireEvent.click(screen.getByTestId('send-button'));
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('a push with plenty of quota says it is a push and sends at once', async () => {
    render(<LineComposer detail={detail()} />);
    expect(screen.getByTestId('line-push').textContent).toBe('composer.pushHint{"n":1}');
    type('ข้อความ');
    fireEvent.click(screen.getByTestId('send-button'));
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('confirm-push')).toBeNull();
  });

  it('under 10 % left a push is warned about and only goes after the person confirms', async () => {
    render(<LineComposer detail={detail({ quota: quota(950) })} />);
    expect(screen.getByTestId('quota-low-note').textContent).toContain(
      'composer.quotaLow{"left":"50","limit":"1,000"}',
    );
    type('ข้อความ');
    fireEvent.click(screen.getByTestId('send-button'));
    fireEvent.click(await screen.findByTestId('confirm-push'));
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it('a used-up quota with no free reply blocks the box', () => {
    render(<LineComposer detail={detail({ quota: quota(1000) })} />);
    expect(screen.getByTestId('line-push').textContent).toBe('composer.quotaExhausted');
    expect((screen.getByTestId('composer-text') as HTMLTextAreaElement).disabled).toBe(true);
    expect((screen.getByTestId('send-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('a refusal from the server is said in Thai in the box; a blocked customer is warned about', async () => {
    h.send.mockImplementation((_v, o) =>
      o.onError(
        new ApiError({ status: 409, code: 'CONFLICT', message: 'x', details: { reason: 'quota_exhausted' } }),
      ),
    );
    render(<LineComposer detail={detail({}, { blocked: true })} />);
    expect(screen.getByTestId('blocked-note')).toBeTruthy();
    type('ข้อความ');
    fireEvent.click(screen.getByTestId('send-button'));
    expect((await screen.findByTestId('send-error')).textContent).toBe(
      'lineErrors.quota_exhausted{"defaultValue":"lineErrors.generic"}',
    );
  });

  it('a message edited after a failed send gets its own id, so the server cannot answer with the stored one', async () => {
    h.send.mockImplementation((_v, o) =>
      o.onError(new ApiError({ status: 503, code: 'UNAVAILABLE', message: 'x' })),
    );
    render(<LineComposer detail={detail()} />);
    type('ข้อความแรก');
    fireEvent.click(screen.getByTestId('send-button'));
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
    const first = h.send.mock.calls[0]?.[0] as { clientId: string };
    h.send.mockImplementation(() => undefined);
    type('ข้อความที่แก้แล้ว');
    fireEvent.click(screen.getByTestId('send-button'));
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(2));
    const second = h.send.mock.calls[1]?.[0] as { clientId: string; text: string };
    expect(second.text).toBe('ข้อความที่แก้แล้ว');
    expect(second.clientId).not.toBe(first.clientId);
  });

  it('an OA that is not connected cannot be answered', () => {
    render(<LineComposer detail={detail({ canReply: false, replyBlock: 'no_account' })} />);
    expect(screen.getByTestId('line-push').textContent).toBe('lineBlock.no_account');
    expect((screen.getByTestId('send-button') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the Facebook / Instagram reply box: AI checks every send', () => {
  beforeEach(() => {
    h.send.mockReset();
    h.review.mockReset();
  });
  const meta = (): PageDetail => ({
    ...detail({}, { channel: 'messenger', windowFreeEndsAt: new Date(Date.now() + 3_600_000).toISOString() }),
    messages: [
      {
        id: 'm1',
        direction: 'in',
        sender: 'customer',
        text: 'ทดลองฟรีกี่วันคะ',
        imageUrl: null,
        sentAt: NOW,
        authorName: null,
        via: null,
      },
    ] as PageDetail['messages'],
    line: null,
  });
  const typeAndSend = (text: string) => {
    fireEvent.change(screen.getByTestId('composer-text'), { target: { value: text } });
    fireEvent.click(screen.getByTestId('send-button'));
  };

  it('ok → sent at once, with the chat as context', async () => {
    h.review.mockResolvedValue({ verdict: 'ok', issues: [], rewrite: null });
    render(<Composer detail={meta()} />);
    typeAndSend('ทดลองฟรี 1 เดือนค่ะ');
    expect(screen.getByTestId('send-button').textContent).toContain('review.checking');
    await waitFor(() => expect(h.send).toHaveBeenCalledTimes(1));
    expect(h.review.mock.calls[0]?.[0]).toMatchObject({
      conversationId: 'c1',
      context: [{ from: 'customer', text: 'ทดลองฟรีกี่วันคะ' }],
    });
    expect(h.send.mock.calls[0]?.[0]).toMatchObject({ text: 'ทดลองฟรี 1 เดือนค่ะ' });
  });

  it('issues → the choices; "ส่งของเดิม" sends as typed without asking again', async () => {
    h.review.mockResolvedValue({
      verdict: 'issues',
      issues: [{ code: 'ai_off_topic', message: 'ลูกค้าถามจำนวนวันทดลอง', severity: 'warn' }],
      rewrite: 'ทดลองฟรี 1 เดือนค่ะ',
    });
    render(<Composer detail={meta()} />);
    typeAndSend('ราคา 299 ค่ะ');
    expect((await screen.findByTestId('draft-rewrite')).textContent).toBe('ทดลองฟรี 1 เดือนค่ะ');
    expect(screen.getByTestId('review-use-rewrite')).toBeTruthy();
    expect(screen.getByTestId('review-edit')).toBeTruthy();
    expect(h.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('review-send-original'));
    expect(h.send.mock.calls[0]?.[0]).toMatchObject({ text: 'ราคา 299 ค่ะ', confirmWrongFacts: true });
    expect(screen.queryByTestId('draft-review')).toBeNull();
  });
});

describe('the LINE conversation', () => {
  // jsdom has no layout: the chat scrolls to its newest message with this
  Element.prototype.scrollIntoView = vi.fn();
  const msg = (over: Record<string, unknown>) => ({
    id: `m${Math.random()}`,
    direction: 'in',
    sender: 'customer',
    text: 'x',
    imageUrl: null,
    sentAt: NOW,
    authorName: null,
    via: null,
    ...over,
  });
  beforeEach(() => {
    h.read.mockReset();
    h.retry.mockReset();
  });

  it('a chat that needs staff: the banner, and the done button gives the chat back to the AI', () => {
    h.patch.mockReset();
    h.detail = {
      ...detail({}, { needsStaff: true, aiPaused: true }),
      messages: [msg({ id: 'a', kind: 'text', text: 'ขอคุยคน' })],
    };
    render(<Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    expect(screen.getByTestId('needs-staff-banner').textContent).toBe('conversation.needsStaff');
    fireEvent.click(screen.getByRole('button', { name: /conversation\.staffDone/ }));
    expect(h.patch).toHaveBeenCalledWith({ id: 'c1', body: { staffDone: true } });
  });

  it('shows text, a sticker picture, pictures, the follow event, the team’s sent message and how it went out', () => {
    h.detail = {
      ...detail(
        { lead: { id: 'L1', ref: 'abc', name: 'Boat', stage: 'talking' } },
        { unread: true, shop: { tenantId: 't9', name: 'ร้านบอท', source: 'lead' } },
      ),
      messages: [
        msg({ id: 'f', sender: 'system', kind: 'follow', text: 'ลูกค้าเพิ่มร้านเป็นเพื่อน' }),
        msg({ id: 'a', kind: 'text', text: 'อยากลองใช้' }),
        msg({ id: 's', kind: 'sticker', text: '[ลูกค้าส่งสติกเกอร์]', stickerUrl: 'https://s.test/1.png' }),
        msg({ id: 'i', kind: 'image', text: '[ลูกค้าส่งรูปภาพ]', images: ['https://s.test/p.jpg'] }),
        msg({
          id: 'o',
          direction: 'out',
          sender: 'staff',
          kind: 'text',
          text: 'ยินดีค่ะ',
          authorName: 'เซลส์',
          via: 'reply',
          delivery: 'sent',
        }),
      ],
    };
    render(<Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    expect(screen.getByTestId('msg-system').textContent).toContain('lineEvent.follow');
    expect(screen.getByTestId('msg-sticker').getAttribute('src')).toBe('https://s.test/1.png');
    expect(screen.getByTestId('msg-image').getAttribute('src')).toBe('https://s.test/p.jpg');
    const staff = screen.getByTestId('msg-staff');
    expect(staff.textContent).toBe('ยินดีค่ะ');
    expect(staff.parentElement?.textContent).toContain('conversation.viaReply');
    // the lead and the shop of the matched user are one tap away; the Facebook-only controls are not here
    expect(screen.getByTestId('open-lead').getAttribute('href')).toBe('/platform/sales?lead=L1');
    expect(screen.getByTestId('open-shop').textContent).toContain('ร้านบอท');
    expect(screen.queryByLabelText('side.type')).toBeNull();
    // opening it reads it
    expect(h.read).toHaveBeenCalledWith('c1');
  });

  it('opens at the newest message; a new one follows a reader at the bottom but never moves one reading above', () => {
    // jsdom has no layout: a box 2000px tall (400 visible) whose scrollTop is kept, like a real one
    let height = 2000;
    const top = new WeakMap<object, number>();
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => height);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    Object.defineProperty(HTMLElement.prototype, 'scrollTop', {
      configurable: true,
      get() {
        return top.get(this) ?? 0;
      },
      set(v: number) {
        top.set(this, v);
      },
    });
    try {
      const open = (ids: string[]) => {
        h.detail = { ...detail(), messages: ids.map((id) => msg({ id, kind: 'text', text: id })) };
        return <Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />;
      };
      const r = render(open(['a', 'b']));
      const list = () => screen.getByTestId('message-list');
      expect(list().scrollTop).toBe(2000);
      height = 2300;
      r.rerender(open(['a', 'b', 'c']));
      expect(list().scrollTop).toBe(2300);
      list().scrollTop = 300;
      fireEvent.scroll(list());
      height = 2600;
      r.rerender(open(['a', 'b', 'c', 'd']));
      expect(list().scrollTop).toBe(300);
    } finally {
      vi.restoreAllMocks();
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollTop');
    }
  });

  it('a picture keeps its first link when the next poll signs a new one (it would reload and jump the chat every 10 seconds)', () => {
    const open = (url: string) => {
      h.detail = { ...detail(), messages: [msg({ id: 'i', kind: 'image', text: 'x', images: [url] })] };
      return <Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />;
    };
    const r = render(open('https://s.test/p.jpg?sig=1'));
    r.rerender(open('https://s.test/p.jpg?sig=2'));
    expect(screen.getByTestId('msg-image').getAttribute('src')).toBe('https://s.test/p.jpg?sig=1');
  });

  it('a message that failed says why and "ส่งใหม่" sends it again; a queued one says it is sending', () => {
    h.detail = {
      ...detail(),
      messages: [
        msg({
          id: 'bad',
          direction: 'out',
          sender: 'staff',
          text: 'ส่งไม่ไป',
          delivery: 'failed',
          error: 'not_friend',
        }),
        msg({ id: 'q', direction: 'out', sender: 'staff', text: 'รอ', delivery: 'queued' }),
      ],
    };
    render(<Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    expect(screen.getByTestId('delivery-failed').textContent).toContain('lineErrors.not_friend');
    expect(screen.getByTestId('delivery-queued').textContent).toBe('conversation.sending');
    fireEvent.click(within(screen.getByTestId('delivery-failed')).getByRole('button'));
    expect(h.retry).toHaveBeenCalledWith('bad');
    // nothing unread: nothing to mark
    expect(h.read).not.toHaveBeenCalled();
  });
});

const READ = '2026-11-18T03:32:00Z'; // 10:32 in Bangkok

describe('read state in the list (one mark for the whole team)', () => {
  const render_ = (items: PageConversation[], onQuery = vi.fn()) => {
    render(
      <ThreadList
        data={list(items)}
        loading={false}
        error={false}
        query={q()}
        onQuery={onQuery}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    return onQuery;
  };

  it('an unread row is bold with the badge; a read one is not; hovering says who read it and when', () => {
    render_([
      conv({ id: 'u', unread: true, name: 'ยังไม่อ่าน' }),
      conv({ id: 'r', unread: false, readAt: READ, readBy: 'สมชาย', name: 'อ่านแล้ว' }),
    ]);
    const [unread, read] = screen.getAllByTestId('page-row') as HTMLElement[];
    expect(unread?.dataset.unread).toBe('true');
    expect(unread?.querySelector('.font-bold')?.textContent).toBe('ยังไม่อ่าน');
    expect(unread?.title).toBe('row.unreadTitle');
    expect(read?.dataset.unread).toBeUndefined();
    expect(read?.querySelector('.font-bold')).toBeNull();
    expect(within(read as HTMLElement).queryByTestId('unread-badge')).toBeNull();
    expect(read?.title).toBe('row.readBy{"name":"สมชาย","time":"10:32"}');
  });

  it('the "unread" tab carries the team’s unread count and filters', () => {
    const onQuery = render_([conv()]);
    const tab = screen.getByRole('tab', { name: /tabs\.unread/ });
    expect(screen.getByTestId('count-unread').textContent).toBe('2');
    fireEvent.click(tab);
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'unread' });
  });

  it('opening a chat reads it; "ทำเป็นยังไม่อ่าน" marks it back and leaves the chat', () => {
    h.read.mockReset();
    h.unread.mockReset();
    h.detail = detail({}, { unread: true });
    const onBack = vi.fn();
    render(<Conversation id="c1" onBack={onBack} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    expect(h.read).toHaveBeenCalledWith('c1');
    fireEvent.click(screen.getByTestId('mark-unread'));
    expect(h.unread).toHaveBeenCalledTimes(1);
    expect(h.unread.mock.calls[0]?.[0]).toBe('c1');
    // back to the list once it is saved (else the open chat would read itself again)
    const opts = h.unread.mock.calls[0]?.[1] as { onSuccess: () => void } | undefined;
    opts?.onSuccess();
    expect(onBack).toHaveBeenCalled();
  });

  it('the header says who read it and when', () => {
    h.detail = detail({}, { unread: false, readAt: READ, readBy: 'สมชาย' });
    render(<Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    expect(screen.getByTestId('read-info').textContent).toContain(
      'row.readBy{"name":"สมชาย","time":"10:32"}',
    );
  });
});

describe('work status', () => {
  it('the list row has a coloured status chip (the assignee on "in progress"); the AI hand-over is the red one', () => {
    render(
      <ThreadList
        data={list([
          conv({ id: 'a', status: 'in_progress', assignee: 'สมชาย' }),
          conv({ id: 'b', status: 'done' }),
          conv({ id: 'c', status: 'needs_staff', needsStaff: true }),
        ])}
        loading={false}
        error={false}
        query={q()}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    const rows = screen.getAllByTestId('page-row');
    const a = within(rows[0] as HTMLElement).getByTestId('status-chip');
    expect(a.textContent).toBe('status.in_progress · สมชาย');
    expect(a.className).toContain('text-warning');
    expect(within(rows[1] as HTMLElement).getByTestId('status-chip').className).toContain('text-success');
    expect(within(rows[2] as HTMLElement).getByTestId('needs-staff-chip').className).toContain(
      'text-destructive',
    );
  });

  it('status chips filter and carry the counts of each status', () => {
    const onQuery = vi.fn();
    render(
      <ThreadList
        data={list([conv()])}
        loading={false}
        error={false}
        query={q()}
        onQuery={onQuery}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('count-status-new').textContent).toBe('3');
    expect(screen.getByTestId('count-status-in_progress').textContent).toBe('1');
    expect(screen.getByTestId('count-status-waiting_customer').textContent).toBe('2');
    expect(screen.getByTestId('count-status-done').textContent).toBe('4');
    fireEvent.click(screen.getByTestId('status-filter-waiting_customer'));
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'all', status: 'waiting_customer' });
    fireEvent.click(screen.getByTestId('status-filter-all'));
    expect(onQuery).toHaveBeenLastCalledWith({ filter: 'all', status: undefined });
  });

  it('the header dropdown sets the status; the hand-over shows but cannot be picked', () => {
    h.patch.mockReset();
    h.detail = detail({}, { status: 'in_progress' });
    const { unmount } = render(
      <Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />,
    );
    const select = screen.getByTestId('status-select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual([
      'new',
      'in_progress',
      'waiting_customer',
      'done',
    ]);
    fireEvent.change(select, { target: { value: 'done' } });
    expect(h.patch).toHaveBeenCalledWith({ id: 'c1', body: { workStatus: 'done' } });
    unmount();
    h.detail = detail({}, { status: 'needs_staff', needsStaff: true });
    render(<Conversation id="c1" onBack={vi.fn()} panelOpen={false} onPanel={vi.fn()} allTags={[]} />);
    const staff = screen.getByTestId('status-select') as HTMLSelectElement;
    expect(staff.value).toBe('needs_staff');
    expect((staff.options[0] as HTMLOptionElement).disabled).toBe(true);
  });
});

describe('shop link and notes in the side panel', () => {
  const panel = (
    c: Partial<PageConversation> = {},
    notes: PageDetail['notes'] = [],
    allTags: string[] = [],
  ) => render(<SidePanel conversation={conv(c)} lead={null} notes={notes} allTags={allTags} />);

  it('the row shows the shop name; the panel says where it came from and links to the tenant page', () => {
    const { unmount } = render(
      <ThreadList
        data={list([
          conv({ shop: { tenantId: 't1', name: 'Dress me Up', source: 'verified' } }),
          conv({ id: 'x' }),
        ])}
        loading={false}
        error={false}
        query={q()}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    const rows = screen.getAllByTestId('page-row');
    expect(within(rows[0] as HTMLElement).getByTestId('row-shop').textContent).toBe('Dress me Up');
    expect(within(rows[1] as HTMLElement).queryByTestId('row-shop')).toBeNull();
    unmount();
    panel({ shop: { tenantId: 't1', name: 'Dress me Up', source: 'verified' } });
    expect(screen.getByTestId('shop-link').getAttribute('href')).toBe('/platform/tenants/$id');
    expect(screen.getByTestId('shop-current').textContent).toContain('shop.source.verified');
  });

  it('searches our shops and links the picked one', () => {
    h.setShop.mockReset();
    h.shops = [{ id: 't7', slug: 'dress-me-up', name: 'Dress me Up Rental' }];
    panel();
    expect(screen.getByTestId('shop-section').textContent).toContain('shop.none');
    fireEvent.change(screen.getByTestId('shop-search'), { target: { value: 'dress' } });
    fireEvent.click(screen.getByTestId('shop-result'));
    expect(h.setShop.mock.calls[0]?.[0]).toEqual({ id: 'c1', tenantId: 't7', shopName: null });
  });

  it('a prospect that is not a customer yet is saved by the name typed in', () => {
    h.setShop.mockReset();
    h.shops = [];
    panel();
    fireEvent.change(screen.getByTestId('shop-search'), { target: { value: 'ร้านลองใจ' } });
    expect(screen.getByTestId('shop-results').textContent).toContain('shop.noMatch');
    fireEvent.click(screen.getByTestId('shop-typed'));
    expect(h.setShop.mock.calls[0]?.[0]).toEqual({ id: 'c1', tenantId: null, shopName: 'ร้านลองใจ' });
  });

  it('a shop set by the team can be removed; one that came from the lead or the AI cannot be removed from here', () => {
    h.setShop.mockReset();
    const { unmount } = panel({ shop: { tenantId: null, name: 'ร้านลองใจ', source: 'typed' } });
    fireEvent.click(screen.getByRole('button', { name: 'shop.remove' }));
    expect(h.setShop.mock.calls[0]?.[0]).toEqual({ id: 'c1', tenantId: null, shopName: null });
    unmount();
    panel({ shop: { tenantId: 't1', name: 'ร้านบอท', source: 'lead' } });
    expect(screen.queryByRole('button', { name: 'shop.remove' })).toBeNull();
  });

  it('notes: the newest on top with author and time; adding trims, and an empty note cannot be added', () => {
    h.addNote.mockReset();
    panel({}, [
      { id: 'n2', text: 'โทรกลับพรุ่งนี้', authorName: 'สมชาย', createdAt: READ, pinned: false },
      {
        id: 'n1',
        text: 'ขอใบเสนอราคา',
        authorName: 'สมหญิง',
        createdAt: '2026-11-17T03:00:00Z',
        pinned: false,
      },
    ]);
    const notes = screen.getAllByTestId('note');
    expect(notes[0]?.textContent).toContain('โทรกลับพรุ่งนี้');
    expect(notes[0]?.textContent).toContain('สมชาย');
    expect(notes[1]?.textContent).toContain('สมหญิง');
    expect((screen.getByTestId('note-add') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByTestId('note-text'), { target: { value: '  ลูกค้าขอส่วนลด  ' } });
    fireEvent.click(screen.getByTestId('note-add'));
    expect(h.addNote.mock.calls[0]?.[0]).toEqual({ id: 'c1', text: 'ลูกค้าขอส่วนลด' });
  });

  it('with no notes it says so', () => {
    panel();
    expect(screen.getByTestId('notes-section').textContent).toContain('notes.empty');
  });

  it('notes: a pinned note is marked; pin, edit and delete (after a confirm) each send the right change', () => {
    h.updateNote.mockReset();
    h.deleteNote.mockReset();
    panel({}, [
      { id: 'n2', text: 'ปักไว้', authorName: 'สมชาย', createdAt: READ, pinned: true },
      { id: 'n1', text: 'ธรรมดา', authorName: 'สมหญิง', createdAt: READ, pinned: false },
    ]);
    const [pinned, plain] = screen.getAllByTestId('note') as HTMLElement[];
    expect(pinned?.textContent).toContain('notes.pinned');
    expect(plain?.textContent).not.toContain('notes.pinned');
    expect(screen.getByTestId('notes-section').textContent).toContain('notes.title (2)');
    fireEvent.click(within(plain as HTMLElement).getByTestId('note-pin'));
    expect(h.updateNote.mock.calls[0]?.[0]).toEqual({ id: 'c1', noteId: 'n1', pinned: true });
    fireEvent.click(within(pinned as HTMLElement).getByTestId('note-edit'));
    fireEvent.change(within(pinned as HTMLElement).getByRole('textbox'), { target: { value: '  แก้แล้ว ' } });
    fireEvent.click(within(pinned as HTMLElement).getByRole('button', { name: 'notes.save' }));
    expect(h.updateNote.mock.calls[1]?.[0]).toEqual({ id: 'c1', noteId: 'n2', text: 'แก้แล้ว' });
    fireEvent.click(within(plain as HTMLElement).getByTestId('note-delete'));
    expect(h.deleteNote).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'notes.delete' }));
    expect(h.deleteNote.mock.calls[0]?.[0]).toEqual({ id: 'c1', noteId: 'n1' });
  });

  it('tags: shown on the row and in the panel; adding reuses the spelling in use, × takes one off, no doubles', () => {
    h.setTags.mockReset();
    const { unmount } = render(
      <ThreadList
        data={list([conv({ tags: ['Softfit', 'VIP', 'ร้านเก่า', 'อื่น'] })])}
        loading={false}
        error={false}
        query={q()}
        onQuery={vi.fn()}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    expect(screen.getByTestId('row-tags').textContent).toBe('SoftfitVIPร้านเก่า+1');
    unmount();
    panel({ tags: ['VIP'] }, [], ['Softfit', 'VIP']);
    expect(screen.getAllByTestId('tag').map((t) => t.textContent)).toEqual(['VIP']);
    fireEvent.change(screen.getByTestId('tag-input'), { target: { value: ' softfit ' } });
    fireEvent.click(screen.getByTestId('tag-add'));
    expect(h.setTags.mock.calls[0]?.[0]).toEqual({ id: 'c1', tags: ['VIP', 'Softfit'] });
    fireEvent.change(screen.getByTestId('tag-input'), { target: { value: 'vip' } });
    expect((screen.getByTestId('tag-add') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'tags.remove{"name":"VIP"}' }));
    expect(h.setTags.mock.calls[1]?.[0]).toEqual({ id: 'c1', tags: [] });
  });

  it('the tag filter lists every tag in use and sets `tag`', () => {
    const onQuery = vi.fn();
    render(
      <ThreadList
        data={{ ...list([conv()]), tags: ['Softfit', 'VIP'] }}
        loading={false}
        error={false}
        query={q()}
        onQuery={onQuery}
        activeId={null}
        onOpen={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByTestId('tag-filter'), { target: { value: 'VIP' } });
    expect(onQuery).toHaveBeenCalledWith(expect.objectContaining({ tag: 'VIP' }));
  });
});

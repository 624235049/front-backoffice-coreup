import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiChatAdmin } from '@/features/platform/ai-chat-api';
import { AiBalance } from '@/features/platform/components/ai-balance';
import common from '@/locales/th/common.json';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({ manage: true, add: vi.fn() }));
vi.mock('@/lib/permissions', () => ({ useCan: (p: string) => (p === 'platform:manage' ? h.manage : true) }));
vi.mock('@/features/platform/ai-chat-api', () => ({
  useAddAiTokens: () => ({ mutate: h.add, isPending: false }),
}));

const i18n = i18next.createInstance();
beforeAll(async () => {
  await i18n.use(initReactI18next).init({
    lng: 'th',
    resources: { th: { platform, common } },
    defaultNS: 'platform',
    interpolation: { escapeValue: false },
  });
});
beforeEach(() => {
  h.manage = true;
  h.add.mockClear();
});
afterEach(cleanup);

const view = (over: Partial<AiChatAdmin> = {}) =>
  render(
    <I18nextProvider i18n={i18n}>
      <AiBalance
        id="t1"
        d={
          {
            allowance: 'addon',
            carriesOver: true,
            quotaTokens: 120_000_000,
            usedTokens: 106_034_903,
            giftTokens: 0,
            giftLeftTokens: 0,
            state: 'near',
            ...over,
          } as AiChatAdmin
        }
      />
    </I18nextProvider>,
  );

describe('AiBalance', () => {
  it('shows given, used with the % and left in tokens, and the messages left', () => {
    view();
    const text = screen.getByTestId('ai-balance').textContent;
    expect(text).toContain('ให้ไปทั้งหมด 120,000,000 token · ใช้ไป 106,034,903 (88%) · เหลือ 13,965,097');
    expect(text).toContain('≈ 931 ข้อความ');
  });

  it('adds messages after a confirmation that says the tokens; a retry of the same dialog keeps its id', () => {
    view();
    const open = screen.getByRole('button', { name: 'เพิ่ม token' }) as HTMLButtonElement;
    expect(open.disabled).toBe(true);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '1000' } });
    fireEvent.click(open);
    expect(screen.getByText('เพิ่ม 15,000,000 token ให้ร้านนี้?')).toBeTruthy();
    const yes = screen.getAllByRole('button', { name: 'เพิ่ม token' }).at(-1) as HTMLElement;
    fireEvent.click(yes);
    fireEvent.click(yes);
    const [first, second] = h.add.mock.calls.map((c) => c[0]);
    expect(first).toMatchObject({ addMessages: 1000 });
    expect(second.requestId).toBe(first.requestId);
  });

  it('only the owner / admin may add', () => {
    h.manage = false;
    view();
    expect((screen.getByRole('textbox') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('ai-balance').textContent).toContain('เฉพาะเจ้าของและแอดมิน CoreUp');
  });
});

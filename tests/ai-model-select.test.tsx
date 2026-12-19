import { cleanup, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AiChatAdmin } from '@/features/platform/ai-chat-api';
import { AiModelSelect } from '@/features/platform/components/ai-model-select';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({ manage: true }));
vi.mock('@/lib/permissions', () => ({ useCan: (p: string) => (p === 'platform:manage' ? h.manage : true) }));
vi.mock('@/features/platform/ai-chat-api', () => ({
  usePatchAiChatAdmin: () => ({ mutate: vi.fn(), isPending: false }),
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
afterEach(cleanup);

const card = (over: Partial<AiChatAdmin> = {}) =>
  ({
    model: null,
    defaultModel: 'claude-haiku-5-5',
    month: '2026-12',
    inputTokens: 1_100_000,
    outputTokens: 123_000,
    costEstimateMinor: 176,
    avgCostPerReplyMinor: 1,
    ...over,
  }) as AiChatAdmin;

const view = (d: AiChatAdmin) =>
  render(
    <I18nextProvider i18n={i18n}>
      <AiModelSelect id="t1" d={d} />
    </I18nextProvider>,
  );

describe('AiModelSelect', () => {
  it("no override shows the system default with the default model, and this month's replies and cost", () => {
    h.manage = true;
    view(card());
    expect(screen.getByRole('combobox').textContent).toContain('ค่าเริ่มต้นของระบบ (Claude Haiku 5.5)');
    const usage = screen.getByTestId('ai-model-usage').textContent ?? '';
    expect(usage).toContain('1.2 ล้าน token');
    expect(usage).toContain('Haiku 5.5');
    expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(false);
  });

  it('a shop on an OpenAI model shows its label', () => {
    h.manage = true;
    view(card({ model: 'gpt-6.2-sol' }));
    expect(screen.getByRole('combobox').textContent).toContain('GPT-6.2 Sol');
    expect(screen.getByTestId('ai-model-usage').textContent).toContain('GPT-6.2 Sol');
  });

  it('only the owner / admin (platform:manage) can change it: others see it disabled with the reason', () => {
    h.manage = false;
    view(card());
    expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId('ai-model').textContent).toContain('เฉพาะเจ้าของและแอดมิน CoreUp');
  });
});

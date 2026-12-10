import { cleanup, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AiChatAdmin } from '@/features/platform/ai-chat-api';
import { AiModeSelect } from '@/features/platform/components/ai-mode-select';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({ write: true }));
vi.mock('@/lib/permissions', () => ({ useCan: () => h.write }));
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

const view = (mode: AiChatAdmin['mode']) =>
  render(
    <I18nextProvider i18n={i18n}>
      <AiModeSelect id="t1" d={{ mode } as AiChatAdmin} />
    </I18nextProvider>,
  );

describe('AiModeSelect', () => {
  it('"everyone" shows as a warning badge and the select shows the same label', () => {
    h.write = true;
    view('everyone');
    const badge = screen.getByTestId('ai-mode-badge');
    expect(badge.textContent).toBe('ตอบลูกค้าทุกคน');
    expect(badge.className).toContain('text-warning');
    expect(screen.getByRole('combobox').textContent).toContain('ตอบลูกค้าทุกคน');
  });

  it('off says test first; testers has no such hint', () => {
    h.write = true;
    view('off');
    expect(screen.getByTestId('ai-mode').textContent).toContain('ลองกับคนที่เลือกก่อน');
    cleanup();
    view('testers');
    expect(screen.getByTestId('ai-mode').textContent).not.toContain('ลองกับคนที่เลือกก่อน');
  });

  it('read-only roles see it disabled', () => {
    h.write = false;
    view('testers');
    expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(true);
  });
});

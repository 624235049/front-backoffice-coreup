import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { TeamReplySwitch } from '@/features/platform/components/team-reply-switch';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({ write: true, mutate: vi.fn() }));
vi.mock('@/lib/permissions', () => ({ useCan: () => h.write }));
vi.mock('@/features/platform/api', () => ({
  usePatchTenant: () => ({ mutate: h.mutate, isPending: false }),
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
  h.write = true;
  h.mutate.mockReset();
});

const view = (teamCanReply: boolean) =>
  render(
    <I18nextProvider i18n={i18n}>
      <TeamReplySwitch d={{ id: 't1', teamCanReply }} />
    </I18nextProvider>,
  );

describe('TeamReplySwitch', () => {
  it('shows the Thai label, the current state, and sends the flipped value', () => {
    view(false);
    expect(screen.getByText('อนุญาตให้ทีม CoreUp ตอบลูกค้าแทนร้าน')).toBeTruthy();
    const box = screen.getByRole('checkbox');
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(box);
    expect(h.mutate).toHaveBeenCalledWith({ teamCanReply: true }, expect.anything());
  });

  it('is on when the shop allows it and read-only roles cannot change it', () => {
    h.write = false;
    view(true);
    const box = screen.getByRole('checkbox');
    expect(box.getAttribute('aria-checked')).toBe('true');
    expect((box as HTMLButtonElement).disabled).toBe(true);
  });
});

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import i18next from 'i18next';
import { I18nextProvider, initReactI18next } from 'react-i18next';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CoreupContact } from '@/features/platform/ai-chat-api';
import { UrgentCoreupLine } from '@/features/platform/components/urgent-coreup-line';
import platform from '@/locales/th/platform.json';

const h = vi.hoisted(() => ({
  write: true,
  mutate: vi.fn(),
  contacts: { isPending: false, isError: false, data: [] as unknown[] },
}));
vi.mock('@/lib/permissions', () => ({ useCan: () => h.write }));
vi.mock('@/features/platform/ai-chat-api', () => ({
  usePatchAiChatAdmin: () => ({ mutate: h.mutate, isPending: false }),
  useCoreupContacts: () => h.contacts,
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
  h.contacts.data = [];
});

const pim: CoreupContact = {
  lineUserId: 'Upim',
  name: 'คุณพิม เจ้าของ Softfit',
  pictureUrl: null,
  linked: true,
};
const nok: CoreupContact = { lineUserId: 'Unok', name: 'คุณนก', pictureUrl: null, linked: true };
const gone: CoreupContact = { lineUserId: 'Ugone', name: null, pictureUrl: null, linked: false };

const view = (
  urgentToCoreupLine: { enabled: boolean; lineUserIds: string[] },
  contacts: CoreupContact[] = [],
) => {
  h.contacts.data = contacts;
  return render(
    <I18nextProvider i18n={i18n}>
      <UrgentCoreupLine id="t1" d={{ urgentToCoreupLine }} />
    </I18nextProvider>,
  );
};

describe('UrgentCoreupLine', () => {
  it('shows the Thai title, the switch state, and sends the flipped switch with the picks kept', () => {
    view({ enabled: false, lineUserIds: ['Upim'] }, [pim]);
    expect(screen.getByText('แจ้งเรื่องด่วนทาง LINE ของ CoreUp')).toBeTruthy();
    const box = screen.getByRole('checkbox');
    expect(box.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(box);
    expect(h.mutate).toHaveBeenCalledWith(
      { urgentToCoreupLine: { enabled: true, lineUserIds: ['Upim'] } },
      expect.anything(),
    );
  });

  it('lists the linked contacts by the team name and picks / removes one, keeping the switch as it is', () => {
    view({ enabled: true, lineUserIds: ['Upim'] }, [pim, nok]);
    const rows = within(screen.getByTestId('urgent-coreup-contacts')).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining('คุณพิม เจ้าของ Softfit'),
      expect.stringContaining('คุณนก'),
    ]);
    fireEvent.click(within(rows[1] as HTMLElement).getByRole('button'));
    expect(h.mutate).toHaveBeenLastCalledWith(
      { urgentToCoreupLine: { enabled: true, lineUserIds: ['Upim', 'Unok'] } },
      expect.anything(),
    );
    fireEvent.click(within(rows[0] as HTMLElement).getByRole('button'));
    expect(h.mutate).toHaveBeenLastCalledWith(
      { urgentToCoreupLine: { enabled: true, lineUserIds: [] } },
      expect.anything(),
    );
  });

  it('warns when it is on with nobody picked, and says when no contact is linked to the shop', () => {
    view({ enabled: true, lineUserIds: [] });
    expect(screen.getByText('เปิดอยู่แต่ยังไม่ได้เลือกผู้รับ ระบบจะไม่ส่งข้อความหาใคร')).toBeTruthy();
    expect(screen.getByText(/ยังไม่มีผู้ติดต่อใน LINE ของ CoreUp ที่ผูกกับร้านนี้/)).toBeTruthy();
  });

  it('marks a picked person whose link is gone, so the team can take them off', () => {
    view({ enabled: true, lineUserIds: ['Ugone'] }, [gone]);
    const row = within(screen.getByTestId('urgent-coreup-contacts')).getByRole('listitem');
    expect(row.textContent).toContain('ไม่มีชื่อ');
    expect(row.textContent).toContain('ไม่ได้ผูกกับร้านนี้แล้ว');
    fireEvent.click(within(row).getByRole('button'));
    expect(h.mutate).toHaveBeenCalledWith(
      { urgentToCoreupLine: { enabled: true, lineUserIds: [] } },
      expect.anything(),
    );
  });

  it('is read-only for roles without platform:write', () => {
    h.write = false;
    view({ enabled: true, lineUserIds: ['Upim'] }, [pim, nok]);
    expect((screen.getByRole('checkbox') as HTMLButtonElement).disabled).toBe(true);
    for (const b of within(screen.getByTestId('urgent-coreup-contacts')).getAllByRole('button'))
      expect((b as HTMLButtonElement).disabled).toBe(true);
  });
});

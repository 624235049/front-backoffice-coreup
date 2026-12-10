import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCan } from '@/lib/permissions';
import { type AiChatAdmin, usePatchAiChatAdmin } from '../ai-chat-api';

const MODES = ['off', 'testers', 'everyone'] as const;
const BADGE = { off: 'outline', testers: 'secondary', everyone: 'warning' } as const;

/**
 * Tenant detail › AI: who the shop's AI answers (off / testers only / every customer) with the current mode as a badge.
 * "everyone" asks for a confirm and is not offered while off: the API refuses off → everyone (test with testers first).
 */
export function AiModeSelect({ id, d }: { id: string; d: AiChatAdmin }) {
  const { t } = useTranslation('platform');
  const canWrite = useCan('platform:write');
  const patch = usePatchAiChatAdmin(id);
  const [confirm, setConfirm] = useState(false);
  const set = (mode: AiChatAdmin['mode'], onDone?: () => void) =>
    patch.mutate(
      { mode },
      {
        onSuccess: () => {
          toast.success(t(`aiChat.who.set.${mode}`));
          onDone?.();
        },
      },
    );

  return (
    <section className="grid gap-2" data-testid="ai-mode">
      <label htmlFor="ai-chat-mode" className="flex flex-wrap items-center gap-2 text-sm font-medium">
        {t('aiChat.who.label')}
        <Badge variant={BADGE[d.mode]} data-testid="ai-mode-badge">
          {t(`aiChat.who.now.${d.mode}`)}
        </Badge>
      </label>
      <Select
        value={d.mode}
        disabled={!canWrite || patch.isPending}
        onValueChange={(m) => {
          const mode = m as AiChatAdmin['mode'];
          if (mode === d.mode) return;
          if (mode === 'everyone') return setConfirm(true);
          set(mode);
        }}
      >
        <SelectTrigger id="ai-chat-mode" className="max-w-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {MODES.map((m) => (
            <SelectItem key={m} value={m} disabled={m === 'everyone' && d.mode === 'off'}>
              {t(`aiChat.who.options.${m}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {d.mode === 'off' ? <p className="text-xs text-muted-foreground">{t('aiChat.who.testFirst')}</p> : null}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('aiChat.who.confirmTitle')}
        description={t('aiChat.who.confirmBody')}
        confirmLabel={t('aiChat.who.confirmYes')}
        pending={patch.isPending}
        onConfirm={() => set('everyone', () => setConfirm(false))}
      />
    </section>
  );
}

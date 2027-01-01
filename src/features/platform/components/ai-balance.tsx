import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useCan } from '@/lib/permissions';
import { type AiChatAdmin, useAddAiTokens } from '../ai-chat-api';
import { useIntlLocale } from '../format';
import { TOKENS_PER_MESSAGE } from '../tokens';

/** The shop's AI tokens: given, used and left over every month, and the team's way to add some (never billed, never expires). */
export function AiBalance({ id, d }: { id: string; d: AiChatAdmin }) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const canManage = useCan('platform:manage');
  const add = useAddAiTokens(id);
  const [text, setText] = useState('');
  // one id per opened dialog: a retry of the same click never adds twice
  const [requestId, setRequestId] = useState<string | null>(null);
  const n = (v: number) => v.toLocaleString(locale);
  const left = Math.max(0, d.quotaTokens - d.usedTokens);
  const pct = d.quotaTokens > 0 ? Math.min(100, Math.floor((d.usedTokens / d.quotaTokens) * 100)) : 100;
  const messages = /^\d{1,7}$/.test(text.trim()) ? Number(text.trim()) : 0;
  const params = { tokens: n(messages * TOKENS_PER_MESSAGE), messages: n(messages) };
  return (
    <section className="grid gap-3 rounded-lg border p-3" data-testid="ai-balance">
      <div>
        <p className={d.state === 'ok' ? 'font-medium' : 'font-medium text-destructive'}>
          {t(d.carriesOver || d.allowance === 'free' ? 'aiChat.balance.line' : 'aiChat.balance.lineMonth', {
            given: n(d.quotaTokens),
            used: n(d.usedTokens),
            pct,
            left: n(left),
          })}
        </p>
        <p className="text-sm text-muted-foreground">
          {t('aiChat.balance.messages', { messages: n(Math.floor(left / TOKENS_PER_MESSAGE)) })}{' '}
          {t(`aiChat.allowance.${d.allowance}`)}
          {d.giftTokens > 0 ? ` · ${t('aiChat.balance.gift', { left: n(d.giftLeftTokens) })}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor="ai-add-messages" className="grid gap-1 text-sm">
          <span className="font-medium">{t('aiChat.balance.add')}</span>
          <Input
            id="ai-add-messages"
            inputMode="numeric"
            className="w-32"
            value={text}
            disabled={!canManage}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <Button
          variant="outline"
          disabled={!canManage || messages < 1 || messages > 1_000_000}
          onClick={() => setRequestId(crypto.randomUUID())}
        >
          {t('aiChat.balance.action')}
        </Button>
        {messages > 0 ? (
          <span className="pb-2 text-sm text-muted-foreground">= {params.tokens} token</span>
        ) : null}
      </div>
      {canManage ? null : <p className="text-xs text-muted-foreground">{t('aiChat.balance.ownerOnly')}</p>}
      <ConfirmDialog
        open={requestId !== null}
        onOpenChange={(open) => {
          if (!open) setRequestId(null);
        }}
        title={t('aiChat.balance.confirmTitle', params)}
        description={t('aiChat.balance.confirmBody', params)}
        confirmLabel={t('aiChat.balance.action')}
        pending={add.isPending}
        onConfirm={() =>
          requestId &&
          add.mutate(
            { addMessages: messages, requestId },
            {
              onSuccess: () => {
                setRequestId(null);
                setText('');
                toast.success(t('aiChat.balance.done', params));
              },
            },
          )
        }
      />
    </section>
  );
}

import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCan } from '@/lib/permissions';
import { type AiChatAdmin, usePatchAiChatAdmin } from '../ai-chat-api';
import { formatMoney, useIntlLocale } from '../format';

const DEFAULT = 'default';
const MODELS = { 'claude-haiku-5-5': 'Haiku 5.5', 'claude-sonnet-5-5': 'Sonnet 5.5' } as const;
const labelOf = (model: string) => MODELS[model as keyof typeof MODELS] ?? model;

/**
 * Tenant detail › AI: which model answers this shop's customers. "ค่าเริ่มต้นของระบบ" = the platform default (env `AI_CHAT_MODEL`,
 * now Haiku); Sonnet 5.5 answers more flexibly but is slower and about 20 times the price per token. Only the platform owner / admin
 * (`platform:manage`) may change it; the API records who and when in the audit log.
 */
export function AiModelSelect({ id, d }: { id: string; d: AiChatAdmin }) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const canManage = useCan('platform:manage');
  const patch = usePatchAiChatAdmin(id);
  return (
    <section className="grid gap-2" data-testid="ai-model">
      <label htmlFor="ai-chat-model" className="text-sm font-medium">
        {t('aiChat.model.label')}
      </label>
      <Select
        value={d.model ?? DEFAULT}
        disabled={!canManage || patch.isPending}
        onValueChange={(v) =>
          patch.mutate(
            { model: v === DEFAULT ? null : (v as NonNullable<AiChatAdmin['model']>) },
            { onSuccess: () => toast.success(t('aiChat.model.saved')) },
          )
        }
      >
        <SelectTrigger id="ai-chat-model" className="max-w-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT}>
            {t('aiChat.model.default', { model: labelOf(d.defaultModel) })}
          </SelectItem>
          <SelectItem value="claude-sonnet-5-5">{labelOf('claude-sonnet-5-5')}</SelectItem>
          {d.model === 'claude-haiku-5-5' ? (
            <SelectItem value="claude-haiku-5-5">{labelOf('claude-haiku-5-5')}</SelectItem>
          ) : null}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {canManage ? t('aiChat.model.hint') : t('aiChat.model.ownerOnly')}
      </p>
      <p className="text-xs text-muted-foreground" data-testid="ai-model-usage">
        {t('aiChat.model.usage', {
          month: d.month,
          replies: d.used.toLocaleString(locale),
          cost: d.costEstimateMinor === null ? '-' : formatMoney(d.costEstimateMinor, locale),
          avg: d.avgCostPerReplyMinor === null ? '-' : formatMoney(d.avgCostPerReplyMinor, locale),
          model: labelOf(d.model ?? d.defaultModel),
        })}
      </p>
    </section>
  );
}

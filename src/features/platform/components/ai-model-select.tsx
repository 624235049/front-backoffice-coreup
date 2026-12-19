import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCan } from '@/lib/permissions';
import { type AiChatAdmin, usePatchAiChatAdmin } from '../ai-chat-api';
import { formatMoney, useIntlLocale } from '../format';
import { tokensText } from '../tokens';

const DEFAULT = 'default';
// Claude first, then OpenAI; the Select renders straight from this order
const MODELS = {
  'claude-haiku-5-5': 'Claude Haiku 5.5',
  'claude-sonnet-5-5': 'Claude Sonnet 5.5',
  'claude-opus-5-5': 'Claude Opus 5.5',
  'gpt-6-luna': 'GPT-6 Luna',
  'gpt-5.6-luna': 'GPT-5.6 Luna',
  'gpt-6.1-terra': 'GPT-6.1 Terra',
  'gpt-6.2-sol': 'GPT-6.2 Sol',
  'gpt-6.2-astra': 'GPT-6.2 Astra',
} as const satisfies Record<NonNullable<AiChatAdmin['model']>, string>;
const labelOf = (model: string) => MODELS[model as keyof typeof MODELS] ?? model;

/**
 * Tenant detail › AI: which model answers this shop's customers (any Claude or OpenAI chat model). "ค่าเริ่มต้นของระบบ" = the
 * platform default (env `AI_CHAT_MODEL`). Cheap models (Haiku, GPT-6 Luna) fit the AI Sale package best; the big ones are
 * smarter but cost far more per reply. Only the platform owner / admin (`platform:manage`) may change it; the API records who
 * and when in the audit log.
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
          {Object.entries(MODELS).map(([value, label]) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {canManage ? t('aiChat.model.hint') : t('aiChat.model.ownerOnly')}
      </p>
      <p className="text-xs text-muted-foreground" data-testid="ai-model-usage">
        {t('aiChat.model.usage', {
          month: d.month,
          tokens: tokensText(d.inputTokens + d.outputTokens, locale, (m) => t('aiChat.million', { n: m })),
          cost: d.costEstimateMinor === null ? '-' : formatMoney(d.costEstimateMinor, locale),
          avg: d.avgCostPerReplyMinor === null ? '-' : formatMoney(d.avgCostPerReplyMinor, locale),
          model: labelOf(d.model ?? d.defaultModel),
        })}
      </p>
    </section>
  );
}

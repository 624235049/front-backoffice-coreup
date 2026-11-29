import { ChevronDown, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AssistantAnswer } from '../assistant-api';
import { AssistantMarkdown } from './assistant-markdown';

type Triage = NonNullable<AssistantAnswer['triage']>;

const TRIAGE_STYLE: Record<
  Triage,
  { variant: 'success' | 'warning' | 'destructive' | 'outline'; cls?: string }
> = {
  shop: { variant: 'success' },
  team: { variant: 'outline', cls: 'border-transparent bg-blue-100 text-blue-700' },
  data_fix: { variant: 'warning' },
  code_fix: { variant: 'destructive' },
  none: { variant: 'outline' },
  unknown: { variant: 'outline', cls: 'text-muted-foreground' },
};

/** Satang → "฿1.23" (always 2 decimals, an estimate); "—" while the model's price is unknown. */
export const formatCost = (minor: number | null) => (minor === null ? '—' : `฿${(minor / 100).toFixed(2)}`);

/** A text the team may paste elsewhere (reply to a shop, hand-off to the developer): bordered box + copy. Never sent by the system. */
function CopyBox({ title, text, testId }: { title: string; text: string; testId: string }) {
  const { t } = useTranslation('assistant');
  return (
    <div className="grid gap-2 rounded-lg border border-dashed bg-card p-3" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold">{title}</h4>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9"
          onClick={() =>
            void navigator.clipboard.writeText(text).then(
              () => toast.success(t('copied')),
              () => toast.error(t('copyFailed')),
            )
          }
        >
          <Copy aria-hidden /> {t('copy')}
        </Button>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm">{text}</p>
    </div>
  );
}

/** One assistant answer: triage chip, the markdown answer, shop draft / developer hand-off, what it read, tokens and cost. */
export function AssistantAnswerView({ answer }: { answer: AssistantAnswer }) {
  const { t, i18n } = useTranslation('assistant');
  const n = (v: number) => v.toLocaleString(i18n.language === 'en' ? 'en-US' : 'th-TH');
  const style = answer.triage ? TRIAGE_STYLE[answer.triage] : null;
  return (
    <div className="grid max-w-[95%] gap-2" data-testid="assistant-answer">
      <div className="grid gap-2 rounded-2xl rounded-bl-sm border bg-card px-3 py-2">
        {answer.triage && style ? (
          <Badge variant={style.variant} className={style.cls} data-testid="assistant-triage">
            {t(`triage.${answer.triage}`)}
          </Badge>
        ) : null}
        <AssistantMarkdown text={answer.answer} />
      </div>
      {answer.draft ? (
        <CopyBox title={t('draft.title')} text={answer.draft} testId="assistant-draft" />
      ) : null}
      {answer.handoff ? (
        <CopyBox title={t('handoff.title')} text={answer.handoff} testId="assistant-handoff" />
      ) : null}
      <details className="group rounded-lg border bg-card/60 text-xs" data-testid="assistant-evidence">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 px-2.5 py-1.5 font-medium">
          <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden />
          {t('evidence', { count: answer.toolCalls.length })}
        </summary>
        <ul className="grid gap-2 border-t px-2.5 py-2">
          {answer.toolCalls.length === 0 ? <li className="text-muted-foreground">{t('noLookup')}</li> : null}
          {answer.toolCalls.map((c) => (
            <li key={`${c.name}${JSON.stringify(c.args)}${c.summary}`} className="grid gap-0.5">
              <span>{c.summary}</span>
              <code className="break-all text-[11px] text-muted-foreground">
                {c.name} {Object.keys(c.args).length > 0 ? JSON.stringify(c.args) : ''}
              </code>
            </li>
          ))}
        </ul>
      </details>
      <p className="text-xs text-muted-foreground">
        {t('tokens', {
          input: n(answer.usage.inputTokens),
          cacheRead: n(answer.usage.cacheReadTokens),
          output: n(answer.usage.outputTokens),
          cost: formatCost(answer.costMinor),
        })}{' '}
        · {answer.model}
      </p>
    </div>
  );
}

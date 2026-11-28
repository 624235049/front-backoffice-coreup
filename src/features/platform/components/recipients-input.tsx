import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseEmails } from '@/features/mail/lib';

export const MAX_RECIPIENTS = 3;

/** What is typed in the "ส่งถึงอีเมล" box: the valid addresses, and what is wrong with it (null = fine). */
export function readRecipients(text: string): {
  list: string[];
  problem: 'empty' | 'tooMany' | 'invalid' | null;
  invalid: string[];
} {
  const { valid, invalid } = parseEmails(text);
  const problem =
    invalid.length > 0
      ? 'invalid'
      : valid.length === 0
        ? 'empty'
        : valid.length > MAX_RECIPIENTS
          ? 'tooMany'
          : null;
  return { list: valid, problem, invalid };
}

/**
 * The recipients of a bill / receipt mail: starts as the shop owners' emails, editable (add, remove, up to 3). It never
 * changes the shop's login email: the choice is kept on the invoice only.
 */
export function RecipientsInput({
  id,
  value,
  onChange,
  original,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  /** the addresses it started with (the owners'), to say when they were changed */
  original: string[];
}) {
  const { t } = useTranslation('platform');
  const r = readRecipients(value);
  const changed = r.problem === null && r.list.join(',') !== original.join(',');
  return (
    <div className="grid gap-1.5" data-testid="recipients">
      <Label htmlFor={id}>{t('invoiceTool.recipients.label')}</Label>
      <Input
        id={id}
        data-testid="recipients-input"
        inputMode="email"
        autoComplete="off"
        value={value}
        aria-invalid={r.problem !== null}
        onChange={(e) => onChange(e.target.value)}
      />
      {r.problem ? (
        <p className="text-xs text-destructive" role="alert" data-testid="recipients-problem">
          {t(`invoiceTool.recipients.${r.problem}`, { list: r.invalid.join(', ') })}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {changed ? t('invoiceTool.recipients.changed') : t('invoiceTool.recipients.hint')}
        </p>
      )}
    </div>
  );
}

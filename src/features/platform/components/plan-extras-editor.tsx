import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney, parseBahtToMinor, useIntlLocale } from '../format';

export type ExtraRow = { description: string; price: string; free: boolean };
export const emptyExtra = (): ExtraRow => ({ description: '', price: '', free: false });

/** A price typed by a person: "1,500", "0", or a discount with a minus sign ("-500"); null when it is not a number. */
export function parseSignedBaht(input: string): number | null {
  const t = input.trim();
  const neg = t.startsWith('-');
  const minor = parseBahtToMinor(neg ? t.slice(1) : t);
  return minor === null ? null : neg ? -minor : minor;
}

/** Rows the team filled in → the API's extra lines; an untouched empty row is ignored. */
export function extrasPayload(rows: ExtraRow[]) {
  return rows
    .filter((r) => r.description.trim() !== '' || r.price.trim() !== '')
    .map((r) => ({
      description: r.description.trim(),
      unitMinor: parseSignedBaht(r.price) ?? 0,
      free: r.free || undefined,
    }));
}

/** What is wrong with the rows (null = fine): a name and a number are needed, and a free line needs its normal price. */
export function extrasProblem(rows: ExtraRow[]): boolean {
  return rows
    .filter((r) => r.description.trim() !== '' || r.price.trim() !== '')
    .some((r) => {
      const p = parseSignedBaht(r.price);
      return r.description.trim() === '' || p === null || (r.free && p <= 0);
    });
}

/** Extra lines of a package invoice (setup fee, data migration, a line given free) and the note that shows on the invoice, pay page and email. */
export function ExtrasEditor({
  rows,
  onRows,
  note,
  onNote,
}: {
  rows: ExtraRow[];
  onRows: (r: ExtraRow[]) => void;
  note: string;
  onNote: (n: string) => void;
}) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const set = (i: number, patch: Partial<ExtraRow>) =>
    onRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="grid gap-3 rounded-lg border p-3" data-testid="extras-editor">
      <div>
        <p className="text-sm font-medium">{t('invoiceTool.extras.title')}</p>
        <p className="text-xs text-muted-foreground">{t('invoiceTool.extras.hint')}</p>
      </div>
      {rows.map((r, i) => {
        const price = parseSignedBaht(r.price);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id and are edited in place
          <div key={i} className="grid gap-2 rounded-md bg-muted/40 p-2" data-testid="extra-row">
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
              <Input
                aria-label={t('invoiceTool.extras.description')}
                placeholder={t('invoiceTool.extras.descriptionPlaceholder')}
                value={r.description}
                data-testid="extra-description"
                onChange={(e) => set(i, { description: e.target.value })}
              />
              <Input
                aria-label={t('invoiceTool.extras.price')}
                placeholder={t('invoiceTool.extras.price')}
                inputMode="decimal"
                value={r.price}
                data-testid="extra-price"
                onChange={(e) => set(i, { price: e.target.value })}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={t('invoiceTool.extras.remove')}
                onClick={() => onRows(rows.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
            <label className="flex items-start gap-2 text-sm" htmlFor={`extra-free-${i}`}>
              <Checkbox
                id={`extra-free-${i}`}
                checked={r.free}
                data-testid="extra-free"
                className="mt-0.5"
                onCheckedChange={(v) => set(i, { free: v === true })}
              />
              <span>
                {t('invoiceTool.extras.free')}
                {r.free && price !== null && price > 0 ? (
                  <span className="block text-xs text-muted-foreground">
                    {formatMoney(price, locale)} − {formatMoney(price, locale)} = {formatMoney(0, locale)}
                  </span>
                ) : null}
              </span>
            </label>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          data-testid="extra-add"
          onClick={() => onRows([...rows, emptyExtra()])}
        >
          <Plus /> {t('invoiceTool.extras.add')}
        </Button>
        <span className="text-xs text-muted-foreground">{t('invoiceTool.extras.discountHint')}</span>
      </div>
      {extrasProblem(rows) ? (
        <p className="text-xs text-destructive" role="alert">
          {t('invoiceTool.extras.invalid')}
        </p>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="invoice-note">{t('invoiceTool.extras.noteLabel')}</Label>
        <Textarea
          id="invoice-note"
          rows={2}
          maxLength={500}
          value={note}
          data-testid="invoice-note"
          placeholder={t('invoiceTool.extras.notePlaceholder')}
          onChange={(e) => onNote(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">{t('invoiceTool.extras.noteHint')}</p>
      </div>
    </div>
  );
}

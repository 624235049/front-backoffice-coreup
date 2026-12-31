import { Fragment, type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/features/platform/format';
import { cn } from '@/lib/utils';
import { type ProfitShare, useSaveCash } from '../api';
import { formatAmount } from '../lib/format';
import { buildLedger } from '../lib/ledger';
import { DataTable, DtCell, DtHead, DtRow, DtTh } from './data-table';
import { FormField } from './form-field';
import { MoneyInput } from './money-input';

/** Money in and out since the first day, against what is really in the bank and at Stripe. */
export function CashLedger({ d, locale }: { d: ProfitShare; locale: string }) {
  const { t } = useTranslation('accounting');
  const ledger = useMemo(() => buildLedger(d), [d]);
  const save = useSaveCash();
  const [editing, setEditing] = useState(false);
  const [bank, setBank] = useState<number | null>(null);
  const [stripe, setStripe] = useState<number | null>(null);
  const money = (minor: number) => formatAmount(minor, locale);
  const { cash } = d;
  const sum: [string, ReactNode, boolean?][] = [
    [t('profitShare.cash.in'), money(ledger.inMinor)],
    [t('profitShare.cash.out'), `− ${money(ledger.outMinor)}`],
    [t('profitShare.cash.book'), money(ledger.balanceMinor), true],
  ];
  if (cash && ledger.gapMinor !== null) {
    sum.push(
      [t('profitShare.cash.bank'), money(cash.bankMinor)],
      [t('profitShare.cash.stripe'), money(cash.stripeMinor)],
      [t('profitShare.cash.real'), money(cash.bankMinor + cash.stripeMinor), true],
      [
        t('profitShare.cash.gap'),
        <span key="gap" className={cn(ledger.gapMinor !== 0 && 'text-destructive')}>
          {money(ledger.gapMinor)}
        </span>,
        true,
      ],
    );
  }
  if (ledger.unpaidMinor > 0) sum.push([t('profitShare.cash.unpaid'), money(ledger.unpaidMinor)]);
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle className="text-base">{t('profitShare.cash.title')}</CardTitle>
        <p className="text-xs text-muted-foreground">{t('profitShare.cash.hint')}</p>
      </CardHeader>
      <CardContent>
        <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
          {sum.map(([label, value, strong]) => (
            <Fragment key={label}>
              <dt className={cn(strong && 'font-semibold')}>{label}</dt>
              <dd className={cn('text-right tabular-nums', strong && 'font-semibold')}>{value}</dd>
            </Fragment>
          ))}
        </dl>
        {cash ? (
          <p className="mt-2 text-xs text-muted-foreground">
            {t('profitShare.cash.asOf', { date: formatDate(cash.asOf, locale) })}
          </p>
        ) : null}
        {editing ? (
          <form
            className="mt-4 grid max-w-md gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (bank === null || stripe === null) return;
              save.mutate({ bankMinor: bank, stripeMinor: stripe }, { onSuccess: () => setEditing(false) });
            }}
          >
            <FormField label={t('profitShare.cash.bank')} htmlFor="cash-bank">
              <MoneyInput id="cash-bank" value={bank} onChange={setBank} />
            </FormField>
            <FormField label={t('profitShare.cash.stripe')} htmlFor="cash-stripe">
              <MoneyInput id="cash-stripe" value={stripe} onChange={setStripe} />
            </FormField>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={bank === null || stripe === null || save.isPending}>
                {t('profitShare.cash.save')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                {t('profitShare.cash.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="mt-4"
            onClick={() => {
              setBank(cash?.bankMinor ?? null);
              setStripe(cash?.stripeMinor ?? 0);
              setEditing(true);
            }}
          >
            {t('profitShare.cash.edit')}
          </Button>
        )}
        <div className="mt-4">
          <DataTable>
            <DtHead>
              <DtTh className="max-sm:hidden">{t('profitShare.cash.date')}</DtTh>
              <DtTh>{t('profitShare.cash.item')}</DtTh>
              <DtTh num>{t('profitShare.cash.amount')}</DtTh>
              <DtTh num>{t('profitShare.cash.balance')}</DtTh>
            </DtHead>
            <tbody>
              {[...ledger.rows].reverse().map((r) => (
                <DtRow key={r.key}>
                  <DtCell className="whitespace-nowrap max-sm:hidden">{formatDate(r.date, locale)}</DtCell>
                  <DtCell>
                    {/* fixed width on a phone so the amounts stay on screen */}
                    <div className="break-words max-sm:w-24">
                      <div className="text-xs text-muted-foreground sm:hidden">
                        {formatDate(r.date, locale)}
                      </div>
                      {r.name}
                      {r.note ? <div className="text-xs text-muted-foreground">{r.note}</div> : null}
                    </div>
                  </DtCell>
                  <DtCell num>
                    <span className={r.amountMinor < 0 ? 'text-destructive' : 'text-success'}>
                      {r.amountMinor < 0 ? '−' : '+'}
                      {money(Math.abs(r.amountMinor))}
                    </span>
                  </DtCell>
                  <DtCell num>{money(r.balanceMinor)}</DtCell>
                </DtRow>
              ))}
            </tbody>
          </DataTable>
        </div>
      </CardContent>
    </Card>
  );
}

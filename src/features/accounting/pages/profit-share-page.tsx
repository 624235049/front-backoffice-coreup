import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { QueryState } from '@/components/query-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate, useIntlLocale } from '@/features/platform/format';
import { cn } from '@/lib/utils';
import { type ProfitShare, useProfitShare } from '../api';
import { CashLedger } from '../components/cash-ledger';
import { DataTable, DtCell, DtHead, DtRow, DtTh, DtTotalCell, DtTotals } from '../components/data-table';
import { formatAmount, formatAmountOrDash, formatBp, formatMonthKey } from '../lib/format';

type Month = ProfitShare['months'][number];
type Line = { key: string; title: string; sub?: string; amountMinor: number };

const money = (minor: number, locale: string) => formatAmount(minor, locale);

/** A figure that can be a loss: shown red when negative. */
function Signed({ minor, locale }: { minor: number; locale: string }) {
  return <span className={cn(minor < 0 && 'text-destructive')}>{money(minor, locale)}</span>;
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <Card className="mt-6">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function LineList({ title, lines, locale }: { title: string; lines: Line[]; locale: string }) {
  const { t } = useTranslation('accounting');
  return (
    <div className="min-w-0">
      <div className="mb-1 text-xs font-semibold text-navy-800">{title}</div>
      {lines.length === 0 ? (
        <div className="text-sm text-muted-foreground">{t('profitShare.noLines')}</div>
      ) : (
        <ul className="divide-y divide-navy-100/60 text-sm">
          {lines.map((l) => (
            <li key={l.key} className="flex items-start justify-between gap-3 py-1.5">
              <div className="min-w-0">
                <div className="break-words">{l.title}</div>
                {l.sub ? <div className="text-xs break-words text-muted-foreground">{l.sub}</div> : null}
              </div>
              <div className="shrink-0 tabular-nums">{money(l.amountMinor, locale)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MonthDetail({ m, locale }: { m: Month; locale: string }) {
  const { t } = useTranslation('accounting');
  const income: Line[] = m.incomeLines.map((l, i) => ({
    key: `${i}`,
    title: l.name,
    sub: [formatDate(l.date, locale), l.number].filter(Boolean).join(' · '),
    amountMinor: l.amountMinor,
  }));
  const costs: Line[] = m.expenseLines.map((l, i) => ({
    key: `${i}`,
    title: l.name,
    sub: [formatDate(l.date, locale), l.category, l.note].filter(Boolean).join(' · '),
    amountMinor: l.amountMinor,
  }));
  const draws: Line[] = m.drawLines.map((l, i) => ({
    key: `${i}`,
    title: l.name,
    sub: formatDate(l.date, locale),
    amountMinor: l.amountMinor,
  }));
  return (
    // sticky + the width of the table's box (container units) keeps the detail in view while the wide table is scrolled sideways on a phone
    <div className="sticky left-0 grid w-[calc(100cqw-1.5rem)] gap-4 @2xl:grid-cols-3">
      <LineList title={t('profitShare.income')} lines={income} locale={locale} />
      <LineList title={t('profitShare.expenses')} lines={costs} locale={locale} />
      <LineList title={t('profitShare.draws')} lines={draws} locale={locale} />
    </div>
  );
}

function Recurring({ d, locale }: { d: ProfitShare; locale: string }) {
  const { t } = useTranslation('accounting');
  const r = d.recurring;
  const sum: [string, ReactNode, boolean?][] = [
    [t('profitShare.recurring.total'), money(r.totalMinor, locale), true],
    [t('profitShare.recurring.server'), `− ${money(r.serverCostMinor, locale)}`],
    [t('profitShare.recurring.profit'), <Signed key="p" minor={r.profitMinor} locale={locale} />, true],
    [t('profitShare.coreup', { pct: formatBp(d.rates.coreupBp) }), money(r.coreupMinor, locale)],
    [`${t('profitShare.boat')} ${formatBp(d.rates.boatBp)}`, money(r.boatMinor, locale)],
    [`${t('profitShare.lada')} ${formatBp(d.rates.ladaBp)}`, money(r.ladaMinor, locale)],
  ];
  return (
    <Section title={t('profitShare.recurring.title')} hint={t('profitShare.recurring.hint')}>
      {r.rows.length === 0 ? (
        <div className="text-sm text-muted-foreground">{t('profitShare.recurring.empty')}</div>
      ) : (
        <DataTable maxHeight="max-h-none">
          <DtHead>
            <DtTh>{t('profitShare.recurring.shop')}</DtTh>
            <DtTh>{t('profitShare.recurring.plan')}</DtTh>
            <DtTh num>{t('profitShare.recurring.day')}</DtTh>
            <DtTh>{t('profitShare.recurring.invoice')}</DtTh>
            <DtTh>{t('profitShare.recurring.cycle')}</DtTh>
            <DtTh num>{t('profitShare.recurring.perMonth')}</DtTh>
          </DtHead>
          <tbody>
            {r.rows.map((row) => (
              <DtRow key={row.invoiceNumber}>
                <DtCell className="font-medium">{row.tenantName}</DtCell>
                <DtCell className="whitespace-nowrap">{row.planName}</DtCell>
                <DtCell num>{row.dayOfMonth}</DtCell>
                <DtCell className="whitespace-nowrap">
                  {row.invoiceNumber}
                  <div className="text-xs text-muted-foreground">
                    {t('profitShare.recurring.paidOn', { date: formatDate(row.paidOn, locale) })}
                  </div>
                </DtCell>
                <DtCell className="whitespace-nowrap">
                  {t(`profitShare.recurring.${row.interval}`)}
                  <div className="text-xs text-muted-foreground">
                    {t('profitShare.recurring.until', { date: formatDate(row.periodEnd, locale) })}
                  </div>
                </DtCell>
                <DtCell num>
                  {money(row.monthlyMinor, locale)}
                  {row.interval === 'year' ? (
                    <div className="text-xs text-muted-foreground">{t('profitShare.recurring.yearDiv')}</div>
                  ) : null}
                </DtCell>
              </DtRow>
            ))}
          </tbody>
        </DataTable>
      )}
      <dl className="mt-4 ml-auto grid max-w-sm grid-cols-[1fr_auto] gap-x-6 gap-y-1.5 text-sm">
        {sum.map(([label, value, strong]) => (
          <Fragment key={label}>
            <dt className={cn(strong && 'font-semibold')}>{label}</dt>
            <dd className={cn('text-right tabular-nums', strong && 'font-semibold')}>{value}</dd>
          </Fragment>
        ))}
      </dl>
    </Section>
  );
}

function MonthTable({ d, locale }: { d: ProfitShare; locale: string }) {
  const { t } = useTranslation('accounting');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (month: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (!next.delete(month)) next.add(month);
      return next;
    });
  const tot = d.totals;
  return (
    <Section title={t('profitShare.months')} hint={t('profitShare.monthsHint')}>
      <div className="@container">
        <DataTable maxHeight="max-h-none">
          <DtHead>
            <DtTh>{t('profitShare.month')}</DtTh>
            <DtTh num>{t('profitShare.income')}</DtTh>
            <DtTh num>{t('profitShare.expenses')}</DtTh>
            <DtTh num>{t('profitShare.profit')}</DtTh>
            <DtTh num>{t('profitShare.coreup', { pct: formatBp(d.rates.coreupBp) })}</DtTh>
            <DtTh num>{t('profitShare.lada')}</DtTh>
            <DtTh num>{t('profitShare.boat')}</DtTh>
          </DtHead>
          <tbody>
            {[...d.months].reverse().map((m) => {
              const isOpen = open.has(m.month);
              return (
                <Fragment key={m.month}>
                  <DtRow onClick={() => toggle(m.month)}>
                    <DtCell className="whitespace-nowrap font-medium">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        className="inline-flex min-h-9 items-center gap-1.5"
                      >
                        {isOpen ? (
                          <ChevronDown className="size-4" aria-hidden />
                        ) : (
                          <ChevronRight className="size-4" aria-hidden />
                        )}
                        {formatMonthKey(m.month, locale)}
                      </button>
                    </DtCell>
                    <DtCell num>{money(m.incomeMinor, locale)}</DtCell>
                    <DtCell num>{formatAmountOrDash(m.expenseMinor, locale)}</DtCell>
                    <DtCell num>
                      <Signed minor={m.profitMinor} locale={locale} />
                    </DtCell>
                    <DtCell num>{money(m.coreupMinor, locale)}</DtCell>
                    <DtCell num>{money(m.ladaMinor, locale)}</DtCell>
                    <DtCell num>{money(m.boatMinor, locale)}</DtCell>
                  </DtRow>
                  {isOpen ? (
                    <tr className="bg-navy-50/40">
                      <td colSpan={7} className="border-b border-navy-100/60 px-3 py-3">
                        <MonthDetail m={m} locale={locale} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
          <DtTotals label={t('report.total')}>
            <DtTotalCell>{money(tot.incomeMinor, locale)}</DtTotalCell>
            <DtTotalCell>{money(tot.expenseMinor, locale)}</DtTotalCell>
            <DtTotalCell>
              <Signed minor={tot.profitMinor} locale={locale} />
            </DtTotalCell>
            <DtTotalCell>{money(tot.coreupMinor, locale)}</DtTotalCell>
            <DtTotalCell>{money(tot.ladaMinor, locale)}</DtTotalCell>
            <DtTotalCell>{money(tot.boatMinor, locale)}</DtTotalCell>
          </DtTotals>
        </DataTable>
      </div>
    </Section>
  );
}

function Owners({ d, locale }: { d: ProfitShare; locale: string }) {
  const { t } = useTranslation('accounting');
  const tot = d.totals;
  const owners = [
    { name: t('profitShare.lada'), share: tot.ladaMinor, drawn: tot.ladaDrawMinor, owed: tot.ladaOwedMinor },
    { name: t('profitShare.boat'), share: tot.boatMinor, drawn: tot.boatDrawMinor, owed: tot.boatOwedMinor },
  ];
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2">
      {owners.map((o) => (
        <Card key={o.name}>
          <CardHeader>
            <CardTitle className="text-base">{o.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-sm">
              <dt>{t('profitShare.entitled')}</dt>
              <dd className="text-right tabular-nums">{money(o.share, locale)}</dd>
              <dt>{t('profitShare.drawn')}</dt>
              <dd className="text-right tabular-nums">{money(o.drawn, locale)}</dd>
              <dt className="font-semibold">{t('profitShare.owed')}</dt>
              <dd className="text-right text-lg font-semibold tabular-nums">
                <Signed minor={o.owed} locale={locale} />
              </dd>
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function Body({ d, locale }: { d: ProfitShare; locale: string }) {
  const { t } = useTranslation('accounting');
  const prepaid = d.months.flatMap((m) => m.prepaidLines);
  const excluded = d.months.flatMap((m) => m.excludedLines);
  const line = (l: (typeof prepaid)[number], i: number): Line => ({
    key: `${i}`,
    title: l.name,
    sub: [formatDate(l.date, locale), l.number].filter(Boolean).join(' · '),
    amountMinor: l.amountMinor,
  });
  return (
    <>
      {d.totals.unassignedDrawMinor > 0 ? (
        <div className="mb-4 rounded-xl border border-warning bg-warning/10 p-3 text-sm">
          {t('profitShare.unassigned', { amount: money(d.totals.unassignedDrawMinor, locale) })}
        </div>
      ) : null}
      <CashLedger d={d} locale={locale} />
      <Recurring d={d} locale={locale} />
      <MonthTable d={d} locale={locale} />
      <Owners d={d} locale={locale} />
      <Section title={t('profitShare.prepaid.title')} hint={t('profitShare.prepaid.hint')}>
        <div className="mb-2 text-xl font-semibold tabular-nums">{money(d.totals.prepaidMinor, locale)}</div>
        <LineList title={t('profitShare.prepaid.lines')} lines={prepaid.map(line)} locale={locale} />
      </Section>
      <Section title={t('profitShare.excluded.title')} hint={t('profitShare.excluded.hint')}>
        <LineList title={t('profitShare.excluded.lines')} lines={excluded.map(line)} locale={locale} />
      </Section>
      <Section title={t('profitShare.receivables.title')} hint={t('profitShare.receivables.hint')}>
        {d.receivables.rows.length === 0 ? (
          <div className="text-sm text-muted-foreground">{t('profitShare.receivables.empty')}</div>
        ) : (
          <DataTable maxHeight="max-h-none">
            <DtHead>
              <DtTh>{t('col.number')}</DtTh>
              <DtTh>{t('col.customer')}</DtTh>
              <DtTh num>{t('col.balance')}</DtTh>
              <DtTh>{t('col.due')}</DtTh>
            </DtHead>
            <tbody>
              {d.receivables.rows.map((r) => (
                <DtRow key={`${r.number}-${r.contactName}`}>
                  <DtCell className="whitespace-nowrap">{r.number ?? '–'}</DtCell>
                  <DtCell>{r.contactName}</DtCell>
                  <DtCell num>{money(r.balanceMinor, locale)}</DtCell>
                  <DtCell className="whitespace-nowrap">{formatDate(r.dueDate, locale)}</DtCell>
                </DtRow>
              ))}
            </tbody>
            <DtTotals label={t('report.total')} span={2}>
              <DtTotalCell>{money(d.receivables.totalMinor, locale)}</DtTotalCell>
              <DtTotalCell />
            </DtTotals>
          </DataTable>
        )}
      </Section>
    </>
  );
}

export function ProfitSharePage() {
  const { t } = useTranslation('accounting');
  const locale = useIntlLocale();
  const query = useProfitShare();
  return (
    <>
      <PageHeader title={t('profitShare.title')} description={t('profitShare.description')} />
      <QueryState
        query={query}
        isEmpty={(d) =>
          d.recurring.rows.length === 0 &&
          d.receivables.rows.length === 0 &&
          d.months.every(
            (m) =>
              m.incomeMinor === 0 &&
              m.expenseMinor === 0 &&
              m.drawLines.length === 0 &&
              m.prepaidLines.length === 0 &&
              m.excludedLines.length === 0,
          )
        }
        empty={<EmptyState title={t('profitShare.empty')} description={t('profitShare.emptyHint')} />}
      >
        {(d) => <Body d={d} locale={locale} />}
      </QueryState>
    </>
  );
}

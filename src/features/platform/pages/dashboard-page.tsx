import { Link } from '@tanstack/react-router';
import { ArrowDown, Banknote, PhoneCall, Store, TrendingUp, Users } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { QueryState } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { type Overview, useOverview } from '../api';
import { Stat } from '../components/common';
import { SlipUsageCard } from '../components/slip-usage-card';
import { formatDate, formatMoney, useIntlLocale } from '../format';

type Shop = Overview['paying'][number];
type ActivityKey = 'total' | 'bookings7d' | 'bills7d' | 'chats7d' | 'logins7d';
const COLS = ['bookings7d', 'bills7d', 'chats7d', 'logins7d'] as const;

const work = (s: Omit<Shop, 'periodEnd'>) => s.bookings7d + s.bills7d + s.chats7d + s.logins7d;

export function DashboardPage() {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const overview = useOverview();
  const n = (v: number) => v.toLocaleString(locale);
  const money = (v: number | null) => (v === null ? '–' : formatMoney(v, locale));

  return (
    <>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.description')} />
      <QueryState query={overview} skeleton={<DashboardSkeleton />}>
        {({ data: o }) => {
          const r = o.revenue;
          const callToday = o.trials.filter((s) => s.callToday);
          const quiet = o.trials.filter((s) => s.quiet);
          const busyTrials = o.trials.filter((s) => work(s) > 0).length;
          return (
            <div className="grid gap-6">
              {o.scope === 'assigned' ? (
                <p className="rounded-md bg-accent/50 px-3 py-2 text-sm">{t('dashboard.assignedScope')}</p>
              ) : null}

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {r ? (
                  <>
                    <Stat
                      icon={TrendingUp}
                      label={t('dashboard.mrr')}
                      value={money(r.mrrMinor)}
                      hint={t('dashboard.mrrHint')}
                    />
                    <Stat
                      icon={Banknote}
                      label={t('dashboard.received')}
                      value={money(r.receivedThisMonthMinor)}
                      hint={t('dashboard.receivedHint', { amount: money(r.invoicedThisMonthMinor) })}
                    />
                  </>
                ) : null}
                <Stat
                  icon={Store}
                  label={t('dashboard.paying')}
                  value={n(o.paying.length)}
                  hint={t('dashboard.payingHint', { count: o.lapsed.length })}
                />
                <Stat
                  icon={Users}
                  label={t('dashboard.busyTrials')}
                  value={n(busyTrials)}
                  hint={t('dashboard.busyTrialsHint', { count: o.trials.length, demo: o.tenants.demo })}
                />
              </div>

              <Section title={t('dashboard.payingTitle')} count={o.paying.length}>
                {o.paying.length === 0 ? (
                  <Empty>{t('dashboard.payingEmpty')}</Empty>
                ) : (
                  <PayingTable rows={o.paying} />
                )}
              </Section>

              <div className="grid gap-6 lg:grid-cols-2">
                <Section
                  title={t('dashboard.callToday')}
                  count={callToday.length}
                  icon={<PhoneCall className="size-4 text-primary" aria-hidden />}
                >
                  {callToday.length === 0 ? (
                    <Empty>{t('dashboard.callTodayEmpty')}</Empty>
                  ) : (
                    <ShopList
                      rows={callToday.map((s) => ({
                        ...s,
                        badge: (
                          <Badge variant="warning">
                            {t('dashboard.daysLeft', { count: s.daysLeft ?? 0 })}
                          </Badge>
                        ),
                        note: t('dashboard.workLine', {
                          bookings: s.bookings7d,
                          bills: s.bills7d,
                          chats: s.chats7d,
                          logins: s.logins7d,
                        }),
                      }))}
                    />
                  )}
                </Section>

                <Section title={t('dashboard.lapsed')} count={o.lapsed.length}>
                  {o.lapsed.length === 0 ? (
                    <Empty>{t('dashboard.lapsedEmpty')}</Empty>
                  ) : (
                    <ShopList
                      rows={o.lapsed.map((s) => ({
                        ...s,
                        badge: (
                          <Badge variant="destructive">
                            {s.periodEnd
                              ? t('dashboard.endedOn', { date: formatDate(s.periodEnd, locale) })
                              : t('dashboard.noPeriod')}
                          </Badge>
                        ),
                        note: s.planName ?? '',
                      }))}
                    />
                  )}
                </Section>

                <Section title={t('dashboard.quiet')} count={quiet.length}>
                  {quiet.length === 0 ? (
                    <Empty>{t('dashboard.quietEmpty')}</Empty>
                  ) : (
                    <ShopList
                      rows={quiet.map((s) => ({
                        ...s,
                        badge: <Badge variant="secondary">{t('dashboard.quietBadge')}</Badge>,
                        note: s.trialEndsOn
                          ? t('dashboard.trialEnds', { date: formatDate(s.trialEndsOn, locale) })
                          : '',
                      }))}
                    />
                  )}
                </Section>

                {r ? (
                  <Section title={t('dashboard.adsAi')}>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                      <Figure label={t('dashboard.ads')} value={money(r.adsThisMonthMinor)} />
                      <Figure label={t('dashboard.newShops')} value={n(o.tenants.newThisMonth)} />
                      <Figure label={t('dashboard.costPerShop')} value={money(r.costPerNewShopMinor)} />
                      <Figure label={t('dashboard.engagement')} value={money(r.engagementThisMonthMinor)} />
                      <Figure label={t('dashboard.aiCost')} value={money(r.aiCostThisMonthMinor)} />
                      <Figure label={t('dashboard.aiRevenue')} value={money(r.aiRevenueThisMonthMinor)} />
                    </dl>
                  </Section>
                ) : null}
              </div>

              <SlipUsageCard />
            </div>
          );
        }}
      </QueryState>
    </>
  );
}

function Section({
  title,
  count,
  icon,
  children,
}: {
  title: string;
  count?: number;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
          {count ? <Badge variant="outline">{count}</Badge> : null}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}

function ShopList({ rows }: { rows: { tenantId: string; name: string; badge: ReactNode; note: string }[] }) {
  return (
    <ul className="divide-y">
      {rows.map((s) => (
        <li key={s.tenantId} className="flex items-center justify-between gap-3 py-2">
          <div className="min-w-0">
            <Link
              to="/platform/tenants/$id"
              params={{ id: s.tenantId }}
              className="block truncate font-medium hover:underline"
            >
              {s.name}
            </Link>
            {s.note ? <div className="truncate text-xs text-muted-foreground">{s.note}</div> : null}
          </div>
          <div className="shrink-0">{s.badge}</div>
        </li>
      ))}
    </ul>
  );
}

/** Paying shops, busiest first; each activity column sorts by itself. */
function PayingTable({ rows }: { rows: Shop[] }) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const [sort, setSort] = useState<ActivityKey>('total');
  const value = (s: Shop) => (sort === 'total' ? work(s) : s[sort]);
  const sorted = rows.toSorted((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  const head = (k: ActivityKey, label: string) => (
    <TableHead key={k} className="text-right">
      <button
        type="button"
        onClick={() => setSort(k)}
        aria-pressed={sort === k}
        className="inline-flex items-center gap-1 hover:text-foreground"
      >
        {label}
        {sort === k ? <ArrowDown className="size-3" aria-hidden /> : null}
      </button>
    </TableHead>
  );
  return (
    <div className="-mx-2 overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t('dashboard.col.shop')}</TableHead>
            <TableHead>{t('dashboard.col.paidTo')}</TableHead>
            {COLS.map((k) => head(k, t(`dashboard.col.${k}`)))}
            {head('total', t('dashboard.col.total'))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((s) => (
            <TableRow key={s.tenantId}>
              <TableCell>
                <Link
                  to="/platform/tenants/$id"
                  params={{ id: s.tenantId }}
                  className="font-medium hover:underline"
                >
                  {s.name}
                </Link>
                {s.planName ? <div className="text-xs text-muted-foreground">{s.planName}</div> : null}
              </TableCell>
              <TableCell className="whitespace-nowrap">{formatDate(s.periodEnd, locale)}</TableCell>
              {COLS.map((k) => (
                <TableCell key={k} className="text-right tabular-nums">
                  {s[k].toLocaleString(locale)}
                </TableCell>
              ))}
              <TableCell className="text-right font-semibold tabular-nums">
                {work(s) === 0 ? <Badge variant="destructive">0</Badge> : work(s).toLocaleString(locale)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-busy="true">
      {Array.from({ length: 4 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
        <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}

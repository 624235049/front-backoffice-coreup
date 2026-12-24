import { Link } from '@tanstack/react-router';
import {
  Activity,
  ArrowDown,
  Banknote,
  CalendarCheck,
  CalendarClock,
  type LucideIcon,
  Megaphone,
  MessagesSquare,
  Moon,
  PhoneCall,
  Receipt,
  Sparkles,
  Sprout,
  Store,
  Target,
  TrendingUp,
  Trophy,
  UserPlus,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { QueryState } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { type Overview, useOverview } from '../api';
import { SlipUsageCard } from '../components/slip-usage-card';
import { formatDate, formatMoney, useIntlLocale } from '../format';

/** a row of the money table; `periodEnd` null = counted as revenue because it is at work, nothing paid yet */
type Shop = Omit<Overview['paying'][number], 'periodEnd'> & { periodEnd: string | null };
type ActivityKey = 'total' | 'bookings7d' | 'bills7d' | 'chats7d' | 'logins7d';
const COLS = ['bookings7d', 'bills7d', 'chats7d', 'logins7d'] as const;
const WIN_KEYS = ['bookings7d', 'bills7d', 'chats7d'] as const;
/** owner's goals: monthly revenue ฿50,000 and 20 paying shops */
const MRR_GOAL_MINOR = 5_000_000;
const PAYING_GOAL = 20;

const work = (s: Pick<Shop, (typeof COLS)[number]>) => s.bookings7d + s.bills7d + s.chats7d + s.logins7d;

export function DashboardPage() {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const overview = useOverview();
  const n = (v: number) => v.toLocaleString(locale);
  const money = (v: number | null) => (v === null ? '–' : formatMoney(v, locale));
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone: 'Asia/Bangkok',
    }).format(),
  );
  const greeting = t(`dashboard.greeting.${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}`);

  /** honest "vs last month": a rise in %, otherwise just last month's figure */
  const change = (cur: number, prev: number, fmt: (v: number) => string = n) =>
    prev > 0 && cur > prev
      ? t('dashboard.up', { pct: n(Math.round(((cur - prev) / prev) * 100)) })
      : prev > 0
        ? t('dashboard.prev', { value: fmt(prev) })
        : undefined;

  return (
    <>
      <PageHeader title={t('dashboard.title')} description={t('dashboard.description')} />
      <QueryState query={overview} skeleton={<DashboardSkeleton />}>
        {({ data: o }) => {
          const r = o.revenue;
          const now = o.impact.thisMonth;
          const last = o.impact.lastMonth;
          const callToday = o.trials.filter((s) => s.callToday);
          const quiet = o.trials.filter((s) => s.quiet);
          const busyTrials = o.trials.filter((s) => work(s) > 0).length;
          // every shop that makes up the monthly revenue: the ones that paid, and the ones at work that have not yet
          const counted: Shop[] = [
            ...o.paying,
            ...[...o.lapsed, ...o.trials]
              .filter((s) => s.revenue)
              .map((s) => ({ ...s, periodEnd: null, startingUp: false })),
          ];
          const unpaid = counted.reduce(
            (a, s) => a + (s.revenue?.paid === false ? s.revenue.monthlyMinor : 0),
            0,
          );
          const wins = [
            ...o.paying.map((s) => ({ ...s, trial: false })),
            ...o.trials.map((s) => ({ ...s, trial: true })),
          ]
            .map((s) => ({ ...s, top: WIN_KEYS.reduce((a, k) => (s[k] > s[a] ? k : a), WIN_KEYS[0]) }))
            .filter((s) => s[s.top] > 0)
            .toSorted((a, b) => work(b) - b.logins7d - (work(a) - a.logins7d))
            .slice(0, 4);
          return (
            <div className="grid grid-cols-1 gap-6">
              {o.scope === 'assigned' ? (
                <p className="rounded-xl bg-accent px-4 py-2.5 text-sm">{t('dashboard.assignedScope')}</p>
              ) : null}

              <section className="relative overflow-hidden rounded-2xl bg-linear-to-br from-primary via-[#0f3d63] to-teal-700 p-5 text-white shadow-lg sm:p-8">
                <Sparkles className="absolute -top-4 -right-4 size-40 text-white/5" aria-hidden />
                <h2 className="font-semibold text-2xl sm:text-3xl">{greeting}</h2>
                <p className="mt-2 max-w-2xl text-sm text-white/80 sm:text-base">{t('dashboard.heroLine')}</p>
                <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <HeroTile
                    icon={CalendarCheck}
                    value={n(now.bookings)}
                    label={t('dashboard.impact.bookings')}
                    hint={change(now.bookings, last.bookings)}
                  />
                  <HeroTile
                    icon={Receipt}
                    value={n(now.bills)}
                    label={t('dashboard.impact.bills')}
                    hint={change(now.bills, last.bills)}
                  />
                  <HeroTile
                    icon={MessagesSquare}
                    value={n(now.chats)}
                    label={t('dashboard.impact.chats')}
                    hint={t('dashboard.impact.chatsHint')}
                  />
                  <HeroTile
                    icon={UserPlus}
                    value={n(now.newCustomers)}
                    label={t('dashboard.impact.newCustomers')}
                    hint={
                      change(now.newCustomers, last.newCustomers) ??
                      t('dashboard.impact.customersTotal', { count: n(o.customers.total) })
                    }
                  />
                </div>
              </section>

              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
                {r ? (
                  <>
                    <Kpi
                      icon={TrendingUp}
                      label={t('dashboard.mrr')}
                      value={money(r.mrrMinor)}
                      hint={
                        unpaid > 0
                          ? t('dashboard.mrrSplit', {
                              paid: money(r.mrrMinor - unpaid),
                              unpaid: money(unpaid),
                            })
                          : t('dashboard.mrrHint')
                      }
                    />
                    <Kpi
                      icon={Banknote}
                      label={t('dashboard.received')}
                      value={money(r.receivedThisMonthMinor)}
                      hint={change(r.receivedThisMonthMinor, r.receivedLastMonthMinor, (v) => money(v))}
                    />
                  </>
                ) : null}
                <Kpi
                  icon={Store}
                  label={t('dashboard.paying')}
                  value={n(o.paying.length)}
                  hint={t('dashboard.payingHint', { count: o.lapsed.length })}
                />
                <Kpi
                  icon={Activity}
                  label={t('dashboard.activeShops')}
                  value={n(o.tenants.active)}
                  hint={t('dashboard.activeShopsHint')}
                />
                <Kpi
                  icon={Sprout}
                  label={t('dashboard.busyTrials')}
                  value={n(busyTrials)}
                  hint={t('dashboard.busyTrialsHint', { count: o.trials.length })}
                />
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                {wins.length > 0 ? (
                  <Section icon={Trophy} title={t('dashboard.wins')} className="lg:col-span-2">
                    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {wins.map((s) => (
                        <li key={s.tenantId} className="flex items-center gap-3 rounded-xl bg-accent/60 p-3">
                          <Initial name={s.name} />
                          <div className="min-w-0">
                            <Link
                              to="/platform/tenants/$id"
                              params={{ id: s.tenantId }}
                              className="block truncate font-semibold hover:underline"
                            >
                              {s.name}
                            </Link>
                            <div className="text-sm text-teal-800">
                              {t(`dashboard.win.${s.top}`, { count: n(s[s.top]) })}
                            </div>
                          </div>
                          {s.trial ? (
                            <Badge variant="outline" className="ml-auto">
                              {t('dashboard.trialTag')}
                            </Badge>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </Section>
                ) : null}

                <Section icon={Target} title={t('dashboard.goals')}>
                  <div className="grid gap-5">
                    {r ? (
                      <Goal
                        label={t('dashboard.goalMrr')}
                        value={r.mrrMinor}
                        goal={MRR_GOAL_MINOR}
                        format={(v) => money(v)}
                      />
                    ) : null}
                    <Goal
                      label={t('dashboard.goalPaying')}
                      value={o.paying.length}
                      goal={PAYING_GOAL}
                      format={n}
                    />
                  </div>
                </Section>
              </div>

              <Section icon={Store} title={t('dashboard.payingTitle')} count={counted.length}>
                {counted.length === 0 ? (
                  <Empty>{t('dashboard.payingEmpty')}</Empty>
                ) : (
                  <PayingTable rows={counted} />
                )}
              </Section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Section icon={PhoneCall} title={t('dashboard.callToday')} count={callToday.length}>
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

                <Section icon={CalendarClock} title={t('dashboard.lapsed')} count={o.lapsed.length}>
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

                <Section icon={Moon} title={t('dashboard.quiet')} count={quiet.length}>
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
                  <Section icon={Megaphone} title={t('dashboard.adsAi')}>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                      <Figure label={t('dashboard.ads')} value={money(r.adsThisMonthMinor)} />
                      <Figure
                        label={t('dashboard.newShops')}
                        value={n(now.newShops)}
                        hint={change(now.newShops, last.newShops)}
                      />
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

function IconDot({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span
      className={cn(
        'grid size-10 shrink-0 place-items-center rounded-full bg-teal-50 text-teal-700',
        className,
      )}
    >
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

function Initial({ name }: { name: string }) {
  return (
    <span
      className="grid size-11 shrink-0 place-items-center rounded-full bg-teal-600 font-semibold text-lg text-white"
      aria-hidden
    >
      {[...name.trim()][0]?.toUpperCase()}
    </span>
  );
}

function HeroTile({
  icon,
  value,
  label,
  hint,
}: {
  icon: LucideIcon;
  value: string;
  label: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl bg-white/10 p-4 backdrop-blur-sm">
      <IconDot icon={icon} className="size-9 bg-white/15 text-teal-200" />
      <div className="mt-3 font-bold text-3xl tabular-nums tracking-tight sm:text-4xl">{value}</div>
      <div className="mt-1 text-sm text-white/85">{label}</div>
      {hint ? <div className="mt-1 text-teal-200 text-xs">{hint}</div> : null}
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="gap-3 rounded-2xl py-4 first:col-span-2 md:first:col-span-1">
      <CardContent className="grid gap-3 px-4">
        <IconDot icon={icon} />
        <div>
          <div className="text-muted-foreground text-sm">{label}</div>
          <div className="font-bold text-2xl tabular-nums tracking-tight sm:text-3xl">{value}</div>
          {hint ? <div className="mt-1 text-muted-foreground text-xs">{hint}</div> : null}
        </div>
      </CardContent>
    </Card>
  );
}

function Goal({
  label,
  value,
  goal,
  format,
}: {
  label: string;
  value: number;
  goal: number;
  format: (v: number) => string;
}) {
  const { t } = useTranslation('platform');
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium text-sm">{label}</span>
        <span className="text-muted-foreground text-sm tabular-nums">
          <span className="font-bold text-foreground text-lg">{format(value)}</span> / {format(goal)}
        </span>
      </div>
      <div
        className="h-3 overflow-hidden rounded-full bg-teal-50"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={Math.min(value, goal)}
      >
        <div
          className="h-full rounded-full bg-linear-to-r from-teal-500 to-teal-700"
          style={{ width: `${Math.min(100, (value / goal) * 100)}%` }}
        />
      </div>
      <span className="text-teal-800 text-xs">
        {value >= goal
          ? t('dashboard.goalReached')
          : t('dashboard.goalLeft', { value: format(goal - value) })}
      </span>
    </div>
  );
}

function Section({
  title,
  count,
  icon,
  className,
  children,
}: {
  title: string;
  count?: number;
  icon: LucideIcon;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('rounded-2xl', className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-3 text-base">
          <IconDot icon={icon} className="size-9" />
          {title}
          {count ? (
            <span className="rounded-full bg-teal-50 px-2.5 py-0.5 font-semibold text-teal-700 text-xs">
              {count}
            </span>
          ) : null}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

function Figure({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold text-xl tabular-nums">{value}</dd>
      {hint ? <dd className="text-muted-foreground text-xs">{hint}</dd> : null}
    </div>
  );
}

function ShopList({ rows }: { rows: { tenantId: string; name: string; badge: ReactNode; note: string }[] }) {
  return (
    <ul className="divide-y">
      {rows.map((s) => (
        <li key={s.tenantId} className="flex items-center gap-3 py-3">
          <Initial name={s.name} />
          <div className="min-w-0 flex-1">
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

/** Every paying shop, busiest first; each activity column sorts by itself. */
function PayingTable({ rows }: { rows: Shop[] }) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const [sort, setSort] = useState<ActivityKey>('total');
  const value = (s: Shop) => (sort === 'total' ? work(s) : s[sort]);
  const sorted = rows.toSorted((a, b) => value(b) - value(a) || a.name.localeCompare(b.name));
  // the server leaves the money out for everyone but the owner
  const showMoney = rows.some((s) => s.revenue);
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
            {showMoney ? <TableHead className="text-right">{t('dashboard.col.monthly')}</TableHead> : null}
            <TableHead>{t('dashboard.col.paidTo')}</TableHead>
            {COLS.map((k) => head(k, t(`dashboard.col.${k}`)))}
            {head('total', t('dashboard.col.total'))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.map((s) => (
            <TableRow key={s.tenantId}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Initial name={s.name} />
                  <div>
                    <Link
                      to="/platform/tenants/$id"
                      params={{ id: s.tenantId }}
                      className="font-medium hover:underline"
                    >
                      {s.name}
                    </Link>
                    {s.planName ? <div className="text-xs text-muted-foreground">{s.planName}</div> : null}
                  </div>
                </div>
              </TableCell>
              {showMoney ? (
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {s.revenue ? formatMoney(s.revenue.monthlyMinor, locale) : null}
                  {s.revenue?.aiMinor ? (
                    <div className="text-xs text-muted-foreground">
                      {t('dashboard.withAi', { value: formatMoney(s.revenue.aiMinor, locale) })}
                    </div>
                  ) : null}
                </TableCell>
              ) : null}
              <TableCell className="whitespace-nowrap">
                {s.periodEnd ? (
                  formatDate(s.periodEnd, locale)
                ) : (
                  <Badge variant="warning">{t('dashboard.notPaidYet')}</Badge>
                )}
              </TableCell>
              {COLS.map((k) => (
                <TableCell key={k} className="text-right tabular-nums">
                  {s[k].toLocaleString(locale)}
                </TableCell>
              ))}
              <TableCell className="text-right font-semibold tabular-nums">
                {work(s) > 0 ? (
                  work(s).toLocaleString(locale)
                ) : s.startingUp ? (
                  <Badge variant="success">{t('dashboard.startingUp')}</Badge>
                ) : (
                  <Badge variant="destructive">0</Badge>
                )}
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
    <div className="grid gap-6" aria-busy="true">
      <div className="h-64 animate-pulse rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <div key={i} className="h-32 animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    </div>
  );
}

import { Check, Copy, ExternalLink, MessageSquareText, Send, Star, Store } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState } from '@/components/empty-state';
import { PageHeader } from '@/components/page-header';
import { QueryState } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { formatDate, formatDateTime, useIntlLocale } from '../format';
import {
  type AdminReview,
  type ReviewShop,
  type ReviewStatus,
  useReviewSettings,
  useReviewShops,
  useReviews,
  useSendReviewNow,
  useSetAutoSend,
  useSetOptedOut,
  useSetReviewStatus,
  useShopLink,
} from '../reviews-api';
import { reviewLineMessage } from '../reviews-format';

const FILTERS = ['pending', 'approved', 'hidden', 'all'] as const;
const TABS = ['reviews', 'shops', 'staff'] as const;

async function copy(text: string, ok: string, fail: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(ok);
  } catch {
    toast.error(fail);
  }
}

/** Five stars, filled up to `value`; the number is read out for screen readers. */
export function Stars({ value, label }: { value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(
            'size-4',
            n <= Math.round(value) ? 'fill-warning text-warning' : 'text-muted-foreground/40',
          )}
        />
      ))}
    </span>
  );
}

/** "รีวิวของ CoreUp": what shops wrote about CoreUp and its team; the team approves what shows on coreup.pro. */
export function ReviewsPage() {
  const { t } = useTranslation('reviews');
  const [tab, setTab] = useState<(typeof TABS)[number]>('reviews');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <SettingsCard />
      <Tabs value={tab} onValueChange={(v) => setTab(v as (typeof TABS)[number])} className="mb-4">
        <TabsList aria-label={t('tabs.label')}>
          {TABS.map((k) => (
            <TabsTrigger key={k} value={k}>
              {t(`tabs.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {tab === 'reviews' ? <ReviewsTab /> : tab === 'shops' ? <ShopsTab /> : <StaffTab />}
    </>
  );
}

// ───────────────────────── link + automatic switch

function SettingsCard() {
  const { t } = useTranslation('reviews');
  const settings = useReviewSettings();
  const set = useSetAutoSend();
  const [confirmOn, setConfirmOn] = useState(false);
  const data = settings.data;
  return (
    <Card className="mb-6 grid gap-5 p-4 sm:p-5 lg:grid-cols-2">
      <div className="min-w-0">
        <h2 className="font-semibold">{t('general.title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('general.body')}</p>
        {data ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="min-w-0 break-all rounded-md bg-muted px-2 py-1.5 text-sm">
              {data.generalLink}
            </code>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void copy(data.generalLink, t('copied'), t('copyFailed'))}
            >
              <Copy aria-hidden /> {t('copyLink')}
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={data.generalLink} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden /> {t('openForm')}
              </a>
            </Button>
          </div>
        ) : null}
      </div>
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold" id="auto-send-label">
              {t('auto.title')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {data?.autoSend ? t('auto.on') : t('auto.off')}
            </p>
          </div>
          <Switch
            aria-labelledby="auto-send-label"
            checked={data?.autoSend ?? false}
            disabled={!data || set.isPending}
            onCheckedChange={(on) => (on ? setConfirmOn(true) : set.mutate(false))}
          />
        </div>
        <p className="mt-3 text-sm text-muted-foreground">{t('auto.rules')}</p>
      </div>
      <ConfirmDialog
        open={confirmOn}
        onOpenChange={setConfirmOn}
        title={t('auto.confirmTitle')}
        description={t('auto.confirmBody')}
        confirmLabel={t('auto.confirmButton')}
        pending={set.isPending}
        onConfirm={() => set.mutate(true, { onSuccess: () => setConfirmOn(false) })}
      />
    </Card>
  );
}

// ───────────────────────── reviews

function ReviewsTab() {
  const { t } = useTranslation('reviews');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('pending');
  const reviews = useReviews(filter === 'all' ? undefined : filter);
  const counts = reviews.data?.counts;
  return (
    <>
      <Tabs value={filter} onValueChange={(v) => setFilter(v as (typeof FILTERS)[number])} className="mb-4">
        <TabsList aria-label={t('filter.label')}>
          {FILTERS.map((s) => (
            <TabsTrigger key={s} value={s}>
              {t(`filter.${s}`)}
              {counts && s !== 'all' ? <span className="ml-1 text-muted-foreground">{counts[s]}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <QueryState
        query={reviews}
        isEmpty={(d) => d.items.length === 0}
        empty={<EmptyState icon={Star} title={t('empty.title')} description={t(`empty.${filter}`)} />}
      >
        {(d) => (
          <div className="grid gap-4 lg:grid-cols-2">
            {d.items.map((r) => (
              <ReviewCard key={r.id} r={r} />
            ))}
          </div>
        )}
      </QueryState>
    </>
  );
}

function statusBadge(r: AdminReview, t: (k: string) => string) {
  if (r.status === 'approved') return <Badge variant="success">{t('status.approved')}</Badge>;
  if (!r.consentWeb) return <Badge variant="outline">{t('status.private')}</Badge>;
  if (r.status === 'pending') return <Badge variant="warning">{t('status.pending')}</Badge>;
  return <Badge variant="outline">{t('status.hidden')}</Badge>;
}

function ReviewCard({ r }: { r: AdminReview }) {
  const { t } = useTranslation('reviews');
  const locale = useIntlLocale();
  const set = useSetReviewStatus();
  const act = (status: ReviewStatus) => set.mutate({ id: r.id, status });
  const canApprove = r.consentWeb && Boolean(r.comment);
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="review-card">
      <div className="flex items-start gap-3">
        {r.logoUrl ? (
          <img src={r.logoUrl} alt="" className="size-12 shrink-0 rounded-lg border object-cover" />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-lg border bg-muted text-muted-foreground">
            <Store className="size-5" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 break-words font-semibold">{r.shopName}</h3>
            {statusBadge(r, t)}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {r.businessType ? <span>{r.businessType}</span> : null}
            <span>{r.fromLink ? t('source.link') : t('source.general')}</span>
            <span>{formatDateTime(r.createdAt, locale)}</span>
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Stars value={r.rating} label={t('stars', { n: r.rating })} />
        <span className="text-sm font-medium">{r.rating}/5</span>
      </div>
      {r.comment ? (
        <p className="whitespace-pre-wrap break-words text-sm">{r.comment}</p>
      ) : (
        <p className="text-sm text-muted-foreground">{t('noText')}</p>
      )}
      {r.likes.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {r.likes.map((k) => (
            <Badge key={k} variant="secondary">
              {t(`likes.${k}`)}
            </Badge>
          ))}
        </div>
      ) : null}
      <dl className="grid gap-1 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{t('reviewer')}</dt>
          <dd>{r.reviewerRole ? `${r.reviewerName} (${r.reviewerRole})` : r.reviewerName}</dd>
        </div>
        {r.staffName ? (
          <div className="flex flex-wrap items-center gap-x-2">
            <dt className="text-muted-foreground">{t('staffRated', { name: r.staffName })}</dt>
            <dd className="flex items-center gap-1.5">
              {r.staffRating ? (
                <>
                  <Stars value={r.staffRating} label={t('stars', { n: r.staffRating })} />
                  <span>{r.staffRating}/5</span>
                </>
              ) : (
                <span className="text-muted-foreground">{t('staffNoStars')}</span>
              )}
            </dd>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-x-2">
          <dt className="text-muted-foreground">{t('consent.label')}</dt>
          <dd>{r.consentWeb ? t('consent.yes') : t('consent.no')}</dd>
        </div>
      </dl>
      {r.status !== 'approved' && r.consentWeb && !r.comment ? (
        <p className="text-sm text-warning">{t('needsText')}</p>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        {r.status !== 'approved' && r.consentWeb ? (
          <Button
            type="button"
            size="sm"
            disabled={set.isPending || !canApprove}
            onClick={() => act('approved')}
          >
            <Check aria-hidden /> {t('actions.approve')}
          </Button>
        ) : null}
        {r.status === 'approved' ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={set.isPending}
            onClick={() => act('hidden')}
          >
            {t('actions.hideFromWeb')}
          </Button>
        ) : null}
        {r.status === 'pending' ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={set.isPending}
            onClick={() => act('hidden')}
          >
            {t('actions.hide')}
          </Button>
        ) : null}
        {r.status === 'hidden' && r.consentWeb ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={set.isPending}
            onClick={() => act('pending')}
          >
            {t('actions.backToPending')}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

// ───────────────────────── shops

function stateBadge(s: ReviewShop, t: (k: string, o?: Record<string, string>) => string, locale: string) {
  switch (s.state) {
    case 'reviewed':
      return <Badge variant="success">{t('shopState.reviewed')}</Badge>;
    case 'sent':
      return <Badge variant="warning">{t('shopState.sent', { date: formatDate(s.sentAt, locale) })}</Badge>;
    case 'opted_out':
      return <Badge variant="outline">{t('shopState.opted_out')}</Badge>;
    default:
      return <Badge variant="secondary">{t('shopState.not_sent')}</Badge>;
  }
}

function ShopsTab() {
  const { t } = useTranslation('reviews');
  const [q, setQ] = useState('');
  const shops = useReviewShops(q.trim());
  return (
    <>
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('shops.search')}
        aria-label={t('shops.search')}
        className="mb-4 max-w-md"
      />
      <QueryState
        query={shops}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState icon={Store} title={t('shops.empty')} description={t('shops.emptyHint')} />}
      >
        {(rows) => (
          <Card className="divide-y p-0">
            {rows.map((s) => (
              <ShopRow key={s.tenantId} s={s} />
            ))}
          </Card>
        )}
      </QueryState>
    </>
  );
}

function ShopRow({ s }: { s: ReviewShop }) {
  const { t } = useTranslation('reviews');
  const locale = useIntlLocale();
  const link = useShopLink();
  const optOut = useSetOptedOut();
  const [confirmSend, setConfirmSend] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const send = useSendReviewNow(() => {
    setConfirmSend(false);
    toast.success(t('shops.sendQueued', { name: s.name }));
  });

  const copyLink = () =>
    link.mutate(s.tenantId, { onSuccess: (url) => void copy(url, t('copied'), t('copyFailed')) });
  const openMessage = () =>
    link.mutate(s.tenantId, { onSuccess: (url) => setMessage(reviewLineMessage(s.name, url)) });

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 p-3 sm:p-4"
      data-testid="review-shop-row"
    >
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-words font-medium">{s.name}</span>
          {stateBadge(s, t, locale)}
        </div>
        <div className="mt-0.5 text-xs text-muted-foreground">
          {s.tenantStatus === 'active' ? null : (
            <span>{t(`tenantStatus.${s.tenantStatus}`, { defaultValue: s.tenantStatus })} · </span>
          )}
          {s.sendCount > 0 ? <span>{t('shops.sendCount', { count: s.sendCount })} · </span> : null}
          {s.hasOwnerEmail ? t('shops.hasEmail') : t('shops.noEmail')}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={link.isPending} onClick={copyLink}>
          <Copy aria-hidden /> {t('shops.copyLink')}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={link.isPending} onClick={openMessage}>
          <MessageSquareText aria-hidden /> {t('shops.lineMessage')}
        </Button>
        <Button type="button" size="sm" disabled={send.isPending} onClick={() => setConfirmSend(true)}>
          <Send aria-hidden /> {t('shops.sendNow')}
        </Button>
        <div className="flex items-center gap-2 text-sm">
          <Switch
            aria-label={t('shops.optOut')}
            checked={s.state === 'opted_out'}
            disabled={optOut.isPending}
            onCheckedChange={(optedOut) => optOut.mutate({ tenantId: s.tenantId, optedOut })}
          />
          <span aria-hidden>{t('shops.optOut')}</span>
        </div>
      </div>
      <ConfirmDialog
        open={confirmSend}
        onOpenChange={setConfirmSend}
        title={t('shops.sendTitle', { name: s.name })}
        description={s.hasOwnerEmail ? t('shops.sendBody') : t('shops.sendBodyNoEmail')}
        confirmLabel={t('shops.sendNow')}
        pending={send.isPending}
        onConfirm={() => send.mutate(s.tenantId)}
      />
      <Dialog open={message !== null} onOpenChange={(o) => !o && setMessage(null)}>
        <DialogContent closeLabel={t('close')}>
          <DialogHeader>
            <DialogTitle>{t('shops.messageTitle', { name: s.name })}</DialogTitle>
            <DialogDescription>{t('shops.messageHint')}</DialogDescription>
          </DialogHeader>
          <Textarea
            readOnly
            rows={6}
            value={message ?? ''}
            aria-label={t('shops.messageTitle', { name: s.name })}
          />
          <DialogFooter>
            <Button type="button" onClick={() => void copy(message ?? '', t('copied'), t('copyFailed'))}>
              <Copy aria-hidden /> {t('shops.copyMessage')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ───────────────────────── staff

function StaffTab() {
  const { t } = useTranslation('reviews');
  const reviews = useReviews(undefined);
  return (
    <QueryState
      query={reviews}
      isEmpty={(d) => d.staff.length === 0}
      empty={<EmptyState icon={Star} title={t('staff.empty')} description={t('staff.emptyHint')} />}
    >
      {(d) => (
        <>
          <p className="mb-3 text-sm text-muted-foreground">{t('staff.note')}</p>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('staff.name')}</TableHead>
                  <TableHead>{t('staff.average')}</TableHead>
                  <TableHead className="text-right">{t('staff.count')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.staff.map((s) => (
                  <TableRow key={s.membershipId} data-testid="review-staff-row">
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-2">
                        <Stars value={s.average} label={t('stars', { n: s.average })} />
                        <span>{s.average.toFixed(1)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="text-right">{s.count}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </QueryState>
  );
}

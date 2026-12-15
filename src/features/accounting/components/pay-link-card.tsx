import { Copy, ExternalLink, Link2, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { IssuePinDialog } from '@/features/platform/components/issue-pin-dialog';
import { formatMoney, useIntlLocale } from '@/features/platform/format';
import { type AccDocument, useCreatePayLink, usePayLink } from '../api';

/**
 * "สร้างลิงก์ชำระเงิน" on a quotation / invoice whose contact is linked to a shop: one tap makes the normal CoreUp bill for that
 * shop (same lines and total, no email, no notification) and shows its `/pay/…` link to copy. The shop pays there as always:
 * scan the QR, attach the slip, the slip check, the team's confirm.
 */
export function PayLinkCard({ doc }: { doc: Pick<AccDocument, 'id' | 'type' | 'number'> }) {
  const { t } = useTranslation('accounting');
  const locale = useIntlLocale();
  const docId = doc.id;
  const isInvoice = doc.type === 'invoice';
  const link = usePayLink(docId);
  const create = useCreatePayLink();
  const [asking, setAsking] = useState(false);
  const data = link.data;
  const made = data?.invoice ?? null;

  const copy = () =>
    navigator.clipboard.writeText(made?.payUrl ?? '').then(
      () => toast.success(t('payLink.copied')),
      () => toast.error(t('payLink.copyFailed')),
    );

  const lineText = made
    ? `${t('payLink.shareText', { number: doc.number ?? '', total: formatMoney(made.totalMinor, locale) })} ${made.payUrl}`
    : '';

  return (
    <Card className="mb-4" data-testid="pay-link-card">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Link2 className="size-4" aria-hidden /> {t('payLink.title')}
        </CardTitle>
        {data && data.shopName && (!made || data.stale) ? (
          <Button type="button" onClick={() => setAsking(true)} data-testid="pay-link-create">
            <Link2 /> {t(data.stale ? 'payLink.recreate' : 'payLink.create')}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        {link.isPending ? <Skeleton className="h-5 w-2/3" /> : null}
        {link.isError ? <p className="text-destructive">{t('payLink.loadFailed')}</p> : null}
        {data && !data.shopName ? (
          <p
            className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900"
            role="alert"
            data-testid="pay-link-unlinked"
          >
            <strong className="block">{t('payLink.unlinkedTitle')}</strong>
            {t('payLink.unlinked')}
          </p>
        ) : null}
        {data?.shopName && !made ? (
          <p className="text-muted-foreground">{t('payLink.help', { shop: data.shopName })}</p>
        ) : null}
        {made ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{made.number}</span>
              <span>{formatMoney(made.totalMinor, locale)}</span>
              <Badge variant={made.status === 'paid' ? 'success' : 'secondary'}>
                {t(made.status === 'paid' ? 'payLink.paid' : 'payLink.open_status')}
              </Badge>
              {data?.shopName ? <span className="text-muted-foreground">{data.shopName}</span> : null}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                readOnly
                value={made.payUrl}
                aria-label={t('payLink.title')}
                data-testid="pay-link-url"
              />
              <Button
                type="button"
                onClick={() => void copy()}
                data-testid="pay-link-copy"
                className="shrink-0"
              >
                <Copy /> {t('payLink.copy')}
              </Button>
              <Button asChild variant="outline" className="shrink-0">
                <a href={made.payUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> {t('payLink.open')}
                </a>
              </Button>
              <Button asChild variant="outline" className="shrink-0">
                <a
                  href={`https://line.me/R/share?text=${encodeURIComponent(lineText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="pay-link-line"
                >
                  <MessageCircle /> {t('payLink.line')}
                </a>
              </Button>
            </div>
            {data?.stale ? (
              <p
                className="rounded-md bg-destructive/10 p-2 text-sm text-destructive"
                role="alert"
                data-testid="pay-link-stale"
              >
                {t(isInvoice ? 'payLink.staleInvoice' : 'payLink.stale', { number: made.number })}
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              {t(isInvoice ? 'payLink.madeHelpInvoice' : 'payLink.madeHelp')}
            </p>
          </>
        ) : null}
      </CardContent>
      {asking ? (
        <IssuePinDialog
          testId="pay-link"
          title={t('payLink.confirmTitle')}
          description={t('payLink.confirmBody', { shop: data?.shopName ?? '' })}
          confirmLabel={t('payLink.confirm')}
          onClose={() => setAsking(false)}
          onSubmit={async (pin) => {
            await create.mutateAsync({ id: docId, pin });
            toast.success(t('payLink.made'));
            setAsking(false);
          }}
        />
      ) : null}
    </Card>
  );
}

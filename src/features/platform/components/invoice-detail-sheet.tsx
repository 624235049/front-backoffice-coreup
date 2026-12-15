import { ExternalLink, Send } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/lib/permissions';
import { type Invoice, useConfirmPayment, usePlans, useRejectSlip } from '../api';
import { dmyBE } from '../billing-docs';
import { formatDate, formatDateTime, formatMoney, useIntlLocale } from '../format';
import { hasPendingSlip, isOtherInvoice, mailsBill, slipCheckTone } from '../invoice-slip';
import {
  ConfirmPaymentDialog,
  DeleteDraftDialog,
  MailStatusLine,
  PayLinkBox,
  SendInvoiceDialog,
  useNumberLabel,
  VoidInvoiceDialog,
} from './invoice-actions';
import { EmailInvoiceDialog, RecordPaymentDialog } from './invoice-money-dialogs';
import { copyLineMessage } from './issue-invoice-dialog';
import { OtherInvoiceDialog } from './other-invoice-dialog';

/** A slip is a photo or a PDF; the URL is presigned, so look at the file name in the path, not the query string. */
const isPdf = (url: string) => new URL(url, window.location.origin).pathname.toLowerCase().endsWith('.pdf');

function SlipFile({ url }: { url: string }) {
  const { t } = useTranslation('platform');
  const [broken, setBroken] = useState(false);
  return (
    <div className="grid gap-2">
      {isPdf(url) ? (
        <iframe title={t('invoices.slip.file')} src={url} className="h-96 w-full rounded-lg border" />
      ) : broken ? (
        <p className="text-sm text-destructive">{t('invoices.slip.broken')}</p>
      ) : (
        <img
          src={url}
          alt={t('invoices.slip.file')}
          className="max-h-96 w-full rounded-lg border bg-muted object-contain"
          onError={() => setBroken(true)}
        />
      )}
      <a
        href={url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-sm text-primary underline-offset-2 hover:underline"
      >
        <ExternalLink className="size-4" aria-hidden /> {t('invoices.slip.open')}
      </a>
    </div>
  );
}

/** The automatic slip check verdict (EasySlip, or the free basic QR + duplicate check) next to the slip; the admin still decides. */
function SlipCheckBox({
  check,
  totalMinor,
}: {
  check: NonNullable<Invoice['slipCheck']>;
  totalMinor: number;
}) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  return (
    <div className="grid gap-1.5 rounded-lg border p-3 text-sm" data-testid="slip-check">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('invoices.slip.check.title')}</span>
        <Badge variant={slipCheckTone[check.status]}>{t(`invoices.slip.check.status.${check.status}`)}</Badge>
      </div>
      {check.reasons.length > 0 ? (
        <p className="text-muted-foreground">
          {check.reasons.map((r) => t(`invoices.slip.check.reason.${r}`)).join(' · ')}
        </p>
      ) : null}
      {check.amountMinor !== null ? (
        <p>
          {t('invoices.slip.check.amount', {
            read: formatMoney(check.amountMinor, locale),
            due: formatMoney(totalMinor, locale),
          })}
        </p>
      ) : null}
      {check.receiverName ? <p>{t('invoices.slip.check.receiver', { name: check.receiverName })}</p> : null}
      {check.paidAt ? (
        <p>{t('invoices.slip.check.paidAt', { at: formatDateTime(check.paidAt, locale) })}</p>
      ) : null}
      {check.method === 'basic' ? (
        <p className="text-xs text-muted-foreground" data-testid="slip-check-basic-note">
          {t('invoices.slip.check.basicNote')}
        </p>
      ) : null}
    </div>
  );
}

/** Proof that the payer accepted the terms on the pay page. */
function Acceptance({ a }: { a: NonNullable<Invoice['termsAcceptance']> }) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  return (
    <div className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-sm" data-testid="terms-acceptance">
      <p className="font-medium">{t('invoices.acceptance.title', { version: a.version })}</p>
      <p>{t('invoices.acceptance.by', { name: a.name, at: formatDateTime(a.acceptedAt, locale) })}</p>
      <p className="break-all text-xs text-muted-foreground">
        {[
          a.ip ? `IP ${a.ip}` : null,
          a.userId ? t('invoices.acceptance.signedIn') : t('invoices.acceptance.anonymous'),
          a.userAgent,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
    </div>
  );
}

function Review({
  invoice,
  onClose,
  onUpdated,
}: {
  invoice: Invoice;
  onClose: () => void;
  onUpdated: (i: Invoice) => void;
}) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const confirm = useConfirmPayment();
  const reject = useRejectSlip();
  const plans = usePlans();
  // sales issues bills; confirming money, rejecting a slip and voiding stay with `platform:billing` (the API says 403 too)
  const canBilling = useCan('platform:billing');
  const [note, setNote] = useState('');
  const [dialog, setDialog] = useState<
    'send' | 'void' | 'delete' | 'edit' | 'pay' | 'email' | 'record' | null
  >(null);
  const busy = confirm.isPending || reject.isPending;
  const pending = hasPendingSlip(invoice);
  const draft = invoice.status === 'draft';
  const open = invoice.status === 'issued' || invoice.status === 'overdue';
  const plan = (plans.data ?? []).find((p) => p.id === invoice.sourceId);
  const other = isOtherInvoice(invoice);

  const rows: [string, string][] = [
    [t('invoices.col.shop'), invoice.tenantName],
    [
      t('invoices.col.source'),
      `${t(other ? 'invoiceSource.other' : `invoiceSource.${invoice.source}`)}${invoice.selfServe ? ` · ${t('invoices.selfServe')}` : ''}`,
    ],
    ...(invoice.planName && !other
      ? ([[t('invoices.col.plan'), invoice.planName]] as [string, string][])
      : []),
    ...(invoice.periodStart && invoice.periodEnd
      ? ([[t('invoices.col.period'), `${dmyBE(invoice.periodStart)}–${dmyBE(invoice.periodEnd)}`]] as [
          string,
          string,
        ][])
      : []),
    [t('invoices.col.total'), formatMoney(invoice.totalMinor, locale)],
    [t('invoices.col.due'), formatDate(invoice.dueOn, locale)],
    ...(invoice.receiptNumber
      ? ([
          [
            t('invoices.col.receipt'),
            invoice.status === 'void'
              ? t('invoices.receiptVoided', { number: invoice.receiptNumber })
              : invoice.receiptNumber,
          ],
        ] as [string, string][])
      : []),
    ...(invoice.paidMethod
      ? ([[t('invoiceTool.detail.method'), t(`invoiceTool.paidMethod.${invoice.paidMethod}`)]] as [
          string,
          string,
        ][])
      : []),
    ...(invoice.slipUploadedAt
      ? ([[t('invoices.slip.sentAt'), formatDateTime(invoice.slipUploadedAt, locale)]] as [string, string][])
      : []),
  ];

  return (
    <div className="grid gap-5">
      {draft ? (
        <div
          role="status"
          className="grid gap-1 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"
          data-testid="draft-banner"
        >
          <p className="font-semibold">{t('invoices.draft.banner')}</p>
          <p className="text-xs text-muted-foreground">{t('invoices.draft.bannerHint')}</p>
        </div>
      ) : null}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {other ? (
        <div className="grid gap-2" data-testid="other-lines">
          <p className="text-sm font-medium">{t('invoices.otherLines')}</p>
          <ul className="grid gap-2 text-sm">
            {invoice.otherLines.map((l, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: read-only list, no reordering
              <li key={i} className="rounded-md border p-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 break-words font-medium">{l.description}</span>
                  <span className="whitespace-nowrap">{formatMoney(l.amountMinor, locale)}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {l.quantity} × {formatMoney(l.unitMinor, locale)}
                </div>
                {l.note ? <div className="mt-1 text-xs">{l.note}</div> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {invoice.planLines.length > 0 || invoice.note ? (
        <div className="grid gap-2" data-testid="plan-lines">
          {invoice.planLines.length > 0 ? (
            <>
              <p className="text-sm font-medium">{t('invoiceTool.detail.lines')}</p>
              <ul className="grid gap-1 text-sm">
                {invoice.planLines.map((l, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: read-only list, no reordering
                  <li key={i} className="flex items-baseline justify-between gap-3 rounded-md border p-2">
                    <span className="min-w-0 break-words">{l.description}</span>
                    <span className="whitespace-nowrap">{formatMoney(l.amountMinor, locale)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {invoice.note ? (
            <p className="whitespace-pre-line break-words text-sm">
              <span className="font-medium">{t('invoiceTool.detail.note')}:</span> {invoice.note}
            </p>
          ) : null}
        </div>
      ) : null}
      {!draft && (invoice.source === 'subscription' || other) ? (
        invoice.termsAcceptance ? (
          <Acceptance a={invoice.termsAcceptance} />
        ) : (
          <p className="text-sm text-muted-foreground" data-testid="terms-none">
            {t('invoices.acceptance.none')}
          </p>
        )
      ) : null}
      {open && plan ? (
        <Button
          variant="outline"
          data-testid="copy-line-message"
          onClick={() =>
            void copyLineMessage(invoice, plan).then(
              () => toast.success(t('issueInvoice.copied')),
              () => toast.error(t('issueInvoice.copyFailed')),
            )
          }
        >
          {t('issueInvoice.copyLine')}
        </Button>
      ) : null}
      {open || invoice.status === 'paid' ? <MailStatusLine invoice={invoice} /> : null}
      {open ? <PayLinkBox invoice={invoice} /> : null}
      {open && mailsBill(invoice) ? (
        <Button variant="outline" data-testid="email-open" onClick={() => setDialog('email')}>
          {t(invoice.emailedAt ? 'invoiceTool.mail.resend' : 'invoiceTool.mail.send')}
        </Button>
      ) : null}
      {open && canBilling ? (
        <Button data-testid="record-open" onClick={() => setDialog('record')}>
          {t('invoiceTool.record.button')}
        </Button>
      ) : null}
      {draft ? (
        <div className="grid gap-2" data-testid="draft-actions">
          <Button data-testid="draft-send" onClick={() => setDialog('send')}>
            <Send /> {t('invoices.draft.send')}
          </Button>
          <div className={other ? 'grid grid-cols-2 gap-2' : 'grid gap-2'}>
            {other ? (
              <Button variant="outline" data-testid="draft-edit" onClick={() => setDialog('edit')}>
                {t('invoices.draft.edit')}
              </Button>
            ) : null}
            <Button variant="outline" data-testid="draft-delete" onClick={() => setDialog('delete')}>
              {t('invoices.draft.delete')}
            </Button>
          </div>
        </div>
      ) : null}
      {canBilling && pending ? (
        <>
          {invoice.slipCheck ? (
            <SlipCheckBox check={invoice.slipCheck} totalMinor={invoice.totalMinor} />
          ) : null}
          {invoice.slipUrl ? (
            <SlipFile url={invoice.slipUrl} />
          ) : (
            <p className="text-sm">{t('invoices.slip.none')}</p>
          )}
          <Button disabled={busy} data-testid="slip-confirm" onClick={() => setDialog('pay')}>
            {t(other ? 'invoices.slip.confirmOther' : 'invoices.slip.confirm')}
          </Button>
          <p className="-mt-3 text-xs text-muted-foreground">
            {t(other ? 'invoices.slip.confirmHintOther' : 'invoices.slip.confirmHint')}
          </p>
          <div className="grid gap-2 border-t pt-4">
            <Label htmlFor="slip-note">{t('invoices.slip.noteLabel')}</Label>
            <Textarea
              id="slip-note"
              rows={3}
              maxLength={500}
              value={note}
              placeholder={t('invoices.slip.notePlaceholder')}
              onChange={(e) => setNote(e.target.value)}
            />
            <Button
              variant="outline"
              className="text-destructive"
              disabled={busy}
              blockedReason={note.trim() === '' && t('invoices.slip.noteNeeded')}
              onClick={() =>
                reject.mutate(
                  { id: invoice.id, note: note.trim() },
                  {
                    onSuccess: () => {
                      toast.success(t('invoices.slip.rejectedToast', { number: invoice.number }));
                      onClose();
                    },
                  },
                )
              }
            >
              {t('invoices.slip.reject')}
            </Button>
          </div>
        </>
      ) : null}
      {canBilling && (draft || open || invoice.status === 'paid') ? (
        <div className="border-t pt-4">
          <Button
            variant="outline"
            className="text-destructive"
            data-testid="void-button"
            onClick={() => setDialog('void')}
          >
            {t('invoices.void')}
          </Button>
        </div>
      ) : null}
      {dialog === 'send' ? (
        <SendInvoiceDialog invoice={invoice} onClose={() => setDialog(null)} onSent={onUpdated} />
      ) : null}
      {dialog === 'edit' ? (
        <OtherInvoiceDialog
          open
          onOpenChange={(o) => !o && setDialog(null)}
          draft={invoice}
          onDone={onUpdated}
        />
      ) : null}
      {dialog === 'delete' ? (
        <DeleteDraftDialog invoice={invoice} onClose={() => setDialog(null)} onDone={onClose} />
      ) : null}
      {dialog === 'void' ? (
        <VoidInvoiceDialog invoice={invoice} onClose={() => setDialog(null)} onDone={onClose} />
      ) : null}
      {dialog === 'email' ? (
        <EmailInvoiceDialog invoice={invoice} onClose={() => setDialog(null)} onDone={onUpdated} />
      ) : null}
      {dialog === 'record' ? (
        <RecordPaymentDialog invoice={invoice} onClose={() => setDialog(null)} onDone={onUpdated} />
      ) : null}
      {dialog === 'pay' ? (
        <ConfirmPaymentDialog
          invoice={invoice}
          pending={confirm.isPending}
          onClose={() => setDialog(null)}
          onConfirm={() =>
            confirm.mutate(invoice.id, {
              onSuccess: () => {
                toast.success(
                  t(`invoices.slip.confirmedToast.${other ? 'other' : (invoice.addon ?? 'plan')}`, {
                    number: invoice.number,
                  }),
                );
                setDialog(null);
                onClose();
              },
            })
          }
        />
      ) : null}
    </div>
  );
}

/**
 * Invoice detail: package, period, who accepted the terms, the copyable LINE message — and for a transfer waiting to
 * be confirmed the slip next to the automatic check, then "confirm" (opens the package, issues the receipt) or "reject".
 */
export function InvoiceDetailSheet({ invoice, onClose }: { invoice: Invoice | null; onClose: () => void }) {
  const { t } = useTranslation('platform');
  const numberLabel = useNumberLabel();
  // an action inside the sheet (send, edit) returns the invoice as it is now; the list behind refreshes on its own
  const [fresh, setFresh] = useState<Invoice | null>(null);
  const shown = invoice && fresh?.id === invoice.id ? fresh : invoice;
  const close = () => {
    setFresh(null);
    onClose();
  };
  return (
    <Sheet open={shown !== null} onOpenChange={(o) => (o ? undefined : close())}>
      <SheetContent closeLabel={t('common.close')} className="overflow-y-auto p-4 sm:max-w-lg">
        <SheetHeader className="p-0">
          <SheetTitle>
            {shown?.status === 'draft'
              ? t('invoices.draft.title')
              : shown && hasPendingSlip(shown)
                ? t('invoices.slip.title', { number: shown.number })
                : t('invoices.detailTitle', { number: shown ? numberLabel(shown) : undefined })}
          </SheetTitle>
          <SheetDescription>{t('invoices.slip.description')}</SheetDescription>
        </SheetHeader>
        {shown ? <Review key={shown.id} invoice={shown} onClose={close} onUpdated={setFresh} /> : null}
      </SheetContent>
    </Sheet>
  );
}

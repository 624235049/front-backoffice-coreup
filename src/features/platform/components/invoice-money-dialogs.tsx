import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { type Invoice, isSlipMime, SLIP_MAX_BYTES, useEmailInvoice, useRecordPayment } from '../api';
import { todayBangkok } from '../format';
import { IssuePinDialog } from './issue-pin-dialog';
import { RecipientsInput, readRecipients } from './recipients-input';

/** "ส่งอีเมลใบนี้": mails an issued, unpaid bill to addresses that can be edited (PIN needed); a repeat always sends the typed addresses. */
export function EmailInvoiceDialog({
  invoice,
  onClose,
  onDone,
}: {
  invoice: Invoice;
  onClose: () => void;
  onDone: (i: Invoice) => void;
}) {
  const { t } = useTranslation('platform');
  const email = useEmailInvoice();
  const resend = Boolean(invoice.emailedAt);
  const [to, setTo] = useState(invoice.recipients.join(', '));
  const rec = readRecipients(to);
  return (
    <IssuePinDialog
      testId="email-invoice"
      title={t(resend ? 'invoiceTool.mail.resendTitle' : 'invoiceTool.mail.title')}
      description={t(resend ? 'invoiceTool.mail.resendHint' : 'invoiceTool.mail.hint')}
      confirmLabel={t('invoiceTool.mail.confirm')}
      blockedReason={
        rec.problem !== null && t(`invoiceTool.recipients.${rec.problem}`, { list: rec.invalid.join(', ') })
      }
      onClose={onClose}
      onSubmit={async (pin) => {
        const edited = rec.list.join(',') !== invoice.recipients.join(',');
        const res = await email.mutateAsync({
          id: invoice.id,
          pin,
          recipients: edited || resend ? rec.list : undefined,
        });
        toast.success(t('invoiceTool.mail.toast', { number: res.data.number }));
        onDone(res.data);
        onClose();
      }}
    >
      <RecipientsInput id="email-recipients" value={to} onChange={setTo} original={invoice.recipients} />
      <p className="rounded-md bg-muted p-2 text-xs">{t('invoiceTool.mail.warning')}</p>
    </IssuePinDialog>
  );
}

/**
 * "บันทึกรับเงิน": the shop paid outside the pay page (a transfer in LINE, cash). Marks the invoice paid on that date, issues
 * the receipt and sets the package for a package invoice (the same confirm as the slip flow). Nobody is mailed unless the box is ticked.
 */
export function RecordPaymentDialog({
  invoice,
  onClose,
  onDone,
}: {
  invoice: Invoice;
  onClose: () => void;
  onDone: (i: Invoice) => void;
}) {
  const { t } = useTranslation('platform');
  const record = useRecordPayment();
  const today = todayBangkok();
  const [paidOn, setPaidOn] = useState(today);
  const [method, setMethod] = useState<'transfer' | 'cash'>('transfer');
  const [slip, setSlip] = useState<File | null>(null);
  const [sendReceipt, setSendReceipt] = useState(false); // the receipt is not emailed unless asked
  const [to, setTo] = useState(invoice.recipients.join(', '));
  const rec = readRecipients(to);
  const slipBad = slip !== null && (!isSlipMime(slip.type) || slip.size > SLIP_MAX_BYTES);
  const blocked =
    (paidOn === '' && t('invoiceTool.record.date')) ||
    (paidOn > today && t('invoiceTool.record.futureDate')) ||
    (paidOn < invoice.issuedOn && t('invoiceTool.record.beforeIssued')) ||
    (slipBad && t('invoiceTool.record.slipBad')) ||
    (sendReceipt &&
      rec.problem !== null &&
      t(`invoiceTool.recipients.${rec.problem}`, { list: rec.invalid.join(', ') }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        closeLabel={t('common.close')}
        className="max-h-[92dvh] overflow-y-auto"
        data-testid="record-payment"
      >
        <DialogHeader>
          <DialogTitle>{t('invoiceTool.record.title', { number: invoice.number })}</DialogTitle>
          <DialogDescription>{t('invoiceTool.record.hint')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="paid-on">{t('invoiceTool.record.date')}</Label>
          <Input
            id="paid-on"
            type="date"
            max={today}
            min={invoice.issuedOn}
            value={paidOn}
            data-testid="record-date"
            className="max-w-48"
            onChange={(e) => setPaidOn(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5" role="radiogroup" aria-label={t('invoiceTool.record.method')}>
          <Label>{t('invoiceTool.record.method')}</Label>
          <div className="grid grid-cols-2 gap-2">
            {(['transfer', 'cash'] as const).map((m) => (
              <Button
                key={m}
                type="button"
                role="radio"
                aria-checked={method === m}
                variant={method === m ? 'default' : 'outline'}
                data-testid={`record-method-${m}`}
                onClick={() => setMethod(m)}
              >
                {t(`invoiceTool.record.${m}`)}
              </Button>
            ))}
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="record-slip">{t('invoiceTool.record.slip')}</Label>
          <Input
            id="record-slip"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            data-testid="record-slip"
            onChange={(e) => setSlip(e.target.files?.[0] ?? null)}
          />
          <p className={slipBad ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
            {t('invoiceTool.record.slipBad')}
          </p>
        </div>
        <label className="flex items-start gap-2 text-sm" htmlFor="send-receipt">
          <Checkbox
            id="send-receipt"
            checked={sendReceipt}
            onCheckedChange={(v) => setSendReceipt(v === true)}
            className="mt-0.5"
            data-testid="record-send-receipt"
          />
          <span className="grid gap-0.5">
            <span className="font-medium">{t('invoiceTool.record.sendReceipt')}</span>
            <span className="text-xs text-muted-foreground">{t('invoiceTool.record.sendReceiptOff')}</span>
          </span>
        </label>
        {sendReceipt ? (
          <RecipientsInput
            id="receipt-recipients"
            value={to}
            onChange={setTo}
            original={invoice.recipients}
          />
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            data-testid="record-confirm"
            disabled={record.isPending}
            blockedReason={blocked}
            onClick={() =>
              record.mutate(
                {
                  id: invoice.id,
                  paidOn,
                  method,
                  sendReceipt,
                  recipients:
                    sendReceipt && rec.list.join(',') !== invoice.recipients.join(',') ? rec.list : undefined,
                  slip: slip ?? undefined,
                },
                {
                  onSuccess: (res) => {
                    toast.success(
                      t('invoiceTool.record.toast', {
                        number: invoice.number,
                        receipt: res.data.receiptNumber ?? '',
                      }),
                    );
                    onDone(res.data);
                    onClose();
                  },
                },
              )
            }
          >
            {t('invoiceTool.record.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

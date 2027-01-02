import { ExternalLink, FileText, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { Invoice } from '../api';

/** A slip is a photo or a PDF; the URL is presigned, so look at the file name in the path, not the query string. */
const isPdf = (url: string) => new URL(url, window.location.origin).pathname.toLowerCase().endsWith('.pdf');

export function SlipFile({ url }: { url: string }) {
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

const LINK =
  'inline-flex min-h-11 items-center gap-2 rounded-md text-sm text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring';
const BOX = 'grid size-10 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted';

/** The slip of an invoice in a list: a small picture that opens it large; a PDF opens in a new tab. Nothing without a slip. */
export function SlipPeek({ invoice: i }: { invoice: Pick<Invoice, 'number' | 'slipUrl'> }) {
  const { t } = useTranslation('platform');
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  if (!i.slipUrl) return null;
  const name = t('invoices.slip.viewOf', { number: i.number });
  if (isPdf(i.slipUrl))
    return (
      <a
        href={i.slipUrl}
        target="_blank"
        rel="noreferrer"
        aria-label={name}
        className={LINK}
        data-testid="slip-peek"
      >
        <span className={BOX}>
          <FileText className="size-5" aria-hidden />
        </span>
        {t('invoices.slip.viewPdf')}
      </a>
    );
  return (
    <>
      <button
        type="button"
        aria-label={name}
        className={LINK}
        onClick={() => setOpen(true)}
        data-testid="slip-peek"
      >
        <span className={BOX}>
          {broken ? (
            <ReceiptText className="size-5" aria-hidden />
          ) : (
            <img
              src={i.slipUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover"
              onError={() => setBroken(true)}
            />
          )}
        </span>
        {t('invoices.slip.view')}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeLabel={t('common:close')}>
          <DialogHeader>
            <DialogTitle>{name}</DialogTitle>
            <DialogDescription className="sr-only">{t('invoices.slip.file')}</DialogDescription>
          </DialogHeader>
          <SlipFile url={i.slipUrl} />
        </DialogContent>
      </Dialog>
    </>
  );
}

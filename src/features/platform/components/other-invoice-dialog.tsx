import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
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
import { ShopDetails } from '@/features/accounting/components/shop-details';
import { ShopPicker } from '@/features/accounting/components/shop-picker';
import {
  type AiTierKey,
  type Invoice,
  type TenantRow,
  useAddons,
  useCreateOtherInvoice,
  usePatchInvoice,
  usePlans,
} from '../api';
import { formatMoney, parseBahtToMinor, useIntlLocale, usePlanLabel } from '../format';
import { TOKENS_PER_MESSAGE, tokensText } from '../tokens';

type Line = {
  description: string;
  quantity: string;
  price: string;
  note: string;
  /** the AI package this line sells: paying the bill switches it on */
  aiTier?: AiTierKey;
};
const blank = (): Line => ({ description: '', quantity: '1', price: '', note: '' });
const PRESETS = ['move', 'setup', 'dev'] as const;
const MAX_LINES = 100;

/** Quantity as typed: a number with up to 3 decimals (1.5 hours), 0.001 … 100,000. */
const parseQuantity = (s: string): number | null => {
  const v = s.trim();
  if (!/^\d+(\.\d{1,3})?$/.test(v)) return null;
  const n = Number(v);
  return n >= 0.001 && n <= 100_000 ? n : null;
};

/** A line the API accepts, or the first reason it does not (shown as the button's hint). A price with a leading "-" is a discount line. */
function parseLine(
  l: Line,
): { quantity: number; unitMinor: number } | 'descriptionNeeded' | 'priceNeeded' | 'quantityNeeded' {
  const quantity = parseQuantity(l.quantity);
  const discount = l.price.trim().startsWith('-');
  const abs = parseBahtToMinor(discount ? l.price.trim().slice(1) : l.price);
  if (l.description.trim() === '') return 'descriptionNeeded';
  if (quantity === null) return 'quantityNeeded';
  if (abs === null || abs <= 0) return 'priceNeeded';
  return { quantity, unitMinor: discount ? -abs : abs };
}

/** Same rounding as the API: the line total is whole satang. */
const lineTotal = (p: { quantity: number; unitMinor: number }) => Math.round(p.quantity * p.unitMinor);

/**
 * "สร้างใบแจ้งชำระอื่น ๆ": any number of free lines (description, quantity with decimals, unit price in baht, note),
 * reorderable, with the line and grand totals live. Chips add common items from the data we already have (package
 * prices, the AI add-on prices, the set-up fee) as a line the team then edits. It is saved as a DRAFT — nothing is
 * emailed; the team reviews it and presses "ส่งให้ลูกค้า". With `draft` the same form edits that draft's lines
 * (only a draft can be edited). The package of the shop is never touched.
 */
export function OtherInvoiceDialog({
  open,
  onOpenChange,
  tenant,
  draft,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** the shop; omit to pick one in the dialog (invoices page) */
  tenant?: Pick<TenantRow, 'id' | 'name'>;
  /** edit this draft's lines instead of creating a new invoice */
  draft?: Invoice;
  /** the saved draft (created or edited), e.g. to open its detail */
  onDone?: (invoice: Invoice) => void;
}) {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const planLabel = usePlanLabel();
  const plans = usePlans();
  const addons = useAddons();
  const create = useCreateOtherInvoice();
  const patch = usePatchInvoice();
  const [pickedShop, setPickedShop] = useState<{ id: string; name: string } | null>(null);
  const [lines, setLines] = useState<Line[]>(() =>
    draft
      ? draft.otherLines.map((l) => ({
          description: l.description,
          quantity: String(l.quantity),
          price: String(l.unitMinor / 100),
          note: l.note ?? '',
          aiTier: l.aiTier,
        }))
      : [blank()],
  );

  const shop = tenant ?? (draft ? { id: draft.tenantId, name: draft.tenantName } : pickedShop);
  const fixedShop = tenant ?? (draft ? { id: draft.tenantId, name: draft.tenantName } : null);
  const parsed = lines.map(parseLine);
  const firstError = parsed.find((p): p is Exclude<typeof p, { quantity: number }> => typeof p === 'string');
  const subtotal = parsed.reduce((s, p) => (typeof p === 'string' ? s : s + lineTotal(p)), 0);
  const pending = create.isPending || patch.isPending;

  const close = (o: boolean) => {
    onOpenChange(o);
    if (!o) {
      setLines([blank()]);
      setPickedShop(null);
    }
  };
  const setLine = (i: number, change: Partial<Line>) =>
    setLines((all) => all.map((l, n) => (n === i ? { ...l, ...change } : l)));
  const move = (i: number, by: -1 | 1) =>
    setLines((all) => {
      const to = i + by;
      if (to < 0 || to >= all.length) return all;
      const next = [...all];
      [next[i], next[to]] = [next[to] as Line, next[i] as Line];
      return next;
    });
  // a chip fills the first still-empty line, else adds one (so a half-typed form is never overwritten)
  const add = (item: { description: string; price?: number; aiTier?: AiTierKey }) =>
    setLines((before) => {
      // one AI package a bill: another one takes its place
      const kept = item.aiTier ? before.filter((l) => !l.aiTier) : before;
      const all = kept.length > 0 ? kept : [blank()];
      const filled: Line = {
        ...blank(),
        description: item.description,
        price: item.price === undefined ? '' : String(item.price / 100),
        aiTier: item.aiTier,
      };
      const empty = all.findIndex((l) => l.description.trim() === '' && l.price.trim() === '');
      if (empty >= 0) return all.map((l, n) => (n === empty ? filled : l));
      return all.length < MAX_LINES ? [...all, filled] : all;
    });

  // common items from data we already hold: package prices, AI add-on, set-up fee (all editable once added)
  const ai = addons.data?.settings.aiChat;
  const topupTokens = ai
    ? tokensText(ai.topupMessages * TOKENS_PER_MESSAGE, locale, (m) => t('aiChat.million', { n: m }))
    : '';
  const chips: {
    key: string;
    label: string;
    description: string;
    price?: number;
    aiTier?: AiTierKey;
  }[] = [
    ...PRESETS.map((k) => ({
      key: `preset-${k}`,
      label: t(`otherInvoice.presetList.${k}`),
      description: t(`otherInvoice.presetList.${k}`),
      // the set-up fee has a catalogue price; the other two are quoted by hand
      ...(k === 'setup' && addons.data ? { price: addons.data.settings.setupService.priceMinor } : {}),
    })),
    ...(ai
      ? [
          ...ai.tiers.map((x) => ({
            key: `ai-${x.key}`,
            label: t('otherInvoice.chips.aiMonthly', { name: x.th.name }),
            description: x.th.name,
            price: x.monthlyMinor,
            aiTier: x.key,
          })),
          {
            key: 'ai-topup',
            label: t('otherInvoice.chips.aiTopup', { tokens: topupTokens }),
            description: t('otherInvoice.chips.aiTopup', { tokens: topupTokens }),
            price: ai.topupMinor,
          },
          {
            key: 'ai-setup',
            label: t('otherInvoice.chips.aiSetup'),
            description: t('otherInvoice.chips.aiSetup'),
            price: ai.setupMinor,
          },
        ]
      : []),
    ...(plans.data ?? [])
      .filter((p) => p.active && p.priceMinor > 0)
      .map((p) => ({
        key: `plan-${p.code}`,
        label: planLabel(p),
        description: t('otherInvoice.chips.plan', { name: planLabel(p).split(' · ')[0] }),
        price: p.priceMinor,
      })),
  ];

  const save = () => {
    if (!shop || firstError) return;
    const body = lines.map((l, i) => {
      const p = parsed[i] as { quantity: number; unitMinor: number };
      return {
        description: l.description.trim(),
        quantity: p.quantity,
        unitMinor: p.unitMinor,
        ...(l.note.trim() ? { note: l.note.trim() } : {}),
        ...(l.aiTier ? { aiTier: l.aiTier } : {}),
      };
    });
    const onSuccess = (res: { data: Invoice }) => {
      toast.success(t(draft ? 'otherInvoice.savedToast' : 'otherInvoice.draftToast'));
      onDone?.(res.data);
      close(false);
    };
    if (draft) patch.mutate({ id: draft.id, body: { lines: body } }, { onSuccess });
    else create.mutate({ tenantId: shop.id, lines: body }, { onSuccess });
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent closeLabel={t('common.close')} className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t(draft ? 'otherInvoice.editTitle' : 'otherInvoice.title')}</DialogTitle>
          <DialogDescription>{t('otherInvoice.description')}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {fixedShop ? (
            <p className="text-sm font-medium">{fixedShop.name}</p>
          ) : (
            <div>
              <Label>{t('invoices.col.shop')}</Label>
              <ShopPicker value={pickedShop} onPick={setPickedShop} label={t('invoices.col.shop')} />
            </div>
          )}
          {shop ? <ShopDetails tenantId={shop.id} /> : null}
          <div>
            <p className="mb-1.5 text-xs text-muted-foreground">{t('otherInvoice.presets')}</p>
            <div className="flex flex-wrap gap-2" data-testid="chips">
              {chips.map((c) => (
                <Button
                  key={c.key}
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid={c.key}
                  onClick={() => add(c)}
                >
                  {c.label}
                </Button>
              ))}
            </div>
          </div>
          {lines.map((l, i) => {
            const p = parsed[i];
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: lines have no id; every field is controlled by the list state
              <div key={i} className="grid gap-2 rounded-lg border p-3" data-testid="other-line">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-medium">{t('otherInvoice.line', { n: i + 1 })}</span>
                  <div className="flex items-center">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t('otherInvoice.moveUp')}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                    >
                      <ChevronUp />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t('otherInvoice.moveDown')}
                      disabled={i === lines.length - 1}
                      onClick={() => move(i, 1)}
                    >
                      <ChevronDown />
                    </Button>
                    {lines.length > 1 ? (
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label={t('otherInvoice.removeLine')}
                        onClick={() => setLines((all) => all.filter((_, n) => n !== i))}
                      >
                        <Trash2 />
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div>
                  <Label htmlFor={`other-desc-${i}`}>{t('otherInvoice.descriptionLabel')}</Label>
                  <Input
                    id={`other-desc-${i}`}
                    maxLength={200}
                    value={l.description}
                    readOnly={l.aiTier !== undefined}
                    placeholder={t('otherInvoice.descriptionPlaceholder')}
                    onChange={(e) => setLine(i, { description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-2">
                  <div>
                    <Label htmlFor={`other-qty-${i}`}>{t('otherInvoice.quantity')}</Label>
                    <Input
                      id={`other-qty-${i}`}
                      inputMode="decimal"
                      value={l.quantity}
                      readOnly={l.aiTier !== undefined}
                      onChange={(e) => setLine(i, { quantity: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor={`other-price-${i}`}>{t('otherInvoice.unitPrice')}</Label>
                    <Input
                      id={`other-price-${i}`}
                      inputMode="decimal"
                      value={l.price}
                      onChange={(e) => setLine(i, { price: e.target.value })}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor={`other-note-${i}`}>{t('otherInvoice.note')}</Label>
                  <Input
                    id={`other-note-${i}`}
                    maxLength={500}
                    value={l.note}
                    placeholder={t('otherInvoice.notePlaceholder')}
                    onChange={(e) => setLine(i, { note: e.target.value })}
                  />
                </div>
                {l.aiTier ? (
                  <p className="text-xs text-muted-foreground">{t('otherInvoice.aiNote')}</p>
                ) : null}
                <p className="text-right text-sm text-muted-foreground" data-testid="line-total">
                  {t('otherInvoice.lineTotal')}:{' '}
                  {p === undefined || typeof p === 'string' ? '–' : formatMoney(lineTotal(p), locale)}
                </p>
              </div>
            );
          })}
          <div className="flex flex-wrap gap-2">
            {lines.length < MAX_LINES ? (
              <>
                <Button type="button" variant="outline" onClick={() => setLines((all) => [...all, blank()])}>
                  <Plus /> {t('otherInvoice.addLine')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="add-discount"
                  onClick={() =>
                    setLines((all) => [
                      ...all,
                      { ...blank(), description: t('otherInvoice.discountLine'), price: '-' },
                    ])
                  }
                >
                  <Plus /> {t('otherInvoice.addDiscount')}
                </Button>
              </>
            ) : null}
          </div>
          <p className="text-sm font-medium" data-testid="other-total">
            {t('otherInvoice.total')}: {formatMoney(subtotal, locale)}
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            data-testid="other-submit"
            disabled={pending}
            blockedReason={
              (!shop && t('invoices.pickShopFirst')) ||
              (firstError && t(`otherInvoice.${firstError}`)) ||
              (subtotal <= 0 && t('otherInvoice.totalNeeded'))
            }
            onClick={save}
          >
            {t(draft ? 'otherInvoice.saveDraft' : 'otherInvoice.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

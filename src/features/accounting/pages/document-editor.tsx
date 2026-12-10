import { useNavigate } from '@tanstack/react-router';
import { Plus, Save, Send, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { IssuePinDialog } from '@/features/platform/components/issue-pin-dialog';
import { todayBangkok } from '@/features/platform/format';
import {
  type AccDocument,
  type Company,
  type Contact,
  type DocType,
  type PaymentInput,
  useCreateDocument,
  useDeleteDocument,
  useIssueDocument,
  useUpdateDocument,
  type VatMode,
  type WhtBp,
} from '../api';
import { A4Link } from '../components/a4-actions';
import { DateField } from '../components/date-pickers';
import { FormField } from '../components/form-field';
import { LinesEditor } from '../components/lines-editor';
import { MoneyInput } from '../components/money-input';
import { PaymentDialog } from '../components/payment-dialog';
import { ShopPicker } from '../components/shop-picker';
import { TotalsPanel } from '../components/totals-panel';
import { DOC_KINDS, detailPath, kindOf, listPath } from '../lib/doc-meta';
import {
  addDays,
  type CustomerFields,
  type DiscountRow,
  type EditorState,
  editorTotals,
  fromDocument,
  newEditorState,
  newLineKey,
  toBody,
  validateEditor,
} from '../lib/editor';
import { formatBp } from '../lib/format';
import { fetchShopCustomer } from '../lib/shop-customer';

const WHT_OPTIONS: readonly WhtBp[] = [0, 100, 200, 300, 500];

/**
 * Create / edit a DRAFT of any sales document (quotation, invoice, receipt / tax invoice, credit note).
 * Issued documents are immutable and shown by DocumentView instead.
 */
export function DocumentEditor({
  type,
  company,
  doc,
  contact,
}: {
  type: DocType;
  company: Company;
  doc?: AccDocument;
  /** the draft's own contact: its phone / email / contact person fill the customer fields */
  contact?: Contact;
}) {
  const { t } = useTranslation('accounting');
  const navigate = useNavigate();
  const kind = kindOf(type);
  const isQuotation = type === 'quotation';
  const isDirectReceipt = type === 'receipt' || type === 'tax_invoice';
  const vatEnabled = company.vatRegistered;

  const [state, setState] = useState<EditorState>(() => {
    if (doc) return fromDocument(doc, contact);
    const today = todayBangkok();
    const days = isQuotation ? company.quotationValidDays : company.defaultDueDays;
    return newEditorState({
      today,
      dueDate: type === 'invoice' || isQuotation ? addDays(today, days) : '',
      vatRegistered: vatEnabled,
      defaultNote: company.defaultNote,
    });
  });
  const [shop, setShop] = useState<{ id: string; name: string } | null>(null);
  const [touched, setTouched] = useState(false);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [paying, setPaying] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const create = useCreateDocument();
  const update = useUpdateDocument();
  const issue = useIssueDocument();
  const remove = useDeleteDocument();
  const busy = create.isPending || update.isPending || issue.isPending || remove.isPending;

  const totals = useMemo(() => editorTotals(state, company.vatRateBp), [state, company.vatRateBp]);
  const errors = validateEditor(state);
  const set = <K extends keyof EditorState>(k: K, v: EditorState[K]) => setState((s) => ({ ...s, [k]: v }));
  const setCustomer = (k: keyof CustomerFields, v: string) =>
    setState((s) => ({ ...s, customer: { ...s.customer, [k]: v } }));
  const customer = state.customer;
  /** Picking a CoreUp shop fills the customer (its existing contact when there is one, so no duplicate is made); every field stays editable. */
  const pickShop = async (picked: { id: string; name: string }) => {
    try {
      const { contactId, customer: fields } = await fetchShopCustomer(picked.id);
      setShop(picked);
      setState((s) => ({ ...s, customer: fields, linked: contactId ? { id: contactId, fields } : null }));
      if (contactId) toast.info(t('doc.shopContactReused'));
    } catch {
      toast.error(t('contacts.prefillFailed'));
    }
  };
  const defaultVat = vatEnabled && state.vatMode !== 'none' ? 'vat' : 'none';

  const goTo = (saved: { id: string; type: DocType }) =>
    void navigate({ to: detailPath(saved.type, saved.id) as never, replace: true });

  const setDiscount = (key: string, patch: Partial<DiscountRow>) =>
    setState((s) => ({
      ...s,
      discountLines: s.discountLines.map((x) => (x.key === key ? { ...x, ...patch } : x)),
    }));
  /** The first named discount takes over a single unnamed one already typed, so nothing typed is lost. */
  const addDiscount = () =>
    setState((s) => ({
      ...s,
      discountMinor: null,
      discountLines: [
        ...(s.discountLines.length === 0 && s.discountMinor
          ? [{ key: newLineKey(), label: t('doc.discountDefaultLabel'), amountMinor: s.discountMinor }]
          : []),
        ...s.discountLines,
        { key: newLineKey(), label: '', amountMinor: null },
      ],
    }));
  /** Persist the draft. Returns the saved document (create or update). */
  const save = async (issueNow: boolean, payment?: PaymentInput | null, pin?: string) => {
    const body = toBody(state, type, issueNow);
    if (!doc) {
      return create.mutateAsync({ ...body, payment: payment ?? null, pin });
    }
    const updated = await update.mutateAsync({ id: doc.id, body });
    return issueNow ? issue.mutateAsync({ id: doc.id, payment: payment ?? null, pin }) : updated;
  };

  /** Why the document cannot be saved / issued right now (most important first), or null when it is fine. */
  const blockReason = (issuing: boolean): string | null => {
    if (errors.contact) return t('doc.reason.customer');
    if (errors.taxId) return t('validation.taxId');
    if (errors.branchCode) return t('validation.branchCode');
    if (errors.email) return t('validation.email');
    if (errors.lines) return t('doc.reason.lines');
    if (errors.description) return t('doc.reason.description');
    if (errors.qty) return t('doc.reason.qty');
    if (errors.price) return t('doc.reason.price');
    if (errors.discount) return t('doc.reason.discount');
    if (errors.discountLabel) return t('doc.reason.discountLabel');
    if (errors.dueDate) return t('doc.dueBeforeDate');
    if (totals.totalMinor <= 0 && (!isQuotation || issuing)) return t('doc.reason.zeroTotal');
    return null;
  };

  const onSaveDraft = async () => {
    setTouched(true);
    const reason = blockReason(false);
    if (reason) return toast.error(reason, { id: 'doc-block' });
    const saved = await save(false);
    toast.success(t('doc.draftSaved'));
    goTo(saved);
  };

  const requestIssue = () => {
    setTouched(true);
    const reason = blockReason(true);
    if (reason) return toast.error(reason, { id: 'doc-block' });
    if (isDirectReceipt) setPaying(true);
    else setConfirmIssue(true);
  };

  const doIssue = async (payment?: PaymentInput | null, pin?: string) => {
    const saved = await save(true, payment, pin);
    toast.success(t('doc.issued', { number: saved.number ?? '' }));
    setConfirmIssue(false);
    setPaying(false);
    goTo(saved);
  };

  const dueLabel = isQuotation ? t('doc.validUntil') : t('doc.dueDate');
  const showDue = type === 'invoice' || isQuotation;

  return (
    <>
      <PageHeader
        title={
          doc
            ? `${t(`docType.${type}`)} ${t('doc.draftTag')}`
            : t(`list.${kind === 'receipt' ? 'receipt' : kind}.add`)
        }
        description={t('doc.editorHint')}
        actions={
          doc ? (
            <>
              <A4Link source={{ kind: 'document', id: doc.id }} />
              <Button variant="outline" onClick={() => setDeleting(true)} disabled={busy}>
                <Trash2 /> {t('doc.deleteDraft')}
              </Button>
            </>
          ) : undefined
        }
      />

      <div className="grid items-start gap-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('doc.customerSection')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <p className="text-sm text-muted-foreground">{t('doc.customerHint')}</p>
              <FormField label={t('doc.pickShop')} hint={t('doc.pickShopHint')}>
                <ShopPicker
                  value={shop}
                  onPick={(p) => void pickShop(p)}
                  onClear={() => setShop(null)}
                  label={t('doc.pickShop')}
                />
              </FormField>
              <FormField
                label={t('doc.customerName')}
                htmlFor="cu-name"
                required
                error={touched && errors.contact ? t('doc.pickCustomer') : undefined}
              >
                <Input
                  id="cu-name"
                  value={customer.name}
                  maxLength={200}
                  autoFocus={!doc}
                  aria-invalid={touched && Boolean(errors.contact)}
                  onChange={(e) => setCustomer('name', e.target.value)}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  label={t('contacts.taxId')}
                  htmlFor="cu-tax"
                  error={touched && errors.taxId ? t('validation.taxId') : undefined}
                  hint={
                    customer.taxId ? t('contacts.taxIdCount', { count: customer.taxId.length }) : undefined
                  }
                >
                  <Input
                    id="cu-tax"
                    inputMode="numeric"
                    maxLength={13}
                    value={customer.taxId}
                    onChange={(e) => setCustomer('taxId', e.target.value.replace(/\D/g, ''))}
                  />
                </FormField>
                <FormField
                  label={t('contacts.branchCode')}
                  htmlFor="cu-branch"
                  error={touched && errors.branchCode ? t('validation.branchCode') : undefined}
                  hint={t('contacts.branchHint')}
                >
                  <Input
                    id="cu-branch"
                    inputMode="numeric"
                    maxLength={5}
                    value={customer.branchCode}
                    onChange={(e) => setCustomer('branchCode', e.target.value.replace(/\D/g, ''))}
                  />
                </FormField>
              </div>
              <FormField label={t('contacts.address')} htmlFor="cu-addr">
                <Textarea
                  id="cu-addr"
                  rows={2}
                  maxLength={500}
                  value={customer.address}
                  onChange={(e) => setCustomer('address', e.target.value)}
                />
              </FormField>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label={t('contacts.contactPerson')} htmlFor="cu-person">
                  <Input
                    id="cu-person"
                    maxLength={120}
                    value={customer.contactPerson}
                    onChange={(e) => setCustomer('contactPerson', e.target.value)}
                  />
                </FormField>
                <FormField label={t('contacts.phone')} htmlFor="cu-phone">
                  <Input
                    id="cu-phone"
                    type="tel"
                    maxLength={40}
                    value={customer.phone}
                    onChange={(e) => setCustomer('phone', e.target.value)}
                  />
                </FormField>
                <FormField
                  label={t('contacts.email')}
                  htmlFor="cu-email"
                  error={touched && errors.email ? t('validation.email') : undefined}
                >
                  <Input
                    id="cu-email"
                    type="email"
                    maxLength={200}
                    value={customer.email}
                    onChange={(e) => setCustomer('email', e.target.value)}
                  />
                </FormField>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <FormField label={t('doc.docDate')} htmlFor="doc-date" required>
                  <DateField
                    id="doc-date"
                    className="sm:w-full"
                    value={state.docDate}
                    onChange={(v) => v && set('docDate', v)}
                    label={t('doc.docDate')}
                  />
                </FormField>
                {showDue ? (
                  <FormField
                    label={dueLabel}
                    htmlFor="doc-due"
                    error={touched && errors.dueDate ? t('doc.dueBeforeDate') : undefined}
                  >
                    <DateField
                      id="doc-due"
                      className="sm:w-full"
                      value={state.dueDate}
                      onChange={(v) => set('dueDate', v)}
                      label={dueLabel}
                      clearable
                    />
                  </FormField>
                ) : null}
                <FormField label={t('doc.reference')} htmlFor="doc-ref" hint={t('doc.referenceHint')}>
                  <Input
                    id="doc-ref"
                    value={state.reference}
                    maxLength={120}
                    onChange={(e) => set('reference', e.target.value)}
                  />
                </FormField>
              </div>
              {isQuotation ? (
                <FormField label={t('doc.project')} htmlFor="doc-project" hint={t('doc.projectHint')}>
                  <Input
                    id="doc-project"
                    value={state.project}
                    maxLength={200}
                    onChange={(e) => set('project', e.target.value)}
                  />
                </FormField>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t('doc.linesSection')}</CardTitle>
            </CardHeader>
            <CardContent>
              <LinesEditor
                lines={state.lines}
                onChange={(lines) => set('lines', lines)}
                vatEnabled={vatEnabled && state.vatMode !== 'none'}
                defaultVatType={defaultVat}
                errors={touched ? errors : {}}
              />
              {touched && errors.lines ? (
                <p className="mt-2 text-sm text-destructive" role="alert">
                  {t('doc.needLine')}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid gap-4 pt-6 sm:grid-cols-2">
              <FormField label={t('doc.note')} htmlFor="doc-note" hint={t('doc.noteHint')}>
                <Textarea
                  id="doc-note"
                  rows={3}
                  value={state.note}
                  onChange={(e) => set('note', e.target.value)}
                />
              </FormField>
              <FormField label={t('doc.internalNote')} htmlFor="doc-inote" hint={t('doc.internalNoteHint')}>
                <Textarea
                  id="doc-inote"
                  rows={3}
                  value={state.internalNote}
                  onChange={(e) => set('internalNote', e.target.value)}
                />
              </FormField>
            </CardContent>
          </Card>
        </div>

        <aside className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-4 lg:sticky lg:top-20">
          <Card>
            <CardContent className="grid gap-4 pt-6">
              {vatEnabled ? (
                <FormField label={t('doc.vatMode')} htmlFor="doc-vatmode">
                  <Select
                    value={state.vatMode}
                    onValueChange={(v) =>
                      setState((s) => ({
                        ...s,
                        vatMode: v as VatMode,
                        // leaving "no VAT" mode: lines that were defaulted to none become VAT lines again
                        lines:
                          s.vatMode === 'none' && v !== 'none'
                            ? s.lines.map((l) =>
                                l.vatType === 'none' ? { ...l, vatType: 'vat' as const } : l,
                              )
                            : s.lines,
                      }))
                    }
                  >
                    <SelectTrigger id="doc-vatmode">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(['exclusive', 'inclusive', 'none'] as const).map((m) => (
                        <SelectItem key={m} value={m}>
                          {t(`vatMode.${m}`, { rate: formatBp(company.vatRateBp) })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </FormField>
              ) : null}
              <div className="grid gap-2" data-testid="named-discounts">
                <span className="text-sm font-medium">{t('doc.docDiscount')}</span>
                {state.discountLines.length === 0 ? (
                  <MoneyInput
                    id="doc-discount"
                    value={state.discountMinor}
                    placeholder="0.00"
                    onChange={(v) => set('discountMinor', v)}
                  />
                ) : (
                  state.discountLines.map((x) => (
                    <div key={x.key} className="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-center gap-2">
                      <Input
                        value={x.label}
                        maxLength={120}
                        aria-label={t('doc.discountLabel')}
                        placeholder={t('doc.discountLabelPlaceholder')}
                        aria-invalid={(touched && errors.discountLabel && !x.label.trim()) || undefined}
                        onChange={(e) => setDiscount(x.key, { label: e.target.value })}
                      />
                      <MoneyInput
                        value={x.amountMinor}
                        placeholder="0.00"
                        onChange={(v) => setDiscount(x.key, { amountMinor: v })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={t('doc.discountRemove')}
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            discountLines: s.discountLines.filter((d) => d.key !== x.key),
                          }))
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  onClick={addDiscount}
                >
                  <Plus /> {t('doc.discountAdd')}
                </Button>
                <p className="text-xs text-muted-foreground">{t('doc.docDiscountHint')}</p>
              </div>
              <FormField label={t('doc.wht')} htmlFor="doc-wht" hint={t('doc.whtHint')}>
                <Select value={String(state.whtBp)} onValueChange={(v) => set('whtBp', Number(v) as WhtBp)}>
                  <SelectTrigger id="doc-wht">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WHT_OPTIONS.map((r) => (
                      <SelectItem key={r} value={String(r)}>
                        {r === 0 ? t('wht.none') : formatBp(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormField>
            </CardContent>
          </Card>

          <TotalsPanel
            totals={totals}
            vatMode={state.vatMode}
            vatRateBp={company.vatRateBp}
            whtBp={state.whtBp}
          />

          <div className="grid gap-2">
            <Button size="lg" onClick={requestIssue} disabled={busy}>
              <Send /> {isQuotation ? t('doc.sendQuotation') : t('doc.issue')}
            </Button>
            <Button variant="outline" onClick={() => void onSaveDraft()} disabled={busy}>
              <Save /> {t('doc.saveDraft')}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                void navigate({ to: listPath(DOC_KINDS.includes(kind) ? kind : 'invoice') as never })
              }
              disabled={busy}
            >
              {t('cancel')}
            </Button>
          </div>
        </aside>
      </div>

      {/* an invoice is a bill the customer pays: issuing it asks for the team PIN; a quotation does not */}
      {confirmIssue && type === 'invoice' ? (
        <IssuePinDialog
          testId="issue-invoice"
          title={t('doc.confirmIssueTitle')}
          description={t('doc.confirmIssueBody')}
          confirmLabel={t('doc.issue')}
          onClose={() => setConfirmIssue(false)}
          onSubmit={(pin) => doIssue(undefined, pin)}
        />
      ) : null}
      <ConfirmDialog
        open={confirmIssue && type !== 'invoice'}
        onOpenChange={setConfirmIssue}
        title={isQuotation ? t('doc.confirmSendTitle') : t('doc.confirmIssueTitle')}
        description={isQuotation ? t('doc.confirmSendBody') : t('doc.confirmIssueBody')}
        confirmLabel={isQuotation ? t('doc.sendQuotation') : t('doc.issue')}
        pending={busy}
        onConfirm={() => void doIssue()}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('doc.deleteDraftTitle')}
        description={t('doc.deleteDraftBody')}
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          doc &&
          void remove.mutateAsync(doc.id).then(() => {
            toast.success(t('doc.draftDeleted'));
            void navigate({ to: listPath(kind) as never });
          })
        }
      />
      <PaymentDialog
        open={paying}
        onOpenChange={setPaying}
        title={t('payment.cashSaleTitle')}
        mustSettleFull
        description={t('payment.cashSaleHint')}
        balanceMinor={totals.totalMinor}
        whtBaseMinor={totals.taxableMinor + totals.exemptMinor}
        defaultWhtBp={state.whtBp}
        submitLabel={t('doc.issue')}
        pending={busy}
        onSubmit={({ issueReceipt: _ignored, ...payment }) => void doIssue(payment)}
      />
    </>
  );
}

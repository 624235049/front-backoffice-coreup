import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/permissions';
import { useTenantQuery } from '@/lib/query';
import { fetchShopCustomer } from '../lib/shop-customer';

/** The shop's name, address, tax id, contact and phone, filled from the shop's data (read only). */
export function ShopDetails({ tenantId }: { tenantId: string }) {
  const { t } = useTranslation('accounting');
  // the prefill endpoint needs an accounting permission; a billing-only role just does not see this block
  const accounting = useCan('platform:accounting');
  const expenses = useCan('platform:expenses');
  const allowed = accounting || expenses;
  const q = useTenantQuery(['accounting', 'shop-customer', tenantId], () => fetchShopCustomer(tenantId), {
    enabled: allowed,
  });
  if (!allowed) return null;
  if (q.isError) return <p className="text-xs text-destructive">{t('contacts.prefillFailed')}</p>;
  if (!q.data) return <p className="text-xs text-muted-foreground">…</p>;
  const c = q.data.customer;
  const rows: [string, string][] = [
    [t('contacts.name'), c.name],
    [
      t('contacts.taxId'),
      c.taxId ? `${c.taxId}${c.branchCode ? ` · ${t('contacts.branchCode')} ${c.branchCode}` : ''}` : '',
    ],
    [t('contacts.address'), c.address],
    [t('contacts.contactPerson'), c.contactPerson],
    [t('contacts.phone'), c.phone],
    [t('contacts.email'), c.email],
  ];
  return (
    <dl
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-lg border p-3 text-sm"
      data-testid="shop-details"
    >
      {rows
        .filter(([, v]) => v)
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="break-words">{v}</dd>
          </div>
        ))}
    </dl>
  );
}

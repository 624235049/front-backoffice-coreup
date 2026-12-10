import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type ShopChoice, useShopPicker } from '@/features/platform/api';
import { useDebounced } from '../lib/use-debounced';
import { Combobox } from './combobox';

/** Type-to-search picker of CoreUp shops (server search, so a long shop list is never cut off). */
export function ShopPicker({
  value,
  onPick,
  onClear,
  label,
}: {
  value: { id: string; name: string } | null;
  onPick: (shop: ShopChoice) => void;
  onClear?: () => void;
  label: string;
}) {
  const { t } = useTranslation('accounting');
  const [q, setQ] = useState('');
  const shops = useShopPicker({ q: useDebounced(q, 250) || undefined, limit: 20 });
  return (
    <Combobox
      value={value?.id ?? null}
      selectedLabel={value?.name}
      options={(shops.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
      onSearch={setQ}
      onSelect={(o) => {
        const s = shops.data?.find((x) => x.id === o.value);
        if (s) onPick(s);
      }}
      onClear={onClear}
      clearLabel={t('clear')}
      placeholder={t('contacts.pickShop')}
      emptyText={t('contacts.noShops')}
      loading={shops.isFetching}
      aria-label={label}
    />
  );
}

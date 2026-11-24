import { createFileRoute } from '@tanstack/react-router';
import { A4Page } from '@/features/accounting/pages/a4-page';

export const Route = createFileRoute('/_app/accounting/a4-shop/$id')({
  validateSearch: (s: Record<string, unknown>): { receipt?: boolean } => ({
    receipt: s.receipt === true ? true : undefined,
  }),
  component: ShopInvoiceA4,
});

function ShopInvoiceA4() {
  const { id } = Route.useParams();
  const { receipt } = Route.useSearch();
  return <A4Page source={{ kind: 'shop-accounting', id, receipt }} />;
}

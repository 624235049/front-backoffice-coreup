import { createFileRoute } from '@tanstack/react-router';
import { A4Page } from '@/features/accounting/pages/a4-page';

export const Route = createFileRoute('/_app/platform/a4/$id')({
  validateSearch: (s: Record<string, unknown>): { receipt?: boolean } => ({
    receipt: s.receipt === true ? true : undefined,
  }),
  component: PlatformInvoiceA4,
});

function PlatformInvoiceA4() {
  const { id } = Route.useParams();
  const { receipt } = Route.useSearch();
  return <A4Page source={{ kind: 'shop-platform', id, receipt }} />;
}

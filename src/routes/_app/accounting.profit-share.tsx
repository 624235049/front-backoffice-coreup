import { createFileRoute } from '@tanstack/react-router';
import { ProfitSharePage } from '@/features/accounting/pages/profit-share-page';

export const Route = createFileRoute('/_app/accounting/profit-share')({
  component: ProfitSharePage,
});

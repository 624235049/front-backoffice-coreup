import { createFileRoute } from '@tanstack/react-router';
import { RequirePermission } from '@/components/require-permission';
import { ReviewsPage } from '@/features/platform/pages/reviews-page';

export const Route = createFileRoute('/_app/platform/reviews')({
  component: () => (
    <RequirePermission permission="platform:manage">
      <ReviewsPage />
    </RequirePermission>
  ),
});

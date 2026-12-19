import { type ApiItem, api, unwrap } from '@/lib/api';
import { useApiMutation, useInvalidate, useTenantQuery } from '@/lib/query';

export type ReviewList = ApiItem<'/v1/platform/reviews'>;
export type AdminReview = ReviewList['items'][number];
export type ReviewShop = ApiItem<'/v1/platform/reviews/shops'>[number];
export type ReviewStatus = AdminReview['status'];
export type ReviewShopState = ReviewShop['state'];

/** CoreUp reviews (newest 300), the staff averages and the count per status. */
export const useReviews = (status: ReviewStatus | undefined) =>
  useTenantQuery(
    ['platform', 'reviews', 'list', status ?? 'all'],
    async () =>
      (await unwrap(api.GET('/v1/platform/reviews', { params: { query: status ? { status } : {} } }))).data,
  );

export const useReviewShops = (q: string) =>
  useTenantQuery(
    ['platform', 'reviews', 'shops', q],
    async () =>
      (await unwrap(api.GET('/v1/platform/reviews/shops', { params: { query: q ? { q } : {} } }))).data,
  );

export const useReviewSettings = () =>
  useTenantQuery(
    ['platform', 'reviews', 'settings'],
    async () => (await unwrap(api.GET('/v1/platform/reviews/settings'))).data,
  );

export function useSetReviewStatus() {
  const invalidate = useInvalidate();
  return useApiMutation({
    mutationFn: async (v: { id: string; status: ReviewStatus }) =>
      (
        await unwrap(
          api.PATCH('/v1/platform/reviews/{id}', {
            params: { path: { id: v.id } },
            body: { status: v.status },
          }),
        )
      ).data,
    onSuccess: () => invalidate('platform', 'reviews'),
  });
}

export function useSetAutoSend() {
  const invalidate = useInvalidate();
  return useApiMutation({
    mutationFn: async (autoSend: boolean) =>
      (await unwrap(api.PUT('/v1/platform/reviews/settings', { body: { autoSend } }))).data,
    onSuccess: () => invalidate('platform', 'reviews', 'settings'),
  });
}

/** The shop's personal link (made on first use; the same one afterwards). Sends nothing. */
export function useShopLink() {
  const invalidate = useInvalidate();
  return useApiMutation({
    mutationFn: async (tenantId: string) =>
      (
        await unwrap(
          api.POST('/v1/platform/reviews/shops/{tenantId}/link', { params: { path: { tenantId } } }),
        )
      ).data.link,
    onSuccess: () => invalidate('platform', 'reviews', 'shops'),
  });
}

export function useSetOptedOut() {
  const invalidate = useInvalidate();
  return useApiMutation({
    mutationFn: async (v: { tenantId: string; optedOut: boolean }) =>
      (
        await unwrap(
          api.PATCH('/v1/platform/reviews/shops/{tenantId}', {
            params: { path: { tenantId: v.tenantId } },
            body: { optedOut: v.optedOut },
          }),
        )
      ).data,
    onSuccess: () => invalidate('platform', 'reviews', 'shops'),
  });
}

/** "ส่งตอนนี้": the worker mails the owners and rings their bell; the list shows "ส่งแล้ว" a moment later. */
export function useSendReviewNow(onQueued: () => void) {
  const invalidate = useInvalidate();
  return useApiMutation({
    mutationFn: async (tenantId: string) =>
      (
        await unwrap(
          api.POST('/v1/platform/reviews/shops/{tenantId}/send', { params: { path: { tenantId } } }),
        )
      ).data,
    onSuccess: () => {
      onQueued();
      // the worker stamps the shop a second or two later
      for (const ms of [2500, 6000]) setTimeout(() => void invalidate('platform', 'reviews', 'shops'), ms);
    },
  });
}

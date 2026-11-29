import { type ApiBody, type ApiItem, api, unwrap } from '@/lib/api';
import { useApiMutation, useInvalidate, useTenantQuery } from '@/lib/query';

export type AssistantAnswer = ApiItem<'/v1/platform/assistant/chat', 'post'>;
export type AssistantMessage = ApiBody<'/v1/platform/assistant/chat', 'post'>['messages'][number];
export type AssistantUsage = ApiItem<'/v1/platform/assistant/usage'>;

/** One question → one answer; the page shows the error itself (not a toast) and keeps the text. Not idempotent: no key, no retry. */
export function useAssistantChat() {
  const invalidate = useInvalidate();
  return useApiMutation<AssistantAnswer, AssistantMessage[]>({
    mutationFn: async (messages) =>
      (await unwrap(api.POST('/v1/platform/assistant/chat', { body: { messages } }))).data,
    onSuccess: () => invalidate('platform', 'assistant', 'usage'),
    onError: () => {},
  });
}

/** Owner-only (the API answers 403 to everyone else): `enabled` keeps other roles from asking. */
export const useAssistantUsage = (date: string, enabled: boolean) =>
  useTenantQuery(
    ['platform', 'assistant', 'usage', date],
    async () => (await unwrap(api.GET('/v1/platform/assistant/usage', { params: { query: { date } } }))).data,
    { enabled },
  );

export type AssistantIpList = ApiItem<'/v1/platform/assistant/ip-allowlist'>;
export type AssistantIpBody = ApiBody<'/v1/platform/assistant/ip-allowlist', 'put'>;

/** Owner-only (the whole page is): the list and the IP the API sees for this browser. */
export const useAssistantIpAllowlist = () =>
  useTenantQuery(
    ['platform', 'assistant', 'ip-allowlist'],
    async () => (await unwrap(api.GET('/v1/platform/assistant/ip-allowlist'))).data,
  );

/** Replaces the whole list; the page shows the error itself (the form keeps what was typed). */
export function useSaveAssistantIpAllowlist() {
  const invalidate = useInvalidate();
  return useApiMutation<AssistantIpList, AssistantIpBody>({
    mutationFn: async (body) => (await unwrap(api.PUT('/v1/platform/assistant/ip-allowlist', { body }))).data,
    onSuccess: () => invalidate('platform', 'assistant', 'ip-allowlist'),
    onError: () => {},
  });
}

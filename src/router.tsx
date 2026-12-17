import type { QueryClient } from '@tanstack/react-query';
import { createRouter } from '@tanstack/react-router';
import { RouteError, RouteNotFound, RoutePending } from '@/components/page-states';
import { routeTree } from './routeTree.gen';

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    // the router carries the last page's element scroll positions (by DOM path) onto the next location and re-applies them after render:
    // in the page inbox every chat is a new location with the same message list, so it would put the chat just left's scrollTop on the
    // one being opened (not the bottom). The inbox places its own scroll (newest message, the reader's place).
    scrollRestoration: ({ location }) => location.pathname !== '/platform/page-inbox',
    defaultPendingComponent: RoutePending,
    defaultErrorComponent: RouteError,
    defaultNotFoundComponent: RouteNotFound,
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

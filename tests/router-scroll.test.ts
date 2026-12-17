import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

describe('router scroll restoration', () => {
  // the router re-applies the last location's element scrollTop (matched by DOM path) after render: in the inbox that put the scroll
  // position of the chat just left on the chat being opened, so switching chats did not land on the newest message
  it('is off in the page inbox (chats place their own scroll) and on elsewhere', async () => {
    // dynamic import on purpose: the route tree loads every page module and some read the screen size at load, so matchMedia must exist first
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const { createAppRouter } = await import('@/router');
    const restore = createAppRouter(new QueryClient()).options.scrollRestoration;
    if (typeof restore !== 'function') throw new Error('scrollRestoration must decide per location');
    const at = (pathname: string) => restore({ location: { pathname } as never });
    expect(at('/platform/page-inbox')).toBe(false);
    expect(at('/platform/tenants')).toBe(true);
  });
});

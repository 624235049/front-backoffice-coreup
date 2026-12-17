import { Link } from '@tanstack/react-router';
import {
  ArrowLeft,
  Flame,
  HandHelping,
  MailOpen,
  NotebookPen,
  PanelRight,
  Store,
  UserRound,
} from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import {
  PAGE_STAGES,
  type PageMessage,
  type PageStage,
  SHOP_TYPES,
  useMarkRead,
  useMarkUnread,
  usePageConversation,
  usePatchConversation,
  useRetryLine,
} from '../api';
import { useChatTime } from '../lib/time';
import { ChannelIcon } from './channel-icon';
import { TagChips } from './chat-notes';
import { Composer } from './composer';
import { LineComposer } from './line-composer';
import { SidePanel } from './side-panel';
import { StatusSelect } from './status';
import { StageChip } from './thread-list';
import { WindowBadge } from './window-badge';

/** Delivery of a team message on LINE: free reply / push, still sending, or failed with a retry. */
function Delivery({ m }: { m: PageMessage }) {
  const { t } = useTranslation('pageInbox');
  const retry = useRetryLine();
  if (m.delivery === 'failed')
    return (
      <span
        className="flex items-center justify-end gap-2 text-[0.7rem] text-destructive"
        data-testid="delivery-failed"
      >
        {t(`lineErrors.${m.error ?? 'unavailable'}`, { defaultValue: t('lineErrors.unavailable') })}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-6 px-2 text-[0.7rem]"
          disabled={retry.isPending}
          onClick={() => retry.mutate(m.id)}
        >
          {t('conversation.retry')}
        </Button>
      </span>
    );
  if (m.delivery === 'queued')
    return (
      <span className="text-right text-[0.65rem] text-muted-foreground" data-testid="delivery-queued">
        {t('conversation.sending')}
      </span>
    );
  return null;
}

function Bubble({ m }: { m: PageMessage }) {
  const { t } = useTranslation('pageInbox');
  const clock = useChatTime(t);
  // a stored picture's link is signed fresh on every poll: keep the first one so the picture does not reload (and the chat does not jump
  // as it collapses and grows again) every 10 seconds, but not past 50 minutes (the link is good for an hour)
  const kept = useRef(new Map<number, { url: string; at: number }>());
  const images = (m.images ?? []).map((url, i) => {
    const old = kept.current.get(i);
    if (old && Date.now() - old.at < 50 * 60_000) return old.url;
    kept.current.set(i, { url, at: Date.now() });
    return url;
  });
  const mine = m.direction === 'out';
  // follow / unfollow / button presses on LINE are events of the chat, not words
  if (m.sender === 'system')
    return (
      <div className="my-0.5 text-center" data-testid="msg-system">
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[0.7rem] text-muted-foreground">
          {t(`lineEvent.${m.kind ?? 'postback'}`, { defaultValue: m.text ?? '' })} · {clock.time(m.sentAt)}
        </span>
      </div>
    );
  const label =
    m.sender === 'staff'
      ? `${t('conversation.staff')}${m.authorName ? ` · ${m.authorName}` : ''}`
      : m.sender === 'ai'
        ? t('conversation.ai')
        : m.sender === 'page'
          ? t('conversation.page')
          : null;
  const line = m.kind !== undefined && m.kind !== null;
  // a sticker or a customer's picture is shown as the picture alone (its text is only a label for the list)
  const wordless =
    line &&
    m.sender === 'customer' &&
    (m.kind === 'sticker' || m.kind === 'image') &&
    Boolean(m.stickerUrl || m.images?.length);
  return (
    <div className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className="grid max-w-[82%] gap-0.5">
        {label ? (
          <span className={cn('text-[0.7rem] text-muted-foreground', mine && 'text-right')}>{label}</span>
        ) : null}
        <div
          data-testid={`msg-${m.sender}`}
          className={cn(
            'whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm',
            !mine && 'rounded-tl-sm bg-[var(--chat-in)] text-[var(--chat-in-fg)]',
            m.sender === 'staff' && 'rounded-tr-sm bg-[var(--chat-staff)] text-[var(--chat-staff-fg)]',
            m.sender === 'ai' && 'rounded-tr-sm bg-[var(--chat-ai)] text-[var(--chat-ai-fg)]',
            m.sender === 'page' && 'rounded-tr-sm bg-[var(--chat-page)] text-[var(--chat-page-fg)]',
            m.delivery === 'failed' && 'opacity-70',
          )}
        >
          {line ? (
            <>
              {images.length > 0 ? (
                <div className={cn('grid gap-1', images.length > 1 && 'grid-cols-2')}>
                  {images.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer">
                      <img
                        src={src}
                        alt={t('conversation.image')}
                        loading="lazy"
                        className="max-h-60 w-full rounded-lg object-cover"
                        data-testid="msg-image"
                      />
                    </a>
                  ))}
                </div>
              ) : null}
              {m.stickerUrl ? (
                <img
                  src={m.stickerUrl}
                  alt={t('conversation.sticker')}
                  className="size-28"
                  data-testid="msg-sticker"
                />
              ) : null}
              {m.mediaUrl ? (
                <a href={m.mediaUrl} target="_blank" rel="noreferrer" className="block underline">
                  {t(`conversation.open_${m.kind}`, { defaultValue: t('conversation.openFile') })}
                </a>
              ) : null}
              {wordless ? null : m.text}
            </>
          ) : (
            <>
              {m.imageUrl ? (
                <a href={m.imageUrl} target="_blank" rel="noreferrer" className="mb-1 block underline">
                  {t('conversation.image')}
                </a>
              ) : null}
              {m.text}
            </>
          )}
        </div>
        <span className={cn('text-[0.65rem] text-muted-foreground', mine && 'text-right')}>
          {clock.time(m.sentAt)}
          {m.via === 'human_agent' ? ` · ${t('conversation.humanAgent')}` : ''}
          {m.via === 'reply' ? ` · ${t('conversation.viaReply')}` : ''}
          {m.via === 'push' ? ` · ${t('conversation.viaPush')}` : ''}
        </span>
        {mine && m.delivery ? <Delivery m={m} /> : null}
      </div>
    </div>
  );
}

/** Near the bottom = within this many px: a reader there follows new messages. */
const NEAR_BOTTOM_PX = 120;

const selectCls =
  'h-8 rounded-md border bg-background px-1.5 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring';

/** Middle column: the chat (both sides, grouped by day), its header controls and the composer. The third column is the customer panel. */
export function Conversation({
  id,
  onBack,
  panelOpen,
  onPanel,
  allTags,
}: {
  id: string;
  onBack: () => void;
  panelOpen: boolean;
  onPanel: () => void;
  /** every tag the team uses (the list's), for the tag picker */
  allTags: string[];
}) {
  const { t } = useTranslation('pageInbox');
  const q = usePageConversation(id);
  const patch = usePatchConversation();
  const clock = useChatTime(t);
  const last = q.data?.messages.at(-1)?.id;
  const ready = !!q.data;
  const hasMessages = (q.data?.messages.length ?? 0) > 0;
  const unread = q.data?.conversation.unread ?? false;
  const markRead = useMarkRead();
  const markUnread = useMarkUnread();
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  // the scroll height at the last fix-up (see onScroll)
  const settled = useRef(0);
  // another chat opens at its newest message, wherever the last one was read
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the chat that is open
  useLayoutEffect(() => {
    stick.current = true;
  }, [id]);
  // a new message follows a reader who is at the bottom; a reader who scrolled up to read is not moved
  // biome-ignore lint/correctness/useExhaustiveDependencies: the newest message, the chat and its first load
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (stick.current) el.scrollTop = el.scrollHeight;
    settled.current = el.scrollHeight;
  }, [last, id, ready]);
  // a picture or sticker that lands (or a shorter box) keeps a reader at the bottom
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe when the chat or its content wrapper changes
  useEffect(() => {
    const el = box.current;
    const rows = el?.firstElementChild;
    if (!el || !rows || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
      settled.current = el.scrollHeight;
    });
    watch.observe(el);
    watch.observe(rows);
    return () => watch.disconnect();
  }, [id, ready, hasMessages]);
  // opening a chat reads it for the whole team; a message that arrives while it is open is read again (the badge never sticks)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the unread flag or the chat changes
  useEffect(() => {
    if (unread) markRead.mutate(id);
  }, [unread, id]);

  if (q.isPending)
    return (
      <div className="grid gap-3 p-4" aria-busy="true">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="ml-auto h-16 w-2/3" />
      </div>
    );
  if (q.isError)
    return (
      <div className="grid flex-1 place-items-center p-6 text-center text-sm text-destructive" role="alert">
        <div className="grid gap-2">
          {t('conversation.loadError')}
          <Button variant="outline" size="sm" onClick={() => void q.refetch()}>
            ↻
          </Button>
        </div>
      </div>
    );
  const d = q.data;
  const c = d.conversation;
  const name = c.name ?? t('row.noName', { channel: t(`channelFilter.${c.channel}`) });
  const isLine = c.channel === 'line';
  let prevDay = '';
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b bg-[var(--card)] px-3 py-2">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="lg:hidden"
          onClick={onBack}
          aria-label={t('conversation.back')}
        >
          <ArrowLeft aria-hidden />
        </Button>
        <div className="min-w-[10rem] flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold" data-testid="conv-name">
              {name}
            </span>
            {c.hot ? (
              <Flame className="size-4 shrink-0 text-warning" aria-label={t('conversation.hot')} />
            ) : null}
            {/* phones: the name needs the room; the tags are on the list row and in the panel */}
            <span className="min-w-0 max-lg:hidden">
              <TagChips tags={c.tags} />
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ChannelIcon channel={c.channel} />
            {t(`channelFilter.${c.channel}`)}
            {c.readAt ? (
              <span data-testid="read-info">
                · {t('row.readBy', { name: c.readBy ?? t('row.someone'), time: clock.time(c.readAt) })}
              </span>
            ) : null}
          </div>
        </div>
        <StatusSelect
          status={c.status}
          disabled={patch.isPending}
          onChange={(workStatus) => patch.mutate({ id, body: { workStatus } })}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={markUnread.isPending}
          onClick={() => markUnread.mutate(id, { onSuccess: onBack })}
          data-testid="mark-unread"
        >
          <MailOpen aria-hidden /> {t('conversation.markUnread')}
        </Button>
        {!isLine ? <WindowBadge conversation={c} /> : null}
        {isLine ? (
          <>
            <StageChip stage={c.stage} labelled />
            {d.line?.lead ? (
              <Button asChild variant="outline" size="sm" data-testid="open-lead">
                <Link to="/platform/sales" search={{ lead: d.line.lead.id }}>
                  <UserRound aria-hidden /> {t('conversation.openLead')}
                </Link>
              </Button>
            ) : null}
            {c.shop?.tenantId ? (
              <Button asChild variant="outline" size="sm" data-testid="open-shop">
                <Link to="/platform/tenants/$id" params={{ id: c.shop.tenantId }}>
                  <Store aria-hidden /> {c.shop.name || t('side.openShop')}
                </Link>
              </Button>
            ) : null}
          </>
        ) : (
          <>
            <select
              className={selectCls}
              aria-label={t('side.stage')}
              value={c.stage}
              onChange={(e) => patch.mutate({ id, body: { stage: e.target.value as PageStage } })}
            >
              {PAGE_STAGES.map((s) => (
                <option key={s} value={s}>
                  {t(`stage.${s}`)}
                </option>
              ))}
            </select>
            <select
              className={selectCls}
              aria-label={t('side.type')}
              value={c.shopType ?? ''}
              onChange={(e) => patch.mutate({ id, body: { shopType: (e.target.value || null) as never } })}
            >
              <option value="">{t('shopType.unknown')}</option>
              {SHOP_TYPES.map((s) => (
                <option key={s} value={s}>
                  {t(`shopType.${s}`)}
                </option>
              ))}
            </select>
          </>
        )}
        {!isLine ? (
          <Button
            type="button"
            variant={c.aiPaused ? 'outline' : 'secondary'}
            size="sm"
            onClick={() => patch.mutate({ id, body: { aiPaused: !c.aiPaused } })}
          >
            <HandHelping aria-hidden /> {c.aiPaused ? t('conversation.handBack') : t('conversation.takeover')}
          </Button>
        ) : (
          <Button
            type="button"
            variant={c.aiPaused || c.needsStaff ? 'secondary' : 'outline'}
            size="sm"
            disabled={!(c.aiPaused || c.needsStaff) || patch.isPending}
            onClick={() => patch.mutate({ id, body: { staffDone: true } })}
          >
            <HandHelping aria-hidden /> {t('conversation.staffDone')}
          </Button>
        )}
        {d.notes.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1 px-2"
            aria-label={t('notes.count', { count: d.notes.length })}
            title={t('notes.count', { count: d.notes.length })}
            onClick={() => {
              if (!panelOpen) onPanel();
              requestAnimationFrame(() =>
                document.getElementById('chat-notes')?.scrollIntoView({ block: 'start' }),
              );
            }}
            data-testid="notes-count"
          >
            <NotebookPen aria-hidden />
            <span className="tabular-nums">{d.notes.length}</span>
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onPanel}
          aria-label={t('side.title')}
          aria-pressed={panelOpen}
        >
          <PanelRight aria-hidden />
        </Button>
      </div>
      {c.needsStaff ? (
        <p
          className="bg-destructive/10 px-3 py-1 text-xs font-medium text-destructive"
          data-testid="needs-staff-banner"
        >
          {t('conversation.needsStaff')}
        </p>
      ) : c.aiPaused ? (
        <p className="bg-muted px-3 py-1 text-xs text-muted-foreground">{t('conversation.aiPaused')}</p>
      ) : null}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] overflow-hidden lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className={cn('flex min-h-0 min-w-0 flex-col', panelOpen && 'max-lg:hidden')}>
          <div
            ref={box}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
            data-testid="message-list"
            onScroll={(e) => {
              const el = e.currentTarget;
              // a scroll at a height we did not set came from a row growing (a picture landing), not from the reader
              if (el.scrollHeight !== settled.current) return;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
            }}
          >
            {d.messages.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('conversation.empty')}</p>
            ) : (
              <div className="grid gap-2">
                {d.messages.map((m) => {
                  const day = clock.dayKey(m.sentAt);
                  const sep = day !== prevDay;
                  prevDay = day;
                  return (
                    <Fragment key={m.id}>
                      {sep ? (
                        <div className="my-1 text-center">
                          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[0.7rem] text-muted-foreground">
                            {clock.dayLabel(m.sentAt)}
                          </span>
                        </div>
                      ) : null}
                      <Bubble m={m} />
                    </Fragment>
                  );
                })}
              </div>
            )}
          </div>
          {isLine ? <LineComposer detail={d} /> : <Composer detail={d} />}
        </div>
        {panelOpen ? (
          <SidePanel conversation={c} lead={d.line?.lead ?? null} notes={d.notes} allTags={allTags} />
        ) : null}
      </div>
    </>
  );
}

import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { type DraftReview, type PageDetail, reviewDraft, usePageStatus } from '../api';

/** the server gives up on the model at 5 s; past this the browser stops waiting too and sends */
const WAIT_MS = 6_000;

/** `confirmed` = the person saw the issues and chose to send this text anyway */
type Go = (text: string, confirmed: boolean) => void;
type Found = { text: string; review: DraftReview; go: Go };

/**
 * With "AI ตรวจข้อความก่อนส่ง" on (settings, off by default) Claude checks every reply before it goes out: ok → `go` at once,
 * issues → `found` (shown by {@link DraftReviewPanel}). Off = the reply goes out as typed.
 * A failed or slow check never blocks the team: it sends and warns in the console.
 */
export function useDraftReview(detail: PageDetail) {
  const c = detail.conversation;
  const on = usePageStatus().data?.settings.assist.review === true;
  const [checking, setChecking] = useState(false);
  const [found, setFound] = useState<Found | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the chat changes
  useEffect(() => setFound(null), [c.id]);

  const check = async (text: string, go: Go) => {
    setFound(null);
    if (!on) return go(text, false);
    setChecking(true);
    const context = detail.messages
      .filter((m) => m.text)
      .slice(-10)
      .map((m) => ({
        from: m.sender === 'customer' ? ('customer' as const) : ('team' as const),
        text: m.text ?? '',
      }));
    const review = await Promise.race([
      reviewDraft({ conversationId: c.id, text, shopType: c.shopType, context }).catch((e: unknown) => {
        console.warn('draft review failed, sending unchecked', e);
        return null;
      }),
      new Promise<null>((r) => setTimeout(() => r(null), WAIT_MS)),
    ]);
    setChecking(false);
    if (review?.verdict === 'issues') return setFound({ text, review, go });
    if (!review) console.warn('draft review timed out, sending unchecked');
    go(text, false);
  };
  return { checking, found, check, close: () => setFound(null) };
}

/** The issues Claude found, its rewrite, and the three ways on: send the rewrite, send as typed, or edit by hand. */
export function DraftReviewPanel({ found, onEdit }: { found: Found; onEdit: () => void }) {
  const { t } = useTranslation('pageInbox');
  const { review } = found;
  return (
    <div
      role="alert"
      data-testid="draft-review"
      className="grid gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-sm"
    >
      <div className="flex items-center gap-1.5 text-xs font-semibold text-warning">
        <ShieldCheck className="size-3.5" aria-hidden />
        {t('review.title')}
      </div>
      <ul className="grid gap-0.5 text-xs">
        {review.issues.map((i) => (
          <li
            key={`${i.code}-${i.message}`}
            className={i.severity === 'error' ? 'text-destructive' : undefined}
          >
            <b>{t(i.severity === 'error' ? 'composer.issueError' : 'composer.issueWarn')}:</b> {i.message}
          </li>
        ))}
      </ul>
      {review.rewrite ? (
        <div className="grid gap-1">
          <span className="text-xs text-muted-foreground">{t('review.rewrite')}</span>
          <p
            className="whitespace-pre-wrap rounded-md border bg-[var(--card)] p-2"
            data-testid="draft-rewrite"
          >
            {review.rewrite}
          </p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {review.rewrite ? (
          <Button
            size="sm"
            onClick={() => found.go(review.rewrite ?? '', false)}
            data-testid="review-use-rewrite"
          >
            {t('review.useRewrite')}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="outline"
          onClick={() => found.go(found.text, true)}
          data-testid="review-send-original"
        >
          {t('review.sendOriginal')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onEdit} data-testid="review-edit">
          {t('review.edit')}
        </Button>
      </div>
    </div>
  );
}

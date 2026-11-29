import { Bot, RotateCcw, Send } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '@/components/page-header';
import { NoPermission } from '@/components/require-permission';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useMembership } from '@/lib/membership';
import { useErrorMessage } from '@/lib/query';
import { type AssistantAnswer, useAssistantChat } from '../assistant-api';
import { AssistantAnswerView } from '../components/assistant-answer';
import { AssistantIpAllowlist } from '../components/assistant-ip-allowlist';
import { AssistantUsageCard } from '../components/assistant-usage-card';

const MAX_TURNS = 20;
const MAX_CHARS = 8000;
const QUICK = ['shopToday', 'unanswered', 'unpaidBills', 'billCheck', 'cantSave'] as const;

type Turn = { id: string; role: 'user' | 'assistant'; content: string; answer?: AssistantAnswer };

/** Owner-only (docs/09 §2): everyone else gets the app's normal "no permission" page. The API enforces the same rule. */
export function AssistantPage() {
  return useMembership().roles.includes('platform_owner') ? <AssistantChat /> : <NoPermission />;
}

/** "ผู้ช่วย AI": read-only chat over live CoreUp data. History lives in this component only; the last 20 turns go with each question. */
function AssistantChat() {
  const { t } = useTranslation('assistant');
  const errorMessage = useErrorMessage();
  const chat = useAssistantChat();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = chat.isPending;
  const tooLong = draft.length > MAX_CHARS;

  async function ask(text: string) {
    const said = text.trim();
    if (!said || said.length > MAX_CHARS || busy) return;
    const next: Turn[] = [...turns, { id: crypto.randomUUID(), role: 'user', content: said }];
    setTurns(next);
    setDraft('');
    setError(null);
    // the API wants the last turn to be the user's and the window to start with theirs too
    const recent = next.slice(-MAX_TURNS);
    const messages = recent
      .slice(recent.findIndex((m) => m.role === 'user'))
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
    try {
      const a = await chat.mutateAsync(messages);
      setTurns([...next, { id: crypto.randomUUID(), role: 'assistant', content: a.answer, answer: a }]);
    } catch (e) {
      // give the question back so nothing typed (maybe a long pasted message) is lost
      setTurns(turns);
      setDraft(said);
      setError(errorMessage(e));
    } finally {
      queueMicrotask(() => end.current?.scrollIntoView({ block: 'nearest' }));
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <PageHeader title={t('title')} description={t('hint')} />
      <Card data-testid="assistant-chat">
        <CardContent className="grid gap-3 p-4">
          <div
            className="grid max-h-[60vh] min-h-48 content-start gap-3 overflow-y-auto rounded-lg bg-muted p-3"
            aria-live="polite"
          >
            {turns.length === 0 ? (
              <div className="grid justify-items-center gap-2 py-8 text-center text-sm text-muted-foreground">
                <Bot className="size-8 text-primary" aria-hidden />
                <p>{t('empty')}</p>
              </div>
            ) : null}
            {turns.map((m) =>
              m.answer ? (
                <AssistantAnswerView key={m.id} answer={m.answer} />
              ) : (
                <div key={m.id} className="flex justify-end" data-testid="assistant-user">
                  <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-primary px-3 py-2 text-sm text-primary-foreground">
                    {m.content}
                  </p>
                </div>
              ),
            )}
            {busy ? <p className="text-sm text-muted-foreground">{t('thinking')}</p> : null}
            <div ref={end} />
          </div>

          {error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap gap-2" data-testid="assistant-quick">
            {QUICK.map((k) => (
              <Button
                key={k}
                type="button"
                variant="outline"
                size="sm"
                className="h-9 rounded-full"
                disabled={busy}
                onClick={() => void ask(t(`quick.${k}`))}
              >
                {t(`quick.${k}`)}
              </Button>
            ))}
          </div>

          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(draft);
            }}
          >
            <Label htmlFor="assistant-input" className="sr-only">
              {t('inputLabel')}
            </Label>
            <div className="flex items-end gap-2">
              <Textarea
                id="assistant-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  // Enter sends, Shift+Enter = newline; not while a Thai/IME composition is being confirmed
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void ask(draft);
                  }
                }}
                placeholder={t('placeholder')}
                rows={3}
                className="max-h-56 min-h-20 resize-y"
                aria-invalid={tooLong}
                disabled={busy}
              />
              <Button
                type="submit"
                className="h-11 shrink-0"
                disabled={busy || !draft.trim() || tooLong}
                aria-label={t('send')}
              >
                <Send aria-hidden />
              </Button>
            </div>
            {tooLong ? (
              <p className="text-xs text-destructive">
                {t('tooLong', { max: MAX_CHARS, count: draft.length })}
              </p>
            ) : null}
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{t('notice')}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9"
              disabled={turns.length === 0 || busy}
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
            >
              <RotateCcw aria-hidden /> {t('reset')}
            </Button>
          </div>
        </CardContent>
      </Card>
      <AssistantUsageCard />
      <AssistantIpAllowlist />
    </div>
  );
}

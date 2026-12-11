import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { AiChatAdmin } from '../ai-chat-api';

export type KnowledgeTopic = AiChatAdmin['knowledgeTopics'][number];
/** Mirrors `@coreup/schema/ai-chat` (the API refuses anything over them). */
export const TOPIC_TITLE_MAX = 60;
export const TOPIC_BODY_MAX = 3000;
export const KNOWLEDGE_MAX = 10_000;
export const TOPICS_MAX = 40;

/** The shop's knowledge topics on the team's AI card: name, text, on/off, order; the shop app has the full editor. */
export function AiKnowledgeTopics({
  topics,
  onChange,
  disabled,
}: {
  topics: KnowledgeTopic[];
  onChange: (topics: KnowledgeTopic[]) => void;
  disabled: boolean;
}) {
  const { t, i18n } = useTranslation('platform');
  const n = (v: number) => v.toLocaleString(i18n.language);
  const used = topics.reduce((s, x) => s + x.body.length, 0);
  const put = (i: number, x: Partial<KnowledgeTopic>) =>
    onChange(topics.map((y, j) => (j === i ? { ...y, ...x } : y)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...topics];
    const [x] = next.splice(i, 1);
    if (x) next.splice(i + by, 0, x);
    onChange(next);
  };
  return (
    <div className="grid gap-3">
      <span className={cn('text-xs text-muted-foreground', used > KNOWLEDGE_MAX && 'text-destructive')}>
        {t('aiChat.knowledgeUsed', {
          used: n(used),
          max: n(KNOWLEDGE_MAX),
          count: topics.length,
          topics: TOPICS_MAX,
        })}
      </span>
      {topics.map((x, i) => (
        <div key={x.id} className="grid gap-2 rounded-lg border p-3" data-testid="ai-knowledge-topic">
          <div className="flex items-center gap-2">
            <Input
              aria-label={t('aiChat.knowledgeTopicTitle')}
              value={x.title}
              maxLength={TOPIC_TITLE_MAX}
              disabled={disabled}
              onChange={(e) => put(i, { title: e.target.value })}
            />
            <Switch
              checked={x.on}
              disabled={disabled}
              aria-label={t('aiChat.knowledgeTopicOn', { title: x.title })}
              onCheckedChange={(on) => put(i, { on })}
            />
          </div>
          <Textarea
            aria-label={t('aiChat.knowledgeTopicBody', { title: x.title })}
            rows={4}
            value={x.body}
            disabled={disabled}
            onChange={(e) => put(i, { body: e.target.value })}
          />
          <div className="flex items-center justify-between gap-2">
            <span
              className={cn(
                'text-xs text-muted-foreground',
                x.body.length > TOPIC_BODY_MAX && 'text-destructive',
              )}
            >
              {n(x.body.length)} / {n(TOPIC_BODY_MAX)}
            </span>
            <span className="flex">
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled || i === 0}
                aria-label={t('aiChat.knowledgeUp', { title: x.title })}
                onClick={() => move(i, -1)}
              >
                <ChevronUp />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled || i === topics.length - 1}
                aria-label={t('aiChat.knowledgeDown', { title: x.title })}
                onClick={() => move(i, 1)}
              >
                <ChevronDown />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={disabled}
                aria-label={t('aiChat.knowledgeRemove', { title: x.title })}
                onClick={() => onChange(topics.filter((y) => y.id !== x.id))}
              >
                <Trash2 />
              </Button>
            </span>
          </div>
        </div>
      ))}
      <Button
        variant="outline"
        className="w-fit"
        disabled={disabled || topics.length >= TOPICS_MAX}
        onClick={() => onChange([...topics, { id: crypto.randomUUID(), title: '', body: '', on: true }])}
      >
        <Plus /> {t('aiChat.knowledgeAdd')}
      </Button>
    </div>
  );
}

/** The topics can be saved: within every limit and each one named. */
export const topicsValid = (topics: KnowledgeTopic[]) =>
  topics.length <= TOPICS_MAX &&
  topics.every((x) => x.title.trim() && x.body.length <= TOPIC_BODY_MAX) &&
  topics.reduce((s, x) => s + x.body.length, 0) <= KNOWLEDGE_MAX;

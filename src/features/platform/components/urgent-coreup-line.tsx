import { UserMinus, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { QueryState } from '@/components/query-state';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/lib/permissions';
import { type AiChatAdmin, useCoreupContacts, usePatchAiChatAdmin } from '../ai-chat-api';

const MAX_PICKED = 10;

/**
 * Shop page, AI card: when the AI hands a chat to the shop as urgent (red "AI ส่งต่อ"), CoreUp's own LINE OA also messages the people
 * picked here (`settings.aiChat.urgentToCoreupLine`, off by default). Only contacts of CoreUp's OA linked to this shop can be picked, listed
 * by the name the team gave them.
 */
export function UrgentCoreupLine({ id, d }: { id: string; d: Pick<AiChatAdmin, 'urgentToCoreupLine'> }) {
  const { t } = useTranslation('platform');
  const canWrite = useCan('platform:write');
  const patch = usePatchAiChatAdmin(id);
  const contacts = useCoreupContacts(id);
  const { enabled, lineUserIds } = d.urgentToCoreupLine;
  const picked = new Set(lineUserIds);
  const save = (next: { enabled: boolean; lineUserIds: string[] }, toastKey?: string) =>
    patch.mutate(
      { urgentToCoreupLine: next },
      { onSuccess: () => (toastKey ? toast.success(t(toastKey)) : undefined) },
    );

  return (
    <div className="grid gap-3 rounded-lg border p-3" data-testid="urgent-coreup-line">
      <label htmlFor="urgent-coreup-line-on" className="flex min-h-11 items-start gap-2 text-sm">
        <Checkbox
          id="urgent-coreup-line-on"
          className="mt-0.5"
          checked={enabled}
          disabled={!canWrite || patch.isPending}
          onCheckedChange={(next) =>
            save(
              { enabled: next === true, lineUserIds },
              next === true ? 'urgentLine.onToast' : 'urgentLine.offToast',
            )
          }
        />
        <span className="grid gap-0.5">
          <span className="font-medium">{t('urgentLine.label')}</span>
          <span className="text-xs text-muted-foreground">{t('urgentLine.hint')}</span>
        </span>
      </label>

      {enabled && lineUserIds.length === 0 ? (
        <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          {t('urgentLine.nobody')}
        </p>
      ) : null}

      <div className="text-sm font-medium">
        {t('urgentLine.pickTitle', { n: lineUserIds.length, max: MAX_PICKED })}
      </div>
      <QueryState
        query={contacts}
        isEmpty={(list) => list.length === 0}
        skeleton={<Skeleton className="h-16 w-full" />}
        empty={<p className="text-sm text-muted-foreground">{t('urgentLine.noContacts')}</p>}
      >
        {(list) => (
          <ul className="grid gap-1.5" data-testid="urgent-coreup-contacts">
            {list.map((c) => {
              const on = picked.has(c.lineUserId);
              const name = c.name ?? t('urgentLine.unnamed');
              return (
                <li key={c.lineUserId} className="flex items-center gap-3 rounded-lg border p-2">
                  <Avatar className="size-9">
                    {c.pictureUrl ? <AvatarImage src={c.pictureUrl} alt="" /> : null}
                    <AvatarFallback>{name.slice(0, 1)}</AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 flex-1 text-sm">
                    <span className="block truncate">{name}</span>
                    {c.linked ? null : (
                      <Badge variant="outline" className="mt-0.5 text-xs font-normal">
                        {t('urgentLine.unlinked')}
                      </Badge>
                    )}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={on ? 'secondary' : 'outline'}
                    className="h-9 shrink-0"
                    aria-pressed={on}
                    disabled={!canWrite || patch.isPending || (!on && lineUserIds.length >= MAX_PICKED)}
                    onClick={() =>
                      save({
                        enabled,
                        lineUserIds: on
                          ? lineUserIds.filter((x) => x !== c.lineUserId)
                          : [...lineUserIds, c.lineUserId],
                      })
                    }
                  >
                    {on ? (
                      <>
                        <UserMinus aria-hidden /> {t('urgentLine.remove')}
                      </>
                    ) : (
                      <>
                        <UserPlus aria-hidden /> {t('urgentLine.pick')}
                      </>
                    )}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </QueryState>
    </div>
  );
}

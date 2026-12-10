import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Checkbox } from '@/components/ui/checkbox';
import { useCan } from '@/lib/permissions';
import { type TenantDetail, usePatchTenant } from '../api';

/**
 * Tenant detail: may the CoreUp team answer the shop's LINE customers in the inbox while viewing the shop
 * (`settings.support.teamCanReply`, off by default; the shop owner can switch it too). Audited by the API.
 */
export function TeamReplySwitch({ d }: { d: Pick<TenantDetail, 'id' | 'teamCanReply'> }) {
  const { t } = useTranslation('platform');
  const canWrite = useCan('platform:write');
  const patch = usePatchTenant(d.id);
  return (
    <label htmlFor="team-can-reply" className="flex min-h-11 items-start gap-2 text-sm">
      <Checkbox
        id="team-can-reply"
        className="mt-0.5"
        checked={d.teamCanReply}
        disabled={!canWrite || patch.isPending}
        onCheckedChange={(next) =>
          patch.mutate(
            { teamCanReply: next === true },
            { onSuccess: () => toast.success(t(next === true ? 'teamReply.onToast' : 'teamReply.offToast')) },
          )
        }
      />
      <span className="grid gap-0.5">
        <span className="font-medium">{t('teamReply.label')}</span>
        <span className="text-xs text-muted-foreground">{t('teamReply.hint')}</span>
      </span>
    </label>
  );
}

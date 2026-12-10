import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/query-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useSlipUsage } from '../api';
import { useIntlLocale } from '../format';

/** This month's automatic slip checks (EasySlip) against CoreUp's package cap; cap 0 means the feature is off. */
export function SlipUsageCard() {
  const { t } = useTranslation('platform');
  const locale = useIntlLocale();
  const usage = useSlipUsage();
  const n = (v: number) => v.toLocaleString(locale);

  return (
    <Card data-testid="slip-usage">
      <CardHeader>
        <CardTitle className="text-base">{t('dashboard.slipUsage.title')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        <QueryState query={usage} skeleton={<Skeleton className="h-16 w-full" />}>
          {({ month, used, cap }) => {
            if (cap === 0) {
              return <p className="text-sm text-muted-foreground">{t('dashboard.slipUsage.off')}</p>;
            }
            const percent = (used / cap) * 100;
            return (
              <>
                <p className="font-semibold text-2xl tabular-nums">
                  {t('dashboard.slipUsage.left', { left: n(Math.max(0, cap - used)) })}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t('dashboard.slipUsage.used', { used: n(used), cap: n(cap), month })}
                </p>
                <div
                  className="h-2 overflow-hidden rounded-full bg-muted"
                  role="progressbar"
                  aria-label={t('dashboard.slipUsage.title')}
                  aria-valuemin={0}
                  aria-valuemax={cap}
                  aria-valuenow={Math.min(used, cap)}
                >
                  <div
                    className={cn(
                      'h-full rounded-full',
                      percent >= 100 ? 'bg-destructive' : percent >= 80 ? 'bg-warning' : 'bg-primary',
                    )}
                    style={{ width: `${Math.min(100, percent)}%` }}
                  />
                </div>
                <p className="text-xs text-muted-foreground">{t('dashboard.slipUsage.hint')}</p>
              </>
            );
          }}
        </QueryState>
      </CardContent>
    </Card>
  );
}

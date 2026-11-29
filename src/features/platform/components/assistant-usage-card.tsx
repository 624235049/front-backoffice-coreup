import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/query-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAssistantUsage } from '../assistant-api';
import { todayBangkok, useIntlLocale } from '../format';
import { formatCost } from './assistant-answer';

/** "การใช้งานวันนี้": the whole page is owner-only, so the usage endpoint is only ever called by an owner. */
export function AssistantUsageCard() {
  const { t } = useTranslation('assistant');
  const locale = useIntlLocale();
  const n = (v: number) => v.toLocaleString(locale);
  const usage = useAssistantUsage(todayBangkok(), true);
  return (
    <Card data-testid="assistant-usage">
      <CardHeader>
        <CardTitle className="text-base">{t('usage.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <QueryState
          query={usage}
          isEmpty={(d) => d.users.length === 0}
          empty={<p className="text-sm text-muted-foreground">{t('usage.empty')}</p>}
        >
          {(d) => (
            <div className="grid gap-3">
              <p className="text-sm">
                {t('usage.totals', {
                  questions: n(d.totals.questions),
                  input: n(d.totals.inputTokens),
                  output: n(d.totals.outputTokens),
                  cost: formatCost(d.totals.costMinor),
                })}
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('usage.user')}</TableHead>
                    <TableHead className="text-right">{t('usage.questions')}</TableHead>
                    <TableHead className="text-right">{t('usage.tokensIn')}</TableHead>
                    <TableHead className="text-right">{t('usage.tokensOut')}</TableHead>
                    <TableHead className="text-right">{t('usage.cost')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.users.map((u) => (
                    <TableRow key={u.userId}>
                      <TableCell>{u.name}</TableCell>
                      <TableCell className="text-right">{n(u.questions)}</TableCell>
                      <TableCell className="text-right">{n(u.inputTokens)}</TableCell>
                      <TableCell className="text-right">{n(u.outputTokens)}</TableCell>
                      <TableCell className="text-right">{formatCost(u.costMinor)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}

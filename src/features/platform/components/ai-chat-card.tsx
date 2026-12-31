import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { QueryState } from '@/components/query-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCan } from '@/lib/permissions';
import {
  type AiChatAdmin,
  useAiChatAdmin,
  useAiChatTopup,
  useAiTestAdmin,
  usePatchAiChatAdmin,
} from '../ai-chat-api';
import { useAddons } from '../api';
import { formatMoney, useIntlLocale } from '../format';
import { TOKENS_PER_MESSAGE, tokensText } from '../tokens';
import { AiAudienceCard } from './ai-audience-card';
import { AiDemoShops } from './ai-demo-shops';
import { AiFreeGrant } from './ai-free-grant';
import { AiKnowledgeTopics, topicsValid } from './ai-knowledge-topics';
import { AiModeSelect } from './ai-mode-select';
import { AiModelSelect } from './ai-model-select';
import { AiTestChat } from './ai-test-chat';
import { UrgentCoreupLine } from './urgent-coreup-line';

/** Tenant detail › "AI ตอบแชท": switch the add-on on a shop on an AI package, set its quota, add a token top-up, see usage and cost. */
/** Add-on prices as the admin edited them, formatted for the card texts (`monthly` = the first package, `tiers` = all of them). */
export function useAddonParams() {
  const { t, i18n } = useTranslation('platform');
  const locale = useIntlLocale();
  const ai = useAddons().data?.settings.aiChat;
  const lang = i18n.language === 'en' ? 'en' : 'th';
  const million = (m: string) => t('aiChat.million', { n: m });
  return ai
    ? {
        monthly: formatMoney(ai.tiers[0]?.monthlyMinor ?? 0, locale),
        tiers: ai.tiers.map((x) => `${x[lang].name} ${formatMoney(x.monthlyMinor, locale)}`).join(' · '),
        topup: formatMoney(ai.topupMinor, locale),
        topupTokens: tokensText(ai.topupMessages * TOKENS_PER_MESSAGE, locale, million),
      }
    : { monthly: '', tiers: '', topup: '', topupTokens: '' };
}

/** `demo` = the CoreUp tenant's own card: the OA that plays demo shops to prospects (the list of shops is edited here). */
export function AiChatCard({
  id,
  demo = false,
  children,
}: {
  id: string;
  demo?: boolean;
  /** extra switches shown next to the AI Sale switch (the shop's `teamCanReply`, which is not an AI setting) */
  children?: React.ReactNode;
}) {
  const { t } = useTranslation('platform');
  const price = useAddonParams();
  const q = useAiChatAdmin(id);
  return (
    <Card data-testid="ai-chat-card">
      <CardHeader>
        <CardTitle className="text-base">{t(demo ? 'aiChat.demo.cardTitle' : 'aiChat.title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('aiChat.hint', price)}</p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <QueryState query={q}>
          {(d) => (
            <Body id={id} d={d} demo={demo}>
              {children}
            </Body>
          )}
        </QueryState>
      </CardContent>
    </Card>
  );
}

function Body({
  id,
  d,
  demo,
  children,
}: {
  id: string;
  d: AiChatAdmin;
  demo: boolean;
  children: React.ReactNode;
}) {
  const { t, i18n } = useTranslation('platform');
  const price = useAddonParams();
  const locale = useIntlLocale();
  const canWrite = useCan('platform:write');
  const patch = usePatchAiChatAdmin(id);
  const topup = useAiChatTopup(id);
  const [quota, setQuota] = useState(String(d.monthlyQuota));
  // the AI package: the paid one's, else the one picked for switching on (the first until picked)
  const tiers = useAddons().data?.settings.aiChat.tiers ?? [];
  const [pick, setPick] = useState<AiChatAdmin['tier']>(null);
  const tierKey = pick ?? d.tier ?? tiers[0]?.key ?? null;
  const lang = i18n.language === 'en' ? 'en' : 'th';
  const [confirmTopup, setConfirmTopup] = useState(false);
  const test = useAiTestAdmin(id);
  const [topics, setTopics] = useState(d.knowledgeTopics);
  const savedTopics = JSON.stringify(d.knowledgeTopics);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when the saved list really changes, not on every refetch
  useEffect(() => setTopics(d.knowledgeTopics), [savedTopics]);
  const topicsDirty = JSON.stringify(topics) !== savedTopics;
  const quotaValue = /^\d+$/.test(quota.trim()) ? Number(quota.trim()) : null;
  const n = (v: number) => v.toLocaleString(locale);
  const tok = (v: number) => tokensText(v, locale, (m) => t('aiChat.million', { n: m }));
  // the package includes the AI messages (`ai_messages_month`): the AI runs without the add-on switch
  const included = d.allowance === 'included';
  const on = d.active || included;

  return (
    <>
      {d.available ? null : (
        <p role="status" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">
          {t('aiChat.noKey')}
        </p>
      )}

      {included || d.free || tiers.length === 0 ? null : (
        <section className="grid gap-2" data-testid="ai-tier">
          <label htmlFor="ai-chat-tier" className="text-sm font-medium">
            {t('aiChat.tier.label')}
          </label>
          <Select
            value={tierKey ?? undefined}
            disabled={!canWrite || patch.isPending}
            onValueChange={(v) => {
              const next = v as NonNullable<AiChatAdmin['tier']>;
              setPick(next);
              // a package already on changes at once (its quota follows); before switching on it only picks
              if (d.active)
                patch.mutate(
                  { active: true, tier: next },
                  { onSuccess: () => toast.success(t('aiChat.tier.saved')) },
                );
            }}
          >
            <SelectTrigger id="ai-chat-tier" className="max-w-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {/* a shop on a package that is no longer sold: still there, not to pick for others */}
              {d.tier && !tiers.some((x) => x.key === d.tier) ? (
                <SelectItem value={d.tier}>{t(`plans.addons.tier.${d.tier}`)}</SelectItem>
              ) : null}
              {tiers.map((x) => (
                <SelectItem key={x.key} value={x.key}>
                  {t('aiChat.tier.option', {
                    name: x[lang].name,
                    monthly: formatMoney(x.monthlyMinor, locale),
                    messages: n(x.includedMessages),
                  })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('aiChat.tier.hint')}</p>
        </section>
      )}

      <label htmlFor="ai-chat-active" className="flex min-h-11 items-start gap-2 text-sm">
        <Checkbox
          id="ai-chat-active"
          className="mt-0.5"
          checked={d.active}
          disabled={!canWrite || patch.isPending}
          onCheckedChange={(on) =>
            patch.mutate(
              { active: on === true, ...(on === true && tierKey && !d.free ? { tier: tierKey } : {}) },
              {
                onSuccess: () =>
                  toast.success(t(on === true ? 'aiChat.enabledToast' : 'aiChat.disabledToast')),
              },
            )
          }
        />
        <span className="grid gap-0.5">
          <span className="font-medium">{t('aiChat.active')}</span>
          <span className="text-xs text-muted-foreground">{t('aiChat.activeHint', price)}</span>
        </span>
      </label>

      {on ? (
        <label htmlFor="ai-chat-sale" className="flex min-h-11 items-start gap-2 text-sm">
          <Checkbox
            id="ai-chat-sale"
            className="mt-0.5"
            checked={d.sale}
            disabled={!canWrite || patch.isPending}
            onCheckedChange={(next) =>
              patch.mutate(
                { sale: next === true },
                {
                  onSuccess: () =>
                    toast.success(t(next === true ? 'aiChat.sale.onToast' : 'aiChat.sale.offToast')),
                },
              )
            }
          />
          <span className="grid gap-0.5">
            <span className="font-medium">{t('aiChat.sale.label')}</span>
            <span className="text-xs text-muted-foreground">{t('aiChat.sale.hint')}</span>
          </span>
        </label>
      ) : null}

      {children}

      {demo ? null : <UrgentCoreupLine id={id} d={d} />}

      {on ? <AiModeSelect id={id} d={d} /> : null}

      {demo ? null : (
        <AiFreeGrant
          enabledUntil={d.enabledUntil}
          free={d.free}
          disabled={!canWrite || patch.isPending}
          onGrant={(grant) =>
            patch.mutate(grant, {
              onSuccess: () => toast.success(t(grant.free ? 'aiChat.grant.freeDone' : 'aiChat.grant.done')),
            })
          }
        />
      )}

      {on ? <AiAudienceCard id={id} settings={d} /> : null}
      {on ? <AiModelSelect id={id} d={d} /> : null}
      {on && demo ? <AiDemoShops id={id} shops={d.demoShops} /> : null}

      {on ? (
        <>
          {included ? (
            <p className="text-sm" data-testid="ai-chat-included">
              {t('aiChat.included', {
                n: tok(d.quotaTokens - d.topupTokens),
                messages: n(Math.round((d.quotaTokens - d.topupTokens) / TOKENS_PER_MESSAGE)),
              })}
            </p>
          ) : (
            <div className="flex flex-wrap items-end gap-3">
              <label htmlFor="ai-chat-quota" className="grid gap-1 text-sm">
                <span className="font-medium">{t('aiChat.quota')}</span>
                <Input
                  id="ai-chat-quota"
                  inputMode="numeric"
                  className="w-32"
                  value={quota}
                  disabled={!canWrite}
                  onChange={(e) => setQuota(e.target.value)}
                />
              </label>
              <Button
                variant="outline"
                disabled={
                  !canWrite || patch.isPending || quotaValue === null || quotaValue === d.monthlyQuota
                }
                onClick={() =>
                  quotaValue !== null &&
                  patch.mutate(
                    { monthlyQuota: quotaValue },
                    { onSuccess: () => toast.success(t('aiChat.saved')) },
                  )
                }
              >
                {t('aiChat.save')}
              </Button>
            </div>
          )}

          <dl className="grid gap-2 text-sm sm:grid-cols-2" data-testid="ai-chat-usage">
            <Row label={t('aiChat.free')}>
              <span className={d.freeUsedTokens >= d.freeQuotaTokens ? 'font-semibold text-destructive' : ''}>
                {tok(d.freeUsedTokens)} / {tok(d.freeQuotaTokens)}
              </span>
            </Row>
            <Row label={t('aiChat.used', { month: d.month })}>
              <span className={d.state === 'ok' ? '' : 'font-semibold text-destructive'}>
                {tok(d.usedTokens)} / {tok(d.quotaTokens)}
              </span>{' '}
              <span className="text-xs text-muted-foreground">{t(`aiChat.allowance.${d.allowance}`)}</span>
            </Row>
            <Row label={t('aiChat.paidQuota')}>
              {on ? `${tok(d.monthlyQuota * TOKENS_PER_MESSAGE)} + ${tok(d.topupTokens)}` : '-'}
            </Row>
            <Row label={t('aiChat.topups')}>{tok(d.topupTokens)}</Row>
            <Row label={t('aiChat.tokens')}>
              {n(d.inputTokens)} / {n(d.outputTokens)}
            </Row>
            <Row label={t('aiChat.cost')}>
              {d.costEstimateMinor === null ? t('aiChat.noPrice') : formatMoney(d.costEstimateMinor, locale)}
            </Row>
            <Row label={t('aiChat.avgCost')}>
              {d.avgCostPerReplyMinor === null ? '-' : formatMoney(d.avgCostPerReplyMinor, locale)}
            </Row>
            <Row label={t('aiChat.testUsage', { n: d.testMessages })}>
              {d.testCostEstimateMinor === null ? '-' : formatMoney(d.testCostEstimateMinor, locale)}
            </Row>
            <Row label={t('aiChat.platformCost')}>
              {d.platformCostMinor === null ? '-' : formatMoney(d.platformCostMinor, locale)}
              {d.platformBudgetMinor > 0
                ? ` / ${formatMoney(d.platformBudgetMinor, locale)}`
                : ` (${t('aiChat.noBudget')})`}
            </Row>
          </dl>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="outline"
              disabled={!canWrite || topup.isPending}
              onClick={() => setConfirmTopup(true)}
            >
              {t('aiChat.topupAction', price)}
            </Button>
            {d.topupRequested ? <Badge>{t('aiChat.requested')}</Badge> : null}
            {d.pendingTopups > 0 ? (
              <span className="text-xs text-muted-foreground">
                {t('aiChat.pendingTopups', { count: d.pendingTopups })}
              </span>
            ) : null}
          </div>
          <ConfirmDialog
            open={confirmTopup}
            onOpenChange={setConfirmTopup}
            title={t('aiChat.topupConfirmTitle', price)}
            description={t('aiChat.topupConfirmBody', price)}
            confirmLabel={t('aiChat.topupConfirm')}
            pending={topup.isPending}
            onConfirm={() =>
              topup.mutate(undefined, {
                onSuccess: () => {
                  setConfirmTopup(false);
                  toast.success(t('aiChat.topupDone'));
                },
              })
            }
          />
        </>
      ) : null}
      {d.budgetReached ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm font-medium"
        >
          {t('aiChat.budgetReached')}
        </p>
      ) : null}

      {demo ? null : (
        <>
          <section className="grid gap-2" data-testid="ai-knowledge">
            <span className="text-sm font-medium">{t('aiChat.knowledge')}</span>
            <p className="text-xs text-muted-foreground">{t('aiChat.knowledgeHint')}</p>
            <AiKnowledgeTopics topics={topics} onChange={setTopics} disabled={!canWrite} />
            <Button
              variant="outline"
              className="w-fit justify-self-end"
              disabled={!canWrite || patch.isPending || !topicsDirty || !topicsValid(topics)}
              onClick={() =>
                patch.mutate(
                  // the old single text keeps no special id once saved as a topic
                  {
                    knowledgeTopics: topics.map((x) =>
                      x.id === 'legacy' ? { ...x, id: crypto.randomUUID() } : x,
                    ),
                  },
                  { onSuccess: () => toast.success(t('aiChat.saved')) },
                )
              }
            >
              {t('aiChat.knowledgeSave')}
            </Button>
          </section>

          <AiTestChat send={test.mutateAsync} knowledge={topics} savedKnowledge={d.knowledgeTopics} />
        </>
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{children}</dd>
    </div>
  );
}

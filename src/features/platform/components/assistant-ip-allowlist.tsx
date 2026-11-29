import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { QueryState } from '@/components/query-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useErrorMessage } from '@/lib/query';
import { type AssistantIpList, useAssistantIpAllowlist, useSaveAssistantIpAllowlist } from '../assistant-api';
import { ipInList } from '../ip-match';

/** Same limits as the API (`platformAssistantIpBody`). */
const MAX_ENTRIES = 50;
const LABEL_MAX = 60;
const CIDR_PATTERN = /^[0-9a-fA-F:.]+(\/\d{1,3})?$/;

type Row = { cidr: string; label: string; addedBy?: string };

/** A bare address is written as /32 or /128, like the API stores it. */
const normalize = (v: string) => {
  // an IPv4 seen through an IPv6 socket (`::ffff:1.2.3.4`): the list stores the IPv4 form
  const s = v
    .trim()
    .toLowerCase()
    .replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/, '$1');
  return s.includes('/') ? s : `${s}${s.includes(':') ? '/128' : '/32'}`;
};

/** "IP ที่อนุญาต": who may use the assistant. Saving replaces the whole list; empty = no IP limit. Owner-only (the page is). */
export function AssistantIpAllowlist() {
  const { t } = useTranslation('assistant');
  const list = useAssistantIpAllowlist();
  return (
    <Card data-testid="assistant-ip-allowlist">
      <CardHeader>
        <CardTitle className="text-base">{t('ip.title')}</CardTitle>
        <p className="text-sm text-muted-foreground">{t('ip.hint')}</p>
      </CardHeader>
      <CardContent>
        <QueryState query={list}>{(d) => <IpEditor data={d} />}</QueryState>
      </CardContent>
    </Card>
  );
}

function IpEditor({ data }: { data: AssistantIpList }) {
  const { t } = useTranslation('assistant');
  const errorMessage = useErrorMessage();
  const save = useSaveAssistantIpAllowlist();
  const toRows = (d: AssistantIpList): Row[] => d.entries.map((e) => ({ ...e }));
  const [rows, setRows] = useState<Row[]>(() => toRows(data));
  const [cidr, setCidr] = useState('');
  const [label, setLabel] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(data);

  const dirty =
    rows.length !== saved.entries.length ||
    rows.some((r, i) => r.cidr !== saved.entries[i]?.cidr || r.label !== saved.entries[i]?.label);
  const mine = data.yourIp;
  const myLabel = label.trim() || t('ip.myLabel');

  const addReason = (value: string, name: string) =>
    !CIDR_PATTERN.test(value.trim()) || !name.trim()
      ? t('ip.invalid')
      : rows.some((r) => r.cidr === normalize(value))
        ? t('ip.dup')
        : rows.length >= MAX_ENTRIES
          ? t('ip.full', { max: MAX_ENTRIES })
          : false;

  const add = (value: string, name: string) => {
    setRows([...rows, { cidr: normalize(value), label: name.trim() }]);
    setCidr('');
    setLabel('');
  };

  const submit = () =>
    save.mutate(
      { entries: rows.map(({ cidr: c, label: l }) => ({ cidr: c, label: l })) },
      {
        onSuccess: (d) => {
          setSaved(d);
          setRows(toRows(d));
          setError(null);
          setConfirm(false);
          toast.success(t('ip.saved'));
        },
        onError: (e) => {
          setConfirm(false);
          setError(errorMessage(e));
        },
      },
    );

  // a list that leaves this browser out locks the owner out of the chat at once (this page stays open)
  const locksMeOut =
    rows.length > 0 &&
    !ipInList(
      mine,
      rows.map((r) => r.cidr),
    );

  return (
    <div className="grid gap-4">
      {!data.originLocked && (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-800" role="alert">
          {t('ip.weak')}
        </p>
      )}
      <p className="text-sm" data-testid="assistant-ip-yours">
        {t('ip.yours', { ip: mine })}{' '}
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="assistant-ip-add-yours"
          blockedReason={addReason(mine, myLabel)}
          onClick={() => add(mine, myLabel)}
        >
          {t('ip.addYours')}
        </Button>
      </p>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('ip.empty')}</p>
      ) : (
        <ul className="grid gap-2" data-testid="assistant-ip-list">
          {rows.map((r) => (
            <li key={r.cidr} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
              <div className="min-w-0">
                <p className="break-all font-mono text-sm">{r.cidr}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {r.label}
                  {r.addedBy ? ` · ${t('ip.addedBy', { name: r.addedBy })}` : ''}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('ip.remove', { cidr: r.cidr })}
                onClick={() => setRows(rows.filter((o) => o.cidr !== r.cidr))}
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          if (!addReason(cidr, label)) add(cidr, label);
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="assistant-ip-cidr">{t('ip.cidr')}</Label>
          <Input
            id="assistant-ip-cidr"
            data-testid="assistant-ip-cidr"
            value={cidr}
            maxLength={50}
            placeholder="203.0.113.7 / 203.0.113.0/24"
            onChange={(e) => setCidr(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="assistant-ip-label">{t('ip.label')}</Label>
          <Input
            id="assistant-ip-label"
            data-testid="assistant-ip-label"
            value={label}
            maxLength={LABEL_MAX}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          variant="secondary"
          data-testid="assistant-ip-add"
          blockedReason={addReason(cidr, label)}
        >
          {t('ip.add')}
        </Button>
      </form>

      {error ? (
        <p role="alert" className="text-sm text-destructive" data-testid="assistant-ip-error">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={save.isPending}
          blockedReason={!dirty && t('ip.unchanged')}
          data-testid="assistant-ip-save"
          onClick={() => (locksMeOut ? setConfirm(true) : submit())}
        >
          {t('ip.save')}
        </Button>
        {dirty ? (
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => setRows(toRows(saved))}
            >
              {t('ip.reset')}
            </Button>
            <span className="text-sm text-muted-foreground">{t('ip.unsaved')}</span>
          </>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('ip.warnTitle')}
        description={t('ip.warnBody', { ip: mine })}
        confirmLabel={t('ip.warnConfirm')}
        destructive
        pending={save.isPending}
        onConfirm={submit}
      />
    </div>
  );
}

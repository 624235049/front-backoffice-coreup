import type { ProfitShare } from '../api';

export type LedgerRow = {
  key: string;
  date: string;
  name: string;
  note: string | null;
  /** money out is negative */
  amountMinor: number;
  balanceMinor: number;
};

/** Every real movement since the start, oldest first, with the running balance. Demo shops and unpaid costs are left out. */
export function buildLedger(d: Pick<ProfitShare, 'months' | 'cash'>) {
  const moves = d.months.flatMap((m) => [
    ...[...m.incomeLines, ...m.prepaidLines].map((l) => ({
      date: l.date,
      name: l.name,
      note: l.number,
      amountMinor: l.amountMinor,
    })),
    ...[...m.expenseLines, ...m.drawLines]
      .filter((l) => l.paid)
      .map((l) => ({ date: l.date, name: l.name, note: l.note, amountMinor: -l.amountMinor })),
  ]);
  moves.sort((a, b) => a.date.localeCompare(b.date));
  let balanceMinor = 0;
  let inMinor = 0;
  let outMinor = 0;
  const rows: LedgerRow[] = moves.map((m, i) => {
    balanceMinor += m.amountMinor;
    if (m.amountMinor > 0) inMinor += m.amountMinor;
    else outMinor -= m.amountMinor;
    return { ...m, key: `${i}`, balanceMinor };
  });
  const unpaidMinor = d.months
    .flatMap((m) => [...m.expenseLines, ...m.drawLines])
    .reduce((s, l) => s + (l.paid ? 0 : l.amountMinor), 0);
  const realMinor = d.cash ? d.cash.bankMinor + d.cash.stripeMinor : null;
  return {
    rows,
    inMinor,
    outMinor,
    balanceMinor,
    unpaidMinor,
    realMinor,
    /** positive = the books show more than there really is */
    gapMinor: realMinor === null ? null : balanceMinor - realMinor,
  };
}

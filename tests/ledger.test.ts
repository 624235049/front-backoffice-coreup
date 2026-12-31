import { expect, it } from 'vitest';
import { buildLedger } from '../src/features/accounting/lib/ledger';

it('runs the balance by date, leaves out unpaid costs and demo shops, and shows the gap to the real money', () => {
  const line = (date: string, amountMinor: number, paid = true) => ({
    date,
    amountMinor,
    paid,
    name: 'x',
    note: null,
    number: null,
  });
  const month = {
    incomeLines: [line('2026-12-05', 1000)],
    prepaidLines: [line('2026-12-01', 5000)],
    expenseLines: [line('2026-12-03', 700), line('2026-12-04', 90, false)],
    drawLines: [line('2026-12-06', 300)],
    excludedLines: [line('2026-12-02', 9999)],
  };
  const r = buildLedger({
    months: [month],
    cash: { bankMinor: 4000, stripeMinor: 500, asOf: '2026-12-31' },
  } as unknown as Parameters<typeof buildLedger>[0]);
  expect(r.rows.map((x) => x.balanceMinor)).toEqual([5000, 4300, 5300, 5000]);
  expect([r.inMinor, r.outMinor, r.unpaidMinor, r.gapMinor]).toEqual([6000, 1000, 90, 500]);
});

import { describe, expect, it } from 'vitest';
import {
  extrasPayload,
  extrasProblem,
  parseSignedBaht,
} from '@/features/platform/components/plan-extras-editor';
import { readRecipients } from '@/features/platform/components/recipients-input';

describe('recipients of a bill mail', () => {
  it('takes up to 3 valid addresses, lower-cased, without duplicates', () => {
    expect(readRecipients('A@x.com, b@y.com; a@x.com').list).toEqual(['a@x.com', 'b@y.com']);
    expect(readRecipients('a@x.com').problem).toBeNull();
  });
  it('says what is wrong: nothing typed, a bad address, more than 3', () => {
    expect(readRecipients('  ').problem).toBe('empty');
    expect(readRecipients('a@x.com, nope').problem).toBe('invalid');
    expect(readRecipients('nope').invalid).toEqual(['nope']);
    expect(readRecipients('a@x.com b@x.com c@x.com d@x.com').problem).toBe('tooMany');
  });
});

describe('extra lines of a package invoice', () => {
  it('reads prices with commas, 0 and discounts with a minus sign', () => {
    expect(parseSignedBaht('1,500')).toBe(150_000);
    expect(parseSignedBaht('0')).toBe(0);
    expect(parseSignedBaht('-500')).toBe(-50_000);
    expect(parseSignedBaht('abc')).toBeNull();
  });
  it('turns the rows into API lines and ignores an untouched empty row', () => {
    const rows = [
      { description: 'ค่าตั้งระบบ', price: '1500', free: false },
      { description: 'ค่าติดตั้งระบบ', price: '990', free: true },
      { description: '', price: '', free: false },
    ];
    expect(extrasPayload(rows)).toEqual([
      { description: 'ค่าตั้งระบบ', unitMinor: 150_000, free: undefined },
      { description: 'ค่าติดตั้งระบบ', unitMinor: 99_000, free: true },
    ]);
    expect(extrasProblem(rows)).toBe(false);
  });
  it('a line needs a name and a number; a free line needs its normal price above 0', () => {
    expect(extrasProblem([{ description: '', price: '100', free: false }])).toBe(true);
    expect(extrasProblem([{ description: 'x', price: 'abc', free: false }])).toBe(true);
    expect(extrasProblem([{ description: 'x', price: '0', free: true }])).toBe(true);
    expect(extrasProblem([{ description: 'x', price: '0', free: false }])).toBe(false);
  });
});

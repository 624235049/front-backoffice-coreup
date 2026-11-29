import { describe, expect, it } from 'vitest';
import { ipInList } from '@/features/platform/ip-match';

describe('ipInList', () => {
  it('matches IPv4 addresses and CIDRs', () => {
    expect(ipInList('203.0.113.7', ['203.0.113.7'])).toBe(true);
    expect(ipInList('203.0.113.7', ['203.0.113.7/32'])).toBe(true);
    expect(ipInList('203.0.113.8', ['203.0.113.7/32'])).toBe(false);
    expect(ipInList('10.1.2.3', ['192.168.0.0/16', '10.1.2.0/24'])).toBe(true);
    expect(ipInList('10.1.3.3', ['10.1.2.0/24'])).toBe(false);
  });

  it('matches IPv6, shortened or not, and IPv4-mapped visitors', () => {
    expect(ipInList('2001:db8::5', ['2001:db8::/32'])).toBe(true);
    expect(ipInList('2001:0db8:0:0:0:0:0:5', ['2001:db8::/32'])).toBe(true);
    expect(ipInList('2001:db9::5', ['2001:db8::/32'])).toBe(false);
    expect(ipInList('::ffff:10.1.2.3', ['10.1.2.0/24'])).toBe(true);
    expect(ipInList('1.2.3.4', ['2001:db8::/32'])).toBe(false);
  });

  it('never matches junk', () => {
    expect(ipInList('unknown', ['0.0.0.0/0'])).toBe(false);
    expect(ipInList('1.2.3.4', ['x', '1.2.3.4/33', '1.2.3.4/8/8', '::1::2'])).toBe(false);
  });
});

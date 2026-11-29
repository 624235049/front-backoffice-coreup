type Parsed = { v: 4 | 6; n: bigint };

/** An IPv4 or IPv6 address as a number; null when it is neither. */
function parseIp(ip: string): Parsed | null {
  const m4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (m4) {
    const o = m4.slice(1).map(Number);
    return o.some((x) => x > 255) ? null : { v: 4, n: o.reduce((a, x) => (a << 8n) | BigInt(x), 0n) };
  }
  // how a dual-stack server reports an IPv4 visitor
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return parseIp(mapped[1] as string);
  if (!/^[0-9a-f:]+$/i.test(ip)) return null;
  const halves = ip.split('::');
  if (halves.length > 2) return null;
  const groups = (s: string | undefined) => (s ? s.split(':') : []);
  const head = groups(halves[0]);
  const tail = groups(halves[1]);
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...tail];
  if (!all.every((g) => /^[0-9a-f]{1,4}$/i.test(g))) return null;
  return { v: 6, n: all.reduce((a, g) => (a << 16n) | BigInt(Number.parseInt(g, 16)), 0n) };
}

/** Whether `ip` lies in any entry (address or CIDR). The API checks the same way; this only warns before a save that would lock the caller out. */
export function ipInList(ip: string, entries: readonly string[]): boolean {
  const addr = parseIp(ip.trim());
  if (!addr) return false;
  const bits = addr.v === 4 ? 32 : 128;
  return entries.some((entry) => {
    const [a, p, extra] = entry.trim().split('/');
    const net = parseIp(a ?? '');
    const prefix = p === undefined ? bits : /^\d{1,3}$/.test(p) ? Number(p) : -1;
    if (!net || net.v !== addr.v || extra !== undefined || prefix < 0 || prefix > bits) return false;
    const shift = BigInt(bits - prefix);
    return addr.n >> shift === net.n >> shift;
  });
}

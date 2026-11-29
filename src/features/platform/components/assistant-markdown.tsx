import type { ReactNode } from 'react';

/**
 * Minimal markdown for the assistant's answers: headings, `-`/`1.` lists, `|` tables, **bold** and `code`.
 * Built as React nodes (never HTML strings) so model output cannot inject markup.
 * shortcut: no nested lists, links or italics; swap in a real markdown library if answers start needing them.
 */
type Block =
  | { kind: 'p'; lines: string[] }
  | { kind: 'h'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());

const startsBlock = (l: string, next: string | undefined) =>
  l.trim() === '' ||
  HEADING.test(l) ||
  BULLET.test(l) ||
  NUMBERED.test(l) ||
  (TABLE_ROW.test(l) && next !== undefined && TABLE_RULE.test(next));

function parse(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] as string;
    const heading = HEADING.exec(line);
    if (line.trim() === '') {
      i++;
    } else if (heading) {
      blocks.push({ kind: 'h', text: heading[1] as string });
      i++;
    } else if (TABLE_ROW.test(line) && TABLE_RULE.test(lines[i + 1] ?? '')) {
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i] as string)) rows.push(cells(lines[i++] as string));
      blocks.push({ kind: 'table', head: cells(line), rows });
    } else if (BULLET.test(line) || NUMBERED.test(line)) {
      const ordered = NUMBERED.test(line);
      const re = ordered ? NUMBERED : BULLET;
      const items: string[] = [];
      for (let m = re.exec(lines[i] ?? ''); m; m = re.exec(lines[i] ?? '')) {
        items.push(m[1] as string);
        i++;
      }
      blocks.push({ kind: 'list', ordered, items });
    } else {
      const para: string[] = [];
      while (i < lines.length && (para.length === 0 || !startsBlock(lines[i] as string, lines[i + 1]))) {
        para.push(lines[i++] as string);
      }
      blocks.push({ kind: 'p', lines: para });
    }
  }
  return blocks;
}

function Inline({ text }: { text: string }): ReactNode {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      // biome-ignore lint/suspicious/noArrayIndexKey: static split of one string, never reordered
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2)
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: static split of one string, never reordered
        <code key={i} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {part.slice(1, -1)}
        </code>
      );
    return part;
  });
}

export function AssistantMarkdown({ text }: { text: string }) {
  return (
    <div className="grid gap-2 break-words text-sm">
      {parse(text).map((b, i) => {
        const key = i;
        if (b.kind === 'h')
          return (
            <h3 key={key} className="mt-1 text-sm font-semibold text-navy-900">
              <Inline text={b.text} />
            </h3>
          );
        if (b.kind === 'list') {
          const List = b.ordered ? 'ol' : 'ul';
          return (
            <List key={key} className={`grid gap-1 pl-5 ${b.ordered ? 'list-decimal' : 'list-disc'}`}>
              {b.items.map((it, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static list items
                <li key={j}>
                  <Inline text={it} />
                </li>
              ))}
            </List>
          );
        }
        if (b.kind === 'table')
          return (
            <div key={key} className="overflow-x-auto rounded-md border">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-muted">
                  <tr>
                    {b.head.map((c, j) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: static header cells
                      <th key={j} className="border-b px-2 py-1.5 text-left font-medium">
                        <Inline text={c} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, j) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: static rows
                    <tr key={j} className="border-b last:border-0">
                      {r.map((c, k) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: static cells
                        <td key={k} className="px-2 py-1.5 align-top">
                          <Inline text={c} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        return (
          <p key={key} className="whitespace-pre-wrap">
            <Inline text={b.lines.join('\n')} />
          </p>
        );
      })}
    </div>
  );
}

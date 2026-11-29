import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AssistantMarkdown } from '@/features/platform/components/assistant-markdown';

afterEach(cleanup);

describe('AssistantMarkdown', () => {
  it('renders headings, bold, lists and a table; never raw HTML', () => {
    const { container } = render(
      <AssistantMarkdown
        text={[
          '## สรุป',
          'บิล **3 ใบ** ค้างจ่าย <script>x</script>',
          '',
          '- ข้อหนึ่ง',
          '- ข้อสอง',
          '',
          '1. ก่อน',
          '2. หลัง',
          '',
          '| บิล | ยอด |',
          '|---|---|',
          '| A1 | 100 |',
          '| A2 | 200 |',
        ].join('\n')}
      />,
    );
    expect(screen.getByRole('heading', { name: 'สรุป' })).toBeTruthy();
    expect(screen.getByText('3 ใบ').tagName).toBe('STRONG');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelectorAll('ul > li')).toHaveLength(2);
    expect(container.querySelectorAll('ol > li')).toHaveLength(2);
    const table = screen.getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((c) => c.textContent),
    ).toEqual(['บิล', 'ยอด']);
    expect(within(table).getAllByRole('row')).toHaveLength(3);
  });
});

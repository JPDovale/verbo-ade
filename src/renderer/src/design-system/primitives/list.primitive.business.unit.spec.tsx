import { render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { List } from './list.primitive';

describe('List', () => {
  test('[LIST-BUS-U01] is a discreet list, one item per line', () => {
    const { container } = render(
      <List>
        <li>um</li>
        <li>dois</li>
      </List>,
    );
    expect(container.innerHTML).toBe(
      '<ul class="flex flex-col gap-0.5 px-2 py-1 font-mono text-xs text-faint"><li>um</li><li>dois</li></ul>',
    );
    expect(within(container).getAllByRole('listitem')).toHaveLength(2);
  });
});

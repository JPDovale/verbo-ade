import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ListItem } from './list-item.primitive';

describe('ListItem', () => {
  test('[LITEM-BUS-U01] is an item separated from the next one by a border, except the last', () => {
    const { container } = render(
      <ul>
        <ListItem>Node v24</ListItem>
      </ul>,
    );
    expect(container.innerHTML).toBe(
      '<ul><li class="border-r border-border px-5 text-sm leading-none opacity-80 last:border-none">Node v24</li></ul>',
    );
  });
});

import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { NavTree } from './nav-tree.primitive';

describe('NavTree', () => {
  test('[NAVTRE-BUS-U01] the children hang under the item, indented and held by a guide line', () => {
    const { container } = render(
      <NavTree>
        <span>um</span>
        <span>dois</span>
      </NavTree>,
    );
    const tree = container.firstElementChild;
    expect(tree?.textContent).toBe('umdois');
    expect(tree?.getAttribute('class')).toBe(
      'ml-7 flex min-w-0 flex-col gap-0.5 border-l border-line pl-1.5',
    );
  });
});

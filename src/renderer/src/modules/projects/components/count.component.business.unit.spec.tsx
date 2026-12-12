import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Icon } from '../../../design-system/primitives/icon.primitive';
import { CountComponent } from './count.component';

describe('CountComponent', () => {
  test('[COUNT-BUS-U01] the number sits beside the mark of what it counts, in equal-width digits', () => {
    const { container } = render(
      <CountComponent mark={<Icon name="queued" size="tiny" />} value="12" />,
    );
    const count = container.firstElementChild;
    expect(count?.textContent).toBe('12');
    expect(count?.firstElementChild?.getAttribute('data-icon')).toBe('queued');
    expect(count?.lastElementChild?.getAttribute('class')).toBe(
      'min-w-0 truncate text-xs text-faint tabular-nums',
    );
  });

  test('[COUNT-BUS-U02] given the widest it can be, the number keeps that width right after its mark: 3 and 12 hold the same two digits, hidden, with the room left after them', () => {
    const three = render(
      <CountComponent mark={<Icon name="queued" size="tiny" />} value="3" widest="99" />,
    );
    const twelve = render(
      <CountComponent mark={<Icon name="queued" size="tiny" />} value="12" widest="99" />,
    );
    expect(three.container.firstElementChild?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>3</span>',
    );
    expect(twelve.container.firstElementChild?.lastElementChild?.outerHTML).toBe(
      '<span class="inline-block shrink-0 text-left whitespace-nowrap text-xs text-faint tabular-nums"><span aria-hidden="true" class="invisible block h-0 overflow-hidden">99</span>12</span>',
    );
  });
});

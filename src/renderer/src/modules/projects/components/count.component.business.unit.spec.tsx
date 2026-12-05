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
});

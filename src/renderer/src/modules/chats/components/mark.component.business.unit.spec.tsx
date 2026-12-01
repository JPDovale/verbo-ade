import { render } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { MarkComponent } from './mark.component';

describe('MarkComponent', () => {
  test('[MARK0-BUS-U01] each state has its sign, and a finished and seen conversation has none', () => {
    document.documentElement.lang = 'en';
    const working = render(<MarkComponent status="working" />).container;
    const unread = render(<MarkComponent status="unread" />).container;
    expect(working.firstElementChild?.getAttribute('aria-label')).toBe('Working');
    expect(unread.firstElementChild?.getAttribute('aria-label')).toBe('Finished, unread');
    expect(render(<MarkComponent status="read" />).container.innerHTML).toBe('');
  });
});

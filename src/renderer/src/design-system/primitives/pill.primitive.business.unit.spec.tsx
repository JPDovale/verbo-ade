import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Pill } from './pill.primitive';

describe('Pill', () => {
  test('[PILL-BUS-U01] a filter named with how many it shows, pressed when chosen, and pressing it chooses it', () => {
    const pressed: string[] = [];
    const { container, unmount } = render(
      <Pill count="3" label="Falharam" onPress={() => pressed.push('falharam')} pressed />,
    );
    const pill = within(container).getByRole('button', { name: 'Falharam 3' });
    expect(pill.getAttribute('aria-pressed')).toBe('true');
    expect(pill.textContent).toBe('Falharam3');
    fireEvent.click(pill);
    expect(pressed).toStrictEqual(['falharam']);
    unmount();
  });

  test('[PILL-BUS-U02] without a count it is named by the label alone, and not pressed when not chosen', () => {
    const { container, unmount } = render(
      <Pill label="Todas" onPress={() => {}} pressed={false} />,
    );
    const pill = within(container).getByRole('button', { name: 'Todas' });
    expect(pill.getAttribute('aria-pressed')).toBe('false');
    unmount();
  });
});

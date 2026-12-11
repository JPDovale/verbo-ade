import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FocusModeComponent } from './focus-mode.component';

/** A linha do modo foco, com o que este aparelho guarda. */
function shown() {
  const { container } = render(<FocusModeComponent />);
  return within(container);
}

describe('FocusModeComponent', () => {
  test('[FOCUSM-BUS-U01] shows the title and the explanation of the catalog, and the switch off with nothing kept', () => {
    localStorage.clear();
    const view = shown();
    expect(view.getByText('Focus mode').tagName).toBe('SPAN');
    expect(
      view.getByText(
        'One chat at a time fills the whole area, without splitting the screen; switch from the sidebar or the tabs.',
      ).tagName,
    ).toBe('SPAN');
    expect(view.getByRole('switch', { name: 'Focus mode' }).getAttribute('aria-checked')).toBe(
      'false',
    );
  });

  test('[FOCUSM-BUS-U02] the switch follows what is kept on this device', () => {
    localStorage.clear();
    localStorage.setItem('verbo-ade.focus-mode', 'on');
    expect(shown().getByRole('switch', { name: 'Focus mode' }).getAttribute('aria-checked')).toBe(
      'true',
    );
  });

  test('[FOCUSM-BUS-U03] pressing turns it on and, again, off, and the choice is kept', () => {
    localStorage.clear();
    const view = shown();
    const toggle = view.getByRole('switch', { name: 'Focus mode' });
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('on');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(localStorage.getItem('verbo-ade.focus-mode')).toBe('off');
  });
});

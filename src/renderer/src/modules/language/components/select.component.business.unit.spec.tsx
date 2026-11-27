import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Language } from '../../../../../shared/schemas/settings.schema';
import { SelectComponent } from './select.component';

/** As opções abertas como quem usa o app as vê: o nome e se está marcada. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((button) => ({
    name: button.textContent,
    pressed: button.getAttribute('aria-pressed'),
  }));
}

describe('SelectComponent', () => {
  test('[LASELC-BUS-U01] is a setting row with the language in use, opening English and Português', () => {
    document.documentElement.lang = 'en';
    const { container } = render(<SelectComponent language="en" onChoose={() => {}} />);
    expect(container.firstElementChild?.textContent).toBe(
      'LanguageThe language of the interface.English',
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Language' }));
    expect(optionsOf(container)).toStrictEqual([
      { name: 'English', pressed: 'true' },
      { name: 'Português', pressed: 'false' },
    ]);
  });

  test('[LASELC-BUS-U02] choosing a language hands it to onChoose', () => {
    document.documentElement.lang = 'en';
    const chosen: Language[] = [];
    const { container } = render(
      <SelectComponent language="en" onChoose={(language) => chosen.push(language)} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Language' }));
    fireEvent.click(view.getByRole('button', { name: 'Português' }));
    fireEvent.click(view.getByRole('button', { name: 'Language' }));
    fireEvent.click(view.getByRole('button', { name: 'English' }));
    expect(chosen).toStrictEqual(['pt', 'en']);
  });

  test('[LASELC-BUS-U03] in Portuguese, the row speaks Portuguese and Português is the one marked', async () => {
    document.documentElement.lang = 'pt';
    const { container } = render(<SelectComponent language="pt" onChoose={() => {}} />);
    await waitFor(() =>
      expect(container.firstElementChild?.textContent).toBe(
        'IdiomaO idioma da interface.Português',
      ),
    );
    fireEvent.click(within(container).getByRole('button', { name: 'Idioma' }));
    expect(optionsOf(container)).toStrictEqual([
      { name: 'English', pressed: 'false' },
      { name: 'Português', pressed: 'true' },
    ]);
  });
});

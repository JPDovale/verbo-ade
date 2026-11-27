import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ThemesComponent } from './themes.component';

/** As opções abertas como quem usa o app as vê: o tema que pintam, o nome e se estão marcadas. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((button) => ({
    theme: button.querySelector('[data-theme]')?.getAttribute('data-theme'),
    name: button.textContent,
    pressed: button.getAttribute('aria-pressed'),
  }));
}

/** Os temas: os do Verbo ADE primeiro (o escuro é o padrão), depois dos escuros aos claros. */
const THEMES = [
  { theme: 'verbo-dark', name: 'Verbo Dark' },
  { theme: 'verbo-light', name: 'Verbo Light' },
  { theme: 'tomorrow-night', name: 'Tomorrow Night' },
  { theme: 'github-dark', name: 'GitHub Dark' },
  { theme: 'dark-modern', name: 'Dark Modern' },
  { theme: 'one-dark', name: 'One Dark' },
  { theme: 'dracula', name: 'Dracula' },
  { theme: 'monokai', name: 'Monokai' },
  { theme: 'solarized-dark', name: 'Solarized Dark' },
  { theme: 'nord', name: 'Nord' },
  { theme: 'gruvbox-dark', name: 'Gruvbox Dark' },
  { theme: 'tokyo-night', name: 'Tokyo Night' },
  { theme: 'catppuccin-mocha', name: 'Catppuccin Mocha' },
  { theme: 'rose-pine', name: 'Rosé Pine' },
  { theme: 'kanagawa', name: 'Kanagawa' },
  { theme: 'everforest', name: 'Everforest' },
  { theme: 'night-owl', name: 'Night Owl' },
  { theme: 'palenight', name: 'Palenight' },
  { theme: 'ayu-dark', name: 'Ayu Dark' },
  { theme: 'cobalt2', name: 'Cobalt2' },
  { theme: 'synthwave', name: "Synthwave '84" },
  { theme: 'horizon', name: 'Horizon' },
  { theme: 'github-light', name: 'GitHub Light' },
  { theme: 'light-modern', name: 'Light Modern' },
  { theme: 'solarized-light', name: 'Solarized Light' },
  { theme: 'gruvbox-light', name: 'Gruvbox Light' },
  { theme: 'catppuccin-latte', name: 'Catppuccin Latte' },
  { theme: 'ayu-light', name: 'Ayu Light' },
] as const;

describe('ThemesComponent', () => {
  test('[APTHMC-BUS-U01] is a setting row with the label and, closed, the dropdown showing the theme in use', () => {
    const { container } = render(<ThemesComponent onChoose={() => {}} theme="nord" />);
    expect(container.firstElementChild?.className).toBe(
      'flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5',
    );
    expect(container.firstElementChild?.textContent).toBe('ThemeThe colours of the whole app.Nord');
    const trigger = within(container).getByRole('button', { name: 'Theme' });
    expect(trigger.querySelector('[data-theme]')?.getAttribute('data-theme')).toBe('nord');
    expect(optionsOf(container)).toStrictEqual([]);
  });

  test('[APTHMC-BUS-U02] choosing a theme in the open list hands it to onChoose', () => {
    const chosen: string[] = [];
    const { container } = render(
      <ThemesComponent onChoose={(theme) => chosen.push(theme)} theme="tomorrow-night" />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    fireEvent.click(view.getByText('Ayu Light'));
    fireEvent.click(view.getByRole('button', { name: 'Theme' }));
    fireEvent.click(view.getByText("Synthwave '84"));
    expect(chosen).toStrictEqual(['ayu-light', 'synthwave']);
  });

  test('[APTHMC-BUS-U03] the open list has a swatch per theme, the Verbo ADE ones first and then from the dark to the light ones, marking the one in use', () => {
    const { container } = render(<ThemesComponent onChoose={() => {}} theme="nord" />);
    fireEvent.click(within(container).getByRole('button', { name: 'Theme' }));
    expect(optionsOf(container)).toStrictEqual(
      THEMES.map((item) => ({ ...item, pressed: String(item.theme === 'nord') })),
    );
  });

  test('[APTHMC-BUS-U04] an unknown theme shows Verbo Dark, the default', () => {
    const { container } = render(<ThemesComponent onChoose={() => {}} theme="sumiu" />);
    const trigger = within(container).getByRole('button', { name: 'Theme' });
    expect(trigger.textContent).toBe('Verbo Dark');
  });
});

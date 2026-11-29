import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { FontsComponent } from './fonts.component';

/** As opções abertas como quem usa o app as vê: o nome e se está marcada. */
function optionsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button[aria-pressed]')).map((button) => ({
    name: button.textContent,
    pressed: button.getAttribute('aria-pressed'),
  }));
}

/** O sistema com estas fontes instaladas. */
function installed(...families: string[]): void {
  window.queryLocalFonts = () => Promise.resolve(families.map((family) => ({ family })));
}

describe('FontsComponent', () => {
  test('[APFONC-BUS-U01] is a setting row that, with no font chosen, shows Geist, the default, and opens it and the installed fonts', async () => {
    installed('Fira Sans', 'Cantarell');
    const { container } = render(<FontsComponent font={undefined} onChoose={() => {}} />);
    const view = within(container);
    expect(container.firstElementChild?.textContent).toBe(
      'FontThe typeface of the whole app, from the ones installed.Geist (default)',
    );
    fireEvent.click(view.getByRole('button', { name: 'Font' }));
    await waitFor(() =>
      expect(optionsOf(container)).toStrictEqual([
        { name: 'Geist (default)', pressed: 'true' },
        { name: 'Cantarell', pressed: 'false' },
        { name: 'Fira Sans', pressed: 'false' },
      ]),
    );
  });

  test('[APFONC-BUS-U02] the chosen font shows its name and is the one marked', async () => {
    installed('Fira Sans', 'Cantarell');
    const { container } = render(<FontsComponent font="Fira Sans" onChoose={() => {}} />);
    const trigger = within(container).getByRole('button', { name: 'Font' });
    expect(trigger.textContent).toBe('Fira Sans');
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(optionsOf(container)).toStrictEqual([
        { name: 'Geist (default)', pressed: 'false' },
        { name: 'Cantarell', pressed: 'false' },
        { name: 'Fira Sans', pressed: 'true' },
      ]),
    );
  });

  test('[APFONC-BUS-U03] choosing a family hands it to onChoose, and choosing the default hands null', async () => {
    installed('Cantarell');
    const chosen: (string | null)[] = [];
    const { container } = render(
      <FontsComponent font="Cantarell" onChoose={(font) => chosen.push(font)} />,
    );
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Font' }));
    fireEvent.click(await view.findByRole('button', { name: 'Geist (default)' }));
    fireEvent.click(view.getByRole('button', { name: 'Font' }));
    fireEvent.click(view.getByRole('button', { name: 'Cantarell' }));
    expect(chosen).toStrictEqual([null, 'Cantarell']);
  });
});

import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { CommandQueue } from '../../../../../shared/schemas/command.schema';
import { SettingsComponent } from './settings.component';

/** Quem grava: anota cada fila e responde `answer`. */
function saving(answer: string | null): {
  saved: CommandQueue[];
  onSave: (queue: CommandQueue) => Promise<string | null>;
} {
  const saved: CommandQueue[] = [];
  return {
    saved,
    onSave: (queue) => {
      saved.push(queue);
      return Promise.resolve(answer);
    },
  };
}

describe('SettingsComponent', () => {
  test('[CMSETC-BUS-U01] picks how many run together side by side, takes a pattern away, adds one with Enter (no blanks, no repeats) and saves them', async () => {
    document.documentElement.lang = 'en';
    const host = saving(null);
    const { container, unmount } = render(
      <SettingsComponent
        onSave={host.onSave}
        queue={{ concurrency: 1, queued: ['vitest', 'jest'] }}
      />,
    );
    const view = within(container);
    const together = within(view.getByRole('group', { name: 'Running together' }));
    expect(
      together.getAllByRole('button').map((button) => button.getAttribute('aria-pressed')),
    ).toStrictEqual(['true', 'false', 'false', 'false']);
    fireEvent.click(together.getByRole('button', { name: '2' }));
    fireEvent.click(view.getByRole('button', { name: 'Remove jest' }));
    const fresh = view.getByRole('textbox', { name: 'New pattern (Enter adds it)' });
    fireEvent.change(fresh, { target: { value: '  pnpm test*  ' } });
    fireEvent.keyDown(fresh, { key: 'Enter' });
    fireEvent.change(fresh, { target: { value: 'vitest' } });
    fireEvent.keyDown(fresh, { key: 'Enter' });
    fireEvent.keyDown(fresh, { key: 'Enter' });
    expect(view.getByText('pnpm test*').tagName).toBe('SPAN');
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    expect(await view.findByText('Saved. It holds from the next command on.')).toBeInstanceOf(
      HTMLElement,
    );
    expect(host.saved).toStrictEqual([{ concurrency: 2, queued: ['vitest', 'pnpm test*'] }]);
    unmount();
  });

  test('[CMSETC-BUS-U02] a concurrency of the file past the usual ones is a choice too; a save that fails shows why', async () => {
    document.documentElement.lang = 'en';
    const host = saving('disk full');
    const { container, unmount } = render(
      <SettingsComponent onSave={host.onSave} queue={{ concurrency: 8, queued: [] }} />,
    );
    const view = within(container);
    expect(
      within(view.getByRole('group', { name: 'Running together' }))
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toStrictEqual(['1', '2', '3', '4', '8']);
    fireEvent.click(view.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(view.getByText('disk full').textContent).toBe('disk full'));
    expect(host.saved).toStrictEqual([{ concurrency: 8, queued: [] }]);
    unmount();
  });
});

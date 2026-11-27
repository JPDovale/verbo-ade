import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { Dialog } from './dialog.primitive';

describe('Dialog', () => {
  test('[DIALOG-BUS-U01] is an open modal dialog, named by the label, in a box over a darkened background that is a button named by closeLabel, out of the tab order', () => {
    const { container } = render(
      <Dialog closeLabel="Fechar" label="Conectar Codex" onClose={() => {}}>
        <span>conteúdo</span>
      </Dialog>,
    );
    expect(container.innerHTML).toBe(
      '<div class="fixed inset-0 z-10 flex items-center justify-center"><button aria-label="Fechar" class="absolute inset-0 cursor-default bg-chrome opacity-80" tabindex="-1" type="button"></button><dialog aria-label="Conectar Codex" aria-modal="true" class="relative m-0 flex w-80 flex-col gap-4 rounded-xl border border-line-strong bg-canvas p-4 text-text" open=""><span>conteúdo</span></dialog></div>',
    );
  });

  test('[DIALOG-BUS-U02] closes on a click on the background, but not on the box', () => {
    const closed: string[] = [];
    const { container } = render(
      <Dialog closeLabel="Fechar" label="Conectar" onClose={() => closed.push('close')}>
        <span>conteúdo</span>
      </Dialog>,
    );
    const dialog = within(container).getByRole('dialog');
    fireEvent.click(dialog);
    expect(closed).toStrictEqual([]);
    fireEvent.click(within(container).getByRole('button', { name: 'Fechar' }));
    expect(closed).toStrictEqual(['close']);
  });

  test('[DIALOG-BUS-U03] closes on Esc, and not on other keys', () => {
    const closed: string[] = [];
    const { container } = render(
      <Dialog closeLabel="Fechar" label="Conectar" onClose={() => closed.push('close')}>
        <span>conteúdo</span>
      </Dialog>,
    );
    const dialog = within(container).getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(closed).toStrictEqual([]);
    fireEvent.keyDown(within(dialog).getByText('conteúdo'), { key: 'Escape' });
    expect(closed).toStrictEqual(['close']);
  });
});

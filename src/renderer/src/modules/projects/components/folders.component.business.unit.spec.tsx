import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Folders } from '../hooks/use-folders.hook';
import { FoldersComponent } from './folders.component';

const API = { remote: 'git@github.com:ana/api.git', name: 'api', path: '/home/ana/api' };
const WEB = { remote: 'git@github.com:ana/web.git', name: 'web', path: null };

/** As pastas dadas, anotando o que se pediu e respondendo com o erro dado. */
function foldersOf(asked: string[], error?: { code: string; message: string }): Folders {
  return {
    state: { status: 'ready', folders: [API, WEB] },
    here: ['/home/ana/api'],
    attach: (title) => {
      asked.push(`attach:${title}`);
      return Promise.resolve(error);
    },
    detach: (remote) => {
      asked.push(`detach:${remote}`);
      return Promise.resolve(error);
    },
  };
}

describe('FoldersComponent', () => {
  test('[PJFLDC-BUS-U01] each folder says where it is here, or that it is not found with the button to point to it; each one leaves the context by its own button', () => {
    document.documentElement.lang = 'pt';
    const asked: string[] = [];
    const { container } = render(<FoldersComponent folders={foldersOf(asked)} />);
    const view = within(container);
    expect(view.getByText('/home/ana/api').className).toBe('min-w-0 truncate text-xs text-faint');
    expect(view.getByText('Não encontrada nesta máquina').className).toBe(
      'min-w-0 truncate text-xs text-danger',
    );
    fireEvent.click(view.getByRole('button', { name: 'Indicar onde está' }));
    fireEvent.click(view.getByRole('button', { name: 'Tirar web do contexto' }));
    fireEvent.click(view.getByRole('button', { name: 'Adicionar pasta' }));
    expect(asked).toStrictEqual([
      'attach:Indicar onde está',
      'detach:git@github.com:ana/web.git',
      'attach:Adicionar pasta',
    ]);
    document.documentElement.lang = 'en';
  });

  test('[PJFLDC-BUS-U02] a refusal shows its reason under the list', async () => {
    document.documentElement.lang = 'en';
    const refused = { code: 'no-origin', message: 'O repositório não tem origin.' };
    const { container } = render(<FoldersComponent folders={foldersOf([], refused)} />);
    const view = within(container);
    fireEvent.click(view.getByRole('button', { name: 'Add folder' }));
    expect((await view.findByText('O repositório não tem origin.')).className).toBe(
      'text-xs text-danger',
    );
  });
});

import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Folders } from '../hooks/use-folders.hook';
import { FoldersComponent } from './folders.component';

const API = { remote: 'git@github.com:ana/api.git', name: 'api', path: '/home/ana/api' };
const WEB = { remote: 'git@github.com:ana/web.git', name: 'web', path: null };

/** As pastas dadas, anotando o que se pediu e respondendo com o erro dado. */
function foldersOf(
  asked: string[],
  error?: { code: string; message: string },
  primary: typeof API | null = null,
  listed: readonly (typeof API | typeof WEB)[] = [API, WEB],
): Folders {
  return {
    state: { status: 'ready', folders: listed, primary },
    here: [{ name: 'api', path: '/home/ana/api' }],
    attach: (title) => {
      asked.push(`attach:${title}`);
      return Promise.resolve(error);
    },
    detach: (remote) => {
      asked.push(`detach:${remote}`);
      return Promise.resolve(error);
    },
    promote: (folder) => {
      asked.push(`promote:${folder}`);
      return Promise.resolve(error);
    },
    openPrimary: () => {
      asked.push('openPrimary');
      return Promise.resolve(error);
    },
  };
}

describe('FoldersComponent', () => {
  test('[PJFLDC-BUS-U01] each folder says where it is here, or that it is not found with the button to point to it; each one leaves the context by its own button, after the confirmation on its own line', () => {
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
    expect(asked).toStrictEqual(['attach:Indicar onde está']);
    expect(
      view.getByText(
        'web sai da lista de pastas do contexto (para todos, depois do commit). Os arquivos e as conversas dela ficam onde estão.',
      ).className,
    ).toBe('text-xs text-muted');
    fireEvent.click(view.getByRole('button', { name: 'Tirar' }));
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

  test('[PJFLDC-BUS-U03] a folder found here becomes the primary only after the confirmation on its own line, which says what moves; cancelling asks nothing', () => {
    document.documentElement.lang = 'pt';
    const asked: string[] = [];
    const { container } = render(<FoldersComponent folders={foldersOf(asked)} />);
    const view = within(container);
    expect(view.getAllByRole('button', { name: 'Tornar principal' }).length).toBe(1);
    fireEvent.click(view.getByRole('button', { name: 'Tornar principal' }));
    expect(
      view.getByText(
        'Os agentes, as salas, os gatilhos e as pessoas vão para api, que passa a ser o repositório principal do contexto. Os gatilhos chegam desligados para todos: cada pessoa liga de novo os que quiser. Os dois repositórios ficam com mudanças para commitar.',
      ).className,
    ).toBe('text-xs text-muted');
    fireEvent.click(view.getByRole('button', { name: 'Cancelar' }));
    expect(view.queryByRole('button', { name: 'Cancelar' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Tornar principal' }));
    fireEvent.click(view.getByRole('button', { name: 'Tornar principal' }));
    expect(asked).toStrictEqual(['promote:/home/ana/api']);
    document.documentElement.lang = 'en';
  });

  test('[PJFLDC-BUS-U04] a repository that is a folder of another context shows only its primary, with the button to open it', () => {
    document.documentElement.lang = 'en';
    const asked: string[] = [];
    const shop = { remote: 'git@github.com:ana/loja.git', name: 'loja', path: '/home/ana/loja' };
    const { container } = render(
      <FoldersComponent folders={foldersOf(asked, undefined, shop, [])} />,
    );
    const view = within(container);
    expect(
      view.getByText(
        'This repository is a folder of the loja context: the agents, rooms and the folder list live there.',
      ).className,
    ).toBe('text-xs text-muted');
    expect(view.queryByRole('button', { name: 'Add folder' })).toBe(null);
    fireEvent.click(view.getByRole('button', { name: 'Open the primary' }));
    expect(asked).toStrictEqual(['openPrimary']);
  });
});

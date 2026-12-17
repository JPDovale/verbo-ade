import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Browsed } from '../../../../../shared/schemas/remote.schema';
import { PickerComponent } from './picker.component';

const home: Browsed = {
  path: '/home/ana',
  parent: '/home',
  folders: [
    { name: 'loja', path: '/home/ana/loja', repository: true },
    { name: 'notas', path: '/home/ana/notas', repository: false },
  ],
  truncated: false,
};
const shop: Browsed = {
  path: '/home/ana/loja',
  parent: '/home/ana',
  folders: [],
  truncated: false,
};
const root: Browsed = { path: '/', parent: null, folders: [], truncated: false };

/** A ponte de verdade: cada pasta pedida responde o que a tabela diz, e os caminhos pedidos ficam anotados. */
function mainAnswering(folders: Record<string, unknown>): string[] {
  document.documentElement.lang = 'en';
  const asked: string[] = [];
  window.verbo = bridgeOf(verboContracts, (_channel, input) => {
    asked.push(JSON.stringify(input));
    return Promise.resolve(folders[JSON.stringify(input)]);
  });
  return asked;
}

/** O seletor aberto, com o que a pessoa escolheu (ou que desistiu) anotado. */
function opened() {
  const answers: string[] = [];
  const { container } = render(
    <PickerComponent
      machine="Fazenda"
      onCancel={() => answers.push('cancel')}
      onChoose={(path) => answers.push(path)}
      title="New context"
    />,
  );
  return { view: within(container), container, answers };
}

describe('PickerComponent', () => {
  test('[PICKER-BUS-U01] a window with the title of what the folder is for, starting on the personal folder of the machine: its path in the field and its folders, the git repositories marked', async () => {
    const asked = mainAnswering({ '{"path":null}': ok(home) });
    const { view, container } = opened();
    expect(container.querySelector('header')?.textContent).toBe('New context');
    expect(view.getByText('Reading the folders…').className).toBe('text-xs text-faint');
    const loja = await view.findByRole('button', { name: 'loja' });
    expect(view.getByRole('textbox', { name: 'Folder path' }).getAttribute('value')).toBe(
      '/home/ana',
    );
    expect(loja.querySelector('svg')?.getAttribute('data-icon')).toBe('worktree');
    expect(loja.parentElement?.textContent).toBe('lojagit repository');
    const notas = view.getByRole('button', { name: 'notas' });
    expect(notas.querySelector('svg')?.getAttribute('data-icon')).toBe('folder');
    expect(notas.parentElement?.textContent === 'notas').toBe(false);
    expect(view.queryByText('Reading the folders…')).toBe(null);
    expect(asked).toStrictEqual(['{"path":null}']);
  });

  test('[PICKER-BUS-U02] pressing a folder goes into it, the button above goes to the parent, and at the root there is no way up', async () => {
    const asked = mainAnswering({
      '{"path":null}': ok(home),
      '{"path":"/home/ana/loja"}': ok(shop),
      '{"path":"/home/ana"}': ok(root),
    });
    const { view } = opened();
    fireEvent.click(await view.findByRole('button', { name: 'loja' }));
    expect((await view.findByText('No folders here.')).className).toBe('text-xs text-faint');
    expect(view.getByRole('textbox', { name: 'Folder path' }).getAttribute('value')).toBe(
      '/home/ana/loja',
    );
    fireEvent.click(view.getByRole('button', { name: 'Parent folder' }));
    await view.findByDisplayValue('/');
    expect(view.getByRole('button', { name: 'Parent folder' }).hasAttribute('disabled')).toBe(true);
    expect(asked).toStrictEqual([
      '{"path":null}',
      '{"path":"/home/ana/loja"}',
      '{"path":"/home/ana"}',
    ]);
  });

  test('[PICKER-BUS-U03] a path typed in the field is visited with Enter or Go; one that does not read says why and keeps the folders of before', async () => {
    const asked = mainAnswering({
      '{"path":null}': ok(home),
      '{"path":"/srv/loja"}': ok({
        path: '/srv/loja',
        parent: '/srv',
        folders: [],
        truncated: false,
      }),
      '{"path":"/root"}': fail({ code: 'io-failed', message: 'Sem permissão para ler /root.' }),
    });
    const { view } = opened();
    await view.findByRole('button', { name: 'loja' });
    const field = view.getByRole('textbox', { name: 'Folder path' });
    expect(view.getByText('Go').hasAttribute('disabled')).toBe(true);
    fireEvent.change(field, { target: { value: ' /root ' } });
    fireEvent.click(view.getByText('Go'));
    expect((await view.findByText('Sem permissão para ler /root.')).className).toBe(
      'text-xs text-danger',
    );
    expect(view.getByRole('button', { name: 'loja' }).tagName).toBe('BUTTON');
    fireEvent.change(field, { target: { value: '/srv/loja' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await view.findByText('No folders here.');
    expect(view.queryByText('Sem permissão para ler /root.')).toBe(null);
    expect(asked).toStrictEqual(['{"path":null}', '{"path":"/root"}', '{"path":"/srv/loja"}']);
  });

  test('[PICKER-BUS-U04] Open chooses the path in the field (the folder on show, or the one typed); Cancel and the close button give up', async () => {
    mainAnswering({ '{"path":null}': ok(home) });
    const { view, answers } = opened();
    expect(view.getByText('Open this folder').hasAttribute('disabled')).toBe(true);
    await view.findByRole('button', { name: 'loja' });
    fireEvent.click(view.getByText('Open this folder'));
    fireEvent.change(view.getByRole('textbox', { name: 'Folder path' }), {
      target: { value: '/srv/api ' },
    });
    fireEvent.click(view.getByText('Open this folder'));
    fireEvent.click(view.getByText('Cancel'));
    fireEvent.click(view.getByRole('button', { name: 'Close' }));
    expect(answers).toStrictEqual(['/home/ana', '/srv/api', 'cancel', 'cancel']);
  });

  test('[PICKER-BUS-U05] a path typed that does not read stays in the field with the reason above, for the person to fix it; only a folder that reads takes the field back to itself', async () => {
    mainAnswering({
      '{"path":null}': ok(home),
      '{"path":"/srv/lja"}': fail({ code: 'io-failed', message: 'A pasta /srv/lja não existe.' }),
      '{"path":"/srv/loja"}': ok({
        path: '/srv/loja',
        parent: '/srv',
        folders: [],
        truncated: false,
      }),
    });
    const { view } = opened();
    await view.findByRole('button', { name: 'loja' });
    const field = view.getByRole('textbox', { name: 'Folder path' });
    fireEvent.change(field, { target: { value: '/srv/lja' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await view.findByText('A pasta /srv/lja não existe.');
    expect(field.getAttribute('value')).toBe('/srv/lja');
    fireEvent.change(field, { target: { value: '/srv/loja' } });
    fireEvent.click(view.getByText('Go'));
    await view.findByText('No folders here.');
    expect(field.getAttribute('value')).toBe('/srv/loja');
    expect(view.queryByText('A pasta /srv/lja não existe.')).toBe(null);
  });

  test('[PICKER-BUS-U06] every folder asked shows the wait while it is read, not only the first, with the folders of before still there', async () => {
    const waiting: (() => void)[] = [];
    document.documentElement.lang = 'en';
    window.verbo = bridgeOf(
      verboContracts,
      (_channel, input) =>
        new Promise((resolve) => {
          waiting.push(() =>
            resolve(
              { '{"path":null}': ok(home), '{"path":"/home/ana/loja"}': ok(shop) }[
                JSON.stringify(input)
              ],
            ),
          );
        }),
    );
    const release = (): void => waiting.splice(0).forEach((answer) => answer());
    const { view } = opened();
    expect(view.getByText('Reading the folders…').className).toBe('text-xs text-faint');
    release();
    const loja = await view.findByRole('button', { name: 'loja' });
    expect(view.queryByText('Reading the folders…')).toBe(null);
    fireEvent.click(loja);
    expect(view.getByText('Reading the folders…').tagName).toBe('P');
    expect(view.getByRole('button', { name: 'notas' }).tagName).toBe('BUTTON');
    expect(
      view.getByText('Reading the folders…').previousElementSibling?.getAttribute('data-icon'),
    ).toBe('loading');
    release();
    await view.findByText('No folders here.');
    expect(view.queryByText('Reading the folders…')).toBe(null);
  });

  test('[PICKER-BUS-U07] a folder with more folders than the ones that came says the list is cut and that the path can be typed, in both languages; a whole one says nothing', async () => {
    const cut = { ...home, truncated: true };
    mainAnswering({ '{"path":null}': ok(cut), '{"path":"/home/ana/loja"}': ok(shop) });
    const { view } = opened();
    await view.findByRole('button', { name: 'loja' });
    expect(
      view.getByText(
        'Only the first folders of this one show. To go to one that is not on the list, type its path.',
      ).className,
    ).toBe('text-xs text-faint');
    fireEvent.click(view.getByRole('button', { name: 'loja' }));
    await view.findByText('No folders here.');
    expect(view.queryByText(/^Only the first folders/)).toBe(null);
    mainAnswering({ '{"path":null}': ok(cut) });
    document.documentElement.lang = 'pt';
    const pt = opened();
    await pt.view.findByRole('button', { name: 'loja' });
    expect(
      pt.view.getByText(
        'Só as primeiras pastas desta aparecem. Para ir a uma que não está na lista, digite o caminho dela.',
      ).className,
    ).toBe('text-xs text-faint');
    document.documentElement.lang = 'en';
  });

  test('[PICKER-BUS-U08] the sentence on top says whose folders they are, and Cancel and Open stay at the foot of the window, outside what scrolls: in a folder with many folders they do not scroll away', async () => {
    mainAnswering({ '{"path":null}': ok(home) });
    const { view, container } = opened();
    const loja = await view.findByRole('button', { name: 'loja' });
    expect(
      view.getByText('The folders of Fazenda. Go into the project folder and open it.').className,
    ).toBe('text-xs text-muted');
    const foot = container.querySelector('footer');
    expect(foot?.textContent).toBe('CancelOpen this folder');
    expect(container.querySelector('main')?.contains(foot)).toBe(false);
    expect(container.querySelector('main')?.contains(loja)).toBe(true);
    document.documentElement.lang = 'pt';
    const pt = opened();
    await pt.view.findByRole('button', { name: 'loja' });
    expect(
      pt.view.getByText('As pastas de Fazenda. Entre na pasta do projeto e abra.').tagName,
    ).toBe('P');
    document.documentElement.lang = 'en';
  });
});

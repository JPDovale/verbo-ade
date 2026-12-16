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
};
const shop: Browsed = { path: '/home/ana/loja', parent: '/home/ana', folders: [] };
const root: Browsed = { path: '/', parent: null, folders: [] };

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
      '{"path":"/srv/loja"}': ok({ path: '/srv/loja', parent: '/srv', folders: [] }),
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
});

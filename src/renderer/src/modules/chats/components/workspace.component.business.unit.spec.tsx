import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { WorkspaceComponent } from './workspace.component';

const search: Sandbox = {
  id: 'busca',
  kind: 'task',
  project: '/loja',
  name: 'Busca',
  path: '/copias/busca',
  from: 'main',
  branch: 'verbo/busca',
  ports: {},
  status: 'stopped',
  url: null,
  error: null,
};

/** A ponte com os registros: o de uma cópia, o da pasta do projeto, um solto e o de outro projeto. */
function mainAnswering(): void {
  const sandboxes = [
    search,
    { ...search, id: 'raiz', path: '/loja', branch: 'main' },
    { ...search, id: 'solto', path: '/copias/solto', branch: null },
    { ...search, id: 'alheio', project: '/blog', path: '/copias/alheio' },
  ];
  window.verbo = bridgeOf(verboContracts, () => Promise.resolve(ok({ sandboxes })));
}

const chat = {
  id: 'ola',
  title: 'Olá',
  runtime: {
    provider: 'codex',
    model: 'gpt-5.5',
    reasoningEffort: 'high',
    approvalPolicy: 'never',
    sandbox: 'workspace-write',
  },
  createdAt: '2026-11-28T10:00:00.000Z',
  project: '/loja',
} as const;

describe('WorkspaceComponent', () => {
  test('[CHPLAC-BUS-U01] a new chat chooses the project folder, a worktree of the project by its branch, or a new one', async () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const onChoose = vi.fn();
    const { container, unmount } = render(
      <WorkspaceComponent onChoose={onChoose} project="/loja" selected="" />,
    );
    const view = within(container);
    const where = view.getByRole('button', { name: 'Where to work' });
    expect(where.textContent).toBe('Project folder');
    fireEvent.click(where);
    await view.findByRole('button', { name: 'verbo/busca' });
    expect(container.textContent).toBe(
      'Project folderWhere to workFixed after the first message.Project folderverbo/buscaNew worktree',
    );
    fireEvent.click(view.getByRole('button', { name: 'verbo/busca' }));
    expect(onChoose.mock.calls).toStrictEqual([['busca']]);
    unmount();
  });

  test('[CHPLAC-BUS-U02] an open chat only says where it works: its branch, or the project folder', () => {
    document.documentElement.lang = 'en';
    mainAnswering();
    const worktree = { path: '/copias/login', branch: 'verbo/login', from: 'main' };
    const copy = render(
      <WorkspaceComponent
        chat={{ ...chat, worktree }}
        onChoose={() => {}}
        project="/loja"
        selected=""
      />,
    );
    expect(copy.container.textContent).toBe('verbo/login');
    expect(copy.container.querySelector('button')).toBe(null);
    copy.unmount();
    const root = render(
      <WorkspaceComponent chat={chat} onChoose={() => {}} project="/loja" selected="" />,
    );
    expect(root.container.textContent).toBe('Project folder');
    root.unmount();
  });

  test('[CHPLAC-BUS-U03] an older chat whose project is the folder of a worktree shows its branch', async () => {
    document.documentElement.lang = 'pt';
    mainAnswering();
    const { container, unmount } = render(
      <WorkspaceComponent
        chat={{ ...chat, project: '/copias/busca' }}
        onChoose={() => {}}
        project="/loja"
        selected=""
      />,
    );
    expect(container.textContent).toBe('Pasta do projeto');
    expect(await within(container).findByText('verbo/busca')).toBeInstanceOf(HTMLElement);
    document.documentElement.lang = 'en';
    unmount();
  });
});

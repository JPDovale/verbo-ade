import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type {
  Sandbox,
  SandboxApp,
  SandboxContainer,
} from '../../../../../shared/schemas/sandbox.schema';
import { ContainersComponent } from './containers.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor dizendo os serviços dados e aceitando o que pedirem. */
function mainWith(
  containers: readonly SandboxContainer[],
  apps: readonly SandboxApp[] = [],
): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    const answers: Record<string, unknown> = {
      'sandboxes:containers': ok({ containers, apps }),
      'sandboxes:select': ok({ id: 'loja', services: null, apps: null }),
      'sandboxes:halt': ok({ id: 'loja', halted: [] }),
    };
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const LOJA: Sandbox = {
  id: 'loja',
  kind: 'worktree',
  project: '/loja',
  name: 'Loja',
  path: '/loja',
  from: 'main',
  branch: 'main',
  ports: { PORT: 20001, COMPOSE_DB_5432: 20002 },
  status: 'running',
  url: 'http://localhost:20001',
  error: null,
};

/** Monta a lista do sandbox (de pé, se não disser), anotando as portas pedidas. */
function list(up = true) {
  const visited: number[] = [];
  const element = render(
    <ContainersComponent onVisit={(port) => visited.push(port)} sandbox={LOJA} up={up} />,
  );
  return { ...element, visited, view: within(element.container) };
}

const SERVICES: readonly SandboxContainer[] = [
  { name: 'db', chosen: false, needed: true, running: true },
  { name: 'inference', chosen: false, needed: false, running: true },
  { name: 'worker', chosen: true, needed: false, running: false },
];

describe('ContainersComponent', () => {
  test('[CONTNC-BUS-U01] one line per service: the box for the next start, the name, and a stop button on the ones up', async () => {
    document.documentElement.lang = 'pt';
    mainWith(SERVICES);
    const { unmount, view } = list();
    await view.findByText('worker');
    expect(
      view
        .getAllByRole('checkbox')
        .map((box) => [
          box.getAttribute('aria-label'),
          box instanceof HTMLInputElement && box.checked,
        ]),
    ).toStrictEqual([
      ['Subir db na próxima vez', false],
      ['Subir inference na próxima vez', false],
      ['Subir worker na próxima vez', true],
    ]);
    expect(view.getByText('db (dependência)')).toBeInstanceOf(HTMLElement);
    expect(
      view.getAllByRole('button', { name: /^Parar / }).map((one) => one.getAttribute('aria-label')),
    ).toStrictEqual(['Parar db', 'Parar inference']);
    unmount();
  });

  test('[CONTNC-BUS-U02] checking a box saves the choice and stopping stops only that one', async () => {
    document.documentElement.lang = 'pt';
    const calls = mainWith(SERVICES);
    const { unmount, view } = list();
    fireEvent.click(await view.findByRole('checkbox', { name: 'Subir db na próxima vez' }));
    fireEvent.click(view.getByRole('button', { name: 'Parar inference' }));
    await waitFor(() =>
      expect(calls.filter(({ channel }) => channel !== 'sandboxes:containers')).toStrictEqual([
        { channel: 'sandboxes:select', input: { id: 'loja', services: ['db', 'worker'] } },
        { channel: 'sandboxes:halt', input: { id: 'loja', services: ['inference'] } },
      ]),
    );
    unmount();
  });

  test('[CONTNC-BUS-U03] without composes, only the ports of the application, with no boxes', async () => {
    document.documentElement.lang = 'pt';
    const calls = mainWith([]);
    const { container, unmount, view } = list();
    await waitFor(() => expect(calls.length).toBe(1));
    expect(container.textContent).toBe('PORT20001db · 543220002');
    expect(view.queryAllByRole('checkbox')).toStrictEqual([]);
    unmount();
  });

  test('[CONTNC-BUS-U04] a service is one line: box, name, its ports side by side and stop, with no second list', async () => {
    document.documentElement.lang = 'pt';
    mainWith(SERVICES);
    const { container, unmount, view, visited } = list();
    await view.findByText('worker');
    expect(container.textContent).toBe(
      'PORT20001no ardb (dependência)20002no arinferenceparadoworker',
    );
    const db = view.getByRole('button', {
      name: 'Abrir a porta 20002 (a 5432 do serviço) no navegador',
    });
    // A porta fica na linha das portas, embaixo do nome; a linha do serviço é a de fora.
    const line = within(db.parentElement?.parentElement?.parentElement ?? container);
    expect(
      line.getAllByRole('checkbox').map((box) => box.getAttribute('aria-label')),
    ).toStrictEqual(['Subir db na próxima vez']);
    expect(line.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toStrictEqual([
      'Abrir a porta 20002 (a 5432 do serviço) no navegador',
      'Parar db',
    ]);
    fireEvent.click(db);
    expect(visited).toStrictEqual([20002]);
    unmount();
  });

  test('[CONTNC-BUS-U05] with the sandbox stopped, nothing shows as up and there is nothing to stop', async () => {
    document.documentElement.lang = 'pt';
    mainWith(SERVICES);
    const { unmount, view } = list(false);
    await view.findByText('worker');
    expect(view.queryAllByRole('button', { name: /^Parar / })).toStrictEqual([]);
    expect(view.queryAllByText('no ar')).toStrictEqual([]);
    expect(view.getAllByRole('checkbox')).toHaveLength(3);
    unmount();
  });

  test('[CONTNC-BUS-U06] a port with a command of its own has its box too, with its name, and checking it saves the choice', async () => {
    document.documentElement.lang = 'pt';
    const calls = mainWith([], [{ env: 'PORT', name: 'Front da loja', chosen: true }]);
    const { container, unmount, view } = list();
    const box = await view.findByRole('checkbox', { name: 'Subir Front da loja na próxima vez' });
    expect(container.textContent).toBe('Front da loja20001db · 543220002');
    fireEvent.click(box);
    await waitFor(() =>
      expect(calls.filter(({ channel }) => channel === 'sandboxes:select')).toStrictEqual([
        { channel: 'sandboxes:select', input: { id: 'loja', apps: [] } },
      ]),
    );
    unmount();
  });

  test('[CONTNC-BUS-U07] before the services are read, only a reading notice: the ports never show loose, one line per variable', async () => {
    document.documentElement.lang = 'pt';
    mainWith(SERVICES);
    const { container, unmount, view } = list();
    expect(container.textContent).toBe('Carregando…');
    await view.findByText('worker');
    expect(view.queryByText('db · 5432')).toBe(null);
    unmount();
  });
});

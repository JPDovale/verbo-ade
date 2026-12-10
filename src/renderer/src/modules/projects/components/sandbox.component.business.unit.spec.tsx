import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox, SandboxUsage } from '../../../../../shared/schemas/sandbox.schema';
import { SandboxComponent } from './sandbox.component';

/** A ponte de verdade, com o servidor respondendo `text` como a saída de todo sandbox. */
function mainWriting(text: string): string[] {
  const calls: string[] = [];
  window.verbo = bridgeOf(verboContracts, (channel) => {
    calls.push(channel);
    return Promise.resolve(ok({ text }));
  });
  return calls;
}

const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: '/home/ana/loja',
  name: 'Login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'sandbox/login',
  ports: { PORT: 4100, API_PORT: 4101 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
};

/** Monta o sandbox (com o consumo dado, se algum), anotando cada ação pedida. */
function showing(sandbox: Sandbox, usage?: SandboxUsage) {
  const asked: string[] = [];
  const element = render(
    <SandboxComponent
      actions={{
        start: () => asked.push('start'),
        stop: () => asked.push('stop'),
        remove: () => asked.push('remove'),
      }}
      sandbox={sandbox}
      usage={usage}
    />,
  );
  return { asked, ...element, view: within(element.container) };
}

/** Os botões, como quem usa o app os vê: o texto e se estão desligados. */
function buttonsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll('button')).map((button) => ({
    text: button.textContent,
    disabled: button.disabled,
  }));
}

describe('SandboxComponent', () => {
  test('[SAND0-BUS-U01] running, shows the state (the dot and its name), the branches, the folder, its own ports, the address as a link and the output', async () => {
    document.documentElement.lang = 'en';
    const calls = mainWriting('> vite\nready\n');
    const { container, view, unmount } = showing(login);
    await waitFor(() =>
      expect(container.querySelector('pre')?.textContent).toBe('> vite\nready\n'),
    );
    expect(container.textContent).toBe(
      'runningrunning' +
        'Branchmainsandbox/login' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Addresshttp://localhost:4100' +
        'Usage—' +
        'PortsPORTPORTlocalhost:4100API_PORTAPI_PORTlocalhost:4101' +
        'StopDelete sandbox' +
        'Output> vite\nready\n',
    );
    expect(view.getByRole('link', { name: 'http://localhost:4100' }).getAttribute('href')).toBe(
      'http://localhost:4100',
    );
    expect(buttonsOf(container)).toStrictEqual([
      { text: 'Stop', disabled: false },
      { text: 'Delete sandbox', disabled: false },
    ]);
    unmount();
    expect(calls[0]).toBe('sandboxes:log');
  });

  test('[SAND0-BUS-U02] the buttons ask to stop (while up) and to delete it', async () => {
    mainWriting('');
    const { asked, view, unmount } = showing({ ...login, status: 'starting' });
    await view.findByText('Nothing yet.');
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    fireEvent.click(view.getByRole('button', { name: 'Delete sandbox' }));
    expect(asked).toStrictEqual(['stop', 'remove']);
    unmount();
  });

  test('[SAND0-BUS-U03] stopped and detached, with no address: says where it is loose, and the button starts it', async () => {
    mainWriting('');
    const stopped: Sandbox = { ...login, branch: null, status: 'stopped', url: null };
    const { asked, container, view, unmount } = showing(stopped);
    await view.findByText('Nothing yet.');
    expect(container.textContent).toBe(
      'stoppedstopped' +
        'Branchmaindetached at main' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Address—' +
        'Usage—' +
        'PortsPORTPORTlocalhost:4100API_PORTAPI_PORTlocalhost:4101' +
        'StartDelete sandbox' +
        'OutputNothing yet.',
    );
    fireEvent.click(view.getByRole('button', { name: 'Start' }));
    expect(asked).toStrictEqual(['start']);
    unmount();
  });

  test('[SAND0-BUS-U04] the address waits for the app to be up, even when it is already known', async () => {
    mainWriting('');
    const { view, unmount } = showing({ ...login, status: 'preparing' });
    await view.findByText('Nothing yet.');
    expect(view.queryByRole('link')).toBe(null);
    expect(view.getByText('Address')).toBeInstanceOf(HTMLElement);
    unmount();
  });

  test('[SAND0-BUS-U05] a fallen sandbox shows why; with no ports, a dash', async () => {
    mainWriting('');
    const fallen: Sandbox = {
      ...login,
      ports: {},
      status: 'failed',
      url: null,
      error: 'Saiu com 1.',
    };
    const { container, view, unmount } = showing(fallen);
    await view.findByText('Nothing yet.');
    expect(container.textContent).toBe(
      'failedfailed' +
        'Saiu com 1.' +
        'Branchmainsandbox/login' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Address—' +
        'Usage—' +
        'Ports—' +
        'StartDelete sandbox' +
        'OutputNothing yet.',
    );
    unmount();
  });

  test('[SAND0-BUS-U07] the ports of a compose are named by the service and the port of the container, one per line', async () => {
    mainWriting('');
    const composed: Sandbox = {
      ...login,
      ports: { PORT: 4100, COMPOSE_POSTGRES_TEST_5432: 4102, COMPOSE_REDIS_6379_2: 4103 },
    };
    const { view, unmount } = showing(composed);
    await view.findByText('Nothing yet.');
    expect(view.getByText('postgres-test · 5432')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('redis · 6379')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('COMPOSE_POSTGRES_TEST_5432')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('localhost:4103')).toBeInstanceOf(HTMLElement);
    unmount();
  });

  test('[SAND0-BUS-U06] while stopping, nothing can be started or stopped', async () => {
    mainWriting('');
    const { container, view, unmount } = showing({ ...login, status: 'stopping' });
    await view.findByText('Nothing yet.');
    expect(buttonsOf(container)).toStrictEqual([
      { text: 'Start', disabled: true },
      { text: 'Delete sandbox', disabled: false },
    ]);
    unmount();
  });

  test('[SAND0-BUS-U08] with a reading, shows what it spends now as two bars, and the numbers on hover', () => {
    document.documentElement.lang = 'en';
    mainWriting('');
    const { view, unmount } = showing(login, {
      id: 'login',
      cpu: 37.6,
      memory: 1.5 * 1024 ** 3,
      total: 16 * 1024 ** 3,
    });
    const bars = view.getByRole('button', {
      name: 'CPU 38% of the machine · memory 1.5 GB of 16.0 GB',
    });
    fireEvent.focus(bars);
    expect(view.getByRole('tooltip').textContent).toBe(
      'UsageCPUCPU38% of the machineMemoryMemory1.5 GB of 16.0 GB',
    );
    unmount();
  });

  test('[SAND0-BUS-U09] queued only by the limit of the machine, the state line says it is in the machine queue; queued by its project, just queued', async () => {
    document.documentElement.lang = 'en';
    mainWriting('');
    const queued: Sandbox = { ...login, status: 'queued', url: null };
    const machine = showing({ ...queued, waitsFor: 'machine' });
    await machine.view.findByText('Nothing yet.');
    expect(machine.container.firstElementChild?.firstElementChild?.textContent).toBe(
      'queuedIn the machine queue',
    );
    machine.unmount();
    const project = showing({ ...queued, waitsFor: 'project' });
    await project.view.findByText('Nothing yet.');
    expect(project.container.firstElementChild?.firstElementChild?.textContent).toBe(
      'queuedqueued',
    );
    project.unmount();
  });

  test('[SAND0-BUS-U10] the machine queue in Portuguese', async () => {
    document.documentElement.lang = 'pt';
    mainWriting('');
    const { container, view, unmount } = showing({
      ...login,
      status: 'queued',
      url: null,
      waitsFor: 'machine',
    });
    await view.findByText('Nada ainda.');
    expect(container.firstElementChild?.firstElementChild?.textContent).toBe(
      'na filaNa fila da máquina',
    );
    unmount();
    document.documentElement.lang = 'en';
  });

  test('[SAND0-BUS-U11] a long folder is cut from its start (the end in sight) and, like a long branch, shows itself entire on hover', async () => {
    document.documentElement.lang = 'en';
    mainWriting('');
    const path = '/home/ana/.verbo-ade/sandboxes/limites-globais-e-painel-inferior-legivel-8f8ef6';
    const branch = 'verbo/limites-globais-e-painel-inferior-legivel';
    const { view, unmount } = showing({ ...login, path, branch });
    await view.findByText('Nothing yet.');
    const end = view.getByText(path);
    expect(end.tagName).toBe('BDI');
    expect(end.parentElement?.className).toBe(
      'block min-w-0 truncate text-left text-xs text-faint',
    );
    expect(end.parentElement?.getAttribute('dir')).toBe('rtl');
    expect(end.parentElement?.getAttribute('title')).toBe(path);
    expect(view.getByText(branch).getAttribute('title')).toBe(branch);
    unmount();
  });

  test('[SAND0-BUS-U12] a long branch of origin and a long id are cut in the card, each entire on hover', async () => {
    document.documentElement.lang = 'en';
    mainWriting('');
    const from = 'verbo/cartoes-de-hover-com-texto-longo-que-nao-cabe-na-largura-do-cartao';
    const id = 'verbo-cartoes-de-hover-com-texto-longo-que-nao-cabe-8f8ef6';
    const { view, unmount } = showing({ ...login, from, id });
    await view.findByText('Nothing yet.');
    const origin = view.getByText(from);
    expect(origin.className).toBe('min-w-0 truncate text-xs text-faint');
    expect(origin.getAttribute('title')).toBe(from);
    expect(view.getByText(id).getAttribute('title')).toBe(id);
    unmount();
  });
});

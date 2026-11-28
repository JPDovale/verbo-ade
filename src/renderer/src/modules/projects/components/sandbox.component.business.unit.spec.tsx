import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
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

/** Monta o sandbox, anotando cada ação pedida. */
function showing(sandbox: Sandbox, using: boolean) {
  const asked: string[] = [];
  const element = render(
    <SandboxComponent
      actions={{
        start: () => asked.push('start'),
        stop: () => asked.push('stop'),
        remove: () => asked.push('remove'),
        use: () => asked.push('use'),
      }}
      sandbox={sandbox}
      using={using}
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
    const { container, view, unmount } = showing(login, false);
    await waitFor(() =>
      expect(container.querySelector('pre')?.textContent).toBe('> vite\nready\n'),
    );
    expect(container.textContent).toBe(
      'runningrunning' +
        'Branchmainsandbox/login' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Addresshttp://localhost:4100' +
        'PortsPORTPORTlocalhost:4100API_PORTAPI_PORTlocalhost:4101' +
        'StopWork hereDelete sandbox' +
        'Output> vite\nready\n',
    );
    expect(view.getByRole('link', { name: 'http://localhost:4100' }).getAttribute('href')).toBe(
      'http://localhost:4100',
    );
    expect(buttonsOf(container)).toStrictEqual([
      { text: 'Stop', disabled: false },
      { text: 'Work here', disabled: false },
      { text: 'Delete sandbox', disabled: false },
    ]);
    unmount();
    expect(calls[0]).toBe('sandboxes:log');
  });

  test('[SAND0-BUS-U02] the buttons ask to stop (while up), work in it and delete it', async () => {
    mainWriting('');
    const { asked, view, unmount } = showing({ ...login, status: 'starting' }, false);
    await view.findByText('Nothing yet.');
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    fireEvent.click(view.getByRole('button', { name: 'Work here' }));
    fireEvent.click(view.getByRole('button', { name: 'Delete sandbox' }));
    expect(asked).toStrictEqual(['stop', 'use', 'remove']);
    unmount();
  });

  test('[SAND0-BUS-U03] stopped and detached, with no address: says where it is loose, and the button starts it', async () => {
    mainWriting('');
    const stopped: Sandbox = { ...login, branch: null, status: 'stopped', url: null };
    const { asked, container, view, unmount } = showing(stopped, false);
    await view.findByText('Nothing yet.');
    expect(container.textContent).toBe(
      'stoppedstopped' +
        'Branchmaindetached at main' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Address—' +
        'PortsPORTPORTlocalhost:4100API_PORTAPI_PORTlocalhost:4101' +
        'StartWork hereDelete sandbox' +
        'OutputNothing yet.',
    );
    fireEvent.click(view.getByRole('button', { name: 'Start' }));
    expect(asked).toStrictEqual(['start']);
    unmount();
  });

  test('[SAND0-BUS-U04] the address waits for the app to be up, even when it is already known', async () => {
    mainWriting('');
    const { view, unmount } = showing({ ...login, status: 'preparing' }, false);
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
    const { container, view, unmount } = showing(fallen, false);
    await view.findByText('Nothing yet.');
    expect(container.textContent).toBe(
      'failedfailed' +
        'Saiu com 1.' +
        'Branchmainsandbox/login' +
        'Folder/home/ana/.verbo-ade/sandboxes/loginlogin' +
        'Address—' +
        'Ports—' +
        'StartWork hereDelete sandbox' +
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
    const { view, unmount } = showing(composed, false);
    await view.findByText('Nothing yet.');
    expect(view.getByText('postgres-test · 5432')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('redis · 6379')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('COMPOSE_POSTGRES_TEST_5432')).toBeInstanceOf(HTMLElement);
    expect(view.getByText('localhost:4103')).toBeInstanceOf(HTMLElement);
    unmount();
  });

  test('[SAND0-BUS-U06] while stopping, nothing can be started or stopped; working in it already, that button is off', async () => {
    mainWriting('');
    const { container, view, unmount } = showing({ ...login, status: 'stopping' }, true);
    await view.findByText('Nothing yet.');
    expect(buttonsOf(container)).toStrictEqual([
      { text: 'Start', disabled: true },
      { text: 'You are working here', disabled: true },
      { text: 'Delete sandbox', disabled: false },
    ]);
    unmount();
  });
});

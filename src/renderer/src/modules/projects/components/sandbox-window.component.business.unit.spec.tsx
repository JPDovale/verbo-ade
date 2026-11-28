import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import type { SandboxWindow } from './place.component';
import { SandboxWindowComponent } from './sandbox-window.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const shop = '/home/ana/loja';
const login: Sandbox = {
  id: 'login',
  kind: 'sandbox',
  project: shop,
  name: 'Login',
  path: '/home/ana/.verbo-ade/sandboxes/login',
  from: 'main',
  branch: 'sandbox/login',
  ports: { PORT: 4100 },
  status: 'running',
  url: 'http://localhost:4100',
  error: null,
};

/** Monta a janela, anotando o que ela pede para mostrar e onde manda trabalhar. */
function windowOf(target: SandboxWindow, place?: string) {
  const onShow = vi.fn();
  const onSelect = vi.fn();
  const element = render(
    <SandboxWindowComponent
      close={<button type="button">Fechar</button>}
      onSelect={onSelect}
      onShow={onShow}
      place={place}
      target={target}
    />,
  );
  return { onShow, onSelect, ...element, view: within(element.container) };
}

/** Os canais pedidos, fora as leituras que se repetem (a lista e a saída). */
function asked(calls: readonly Call[]): Call[] {
  return calls.filter(
    (call) => call.channel !== 'sandboxes:list' && call.channel !== 'sandboxes:log',
  );
}

describe('SandboxWindowComponent', () => {
  test('[SANDBO-BUS-U01] the creation window creates the sandbox in the project and then shows it; a refusal stays, showing why', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [] }),
      'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
      'sandboxes:recipe': ok({ text: null, suggested: 'version: 1\n' }),
      'sandboxes:create': fail({ code: 'branch-exists', message: 'A branch já existe.' }),
    };
    const calls = mainAnswering(answers);
    const { onShow, view, unmount } = windowOf({ kind: 'new-sandbox', slug: shop }, shop);
    expect(view.getByText('New sandbox')).toBeInstanceOf(HTMLElement);
    expect(view.getByRole('button', { name: 'Fechar' })).toBeInstanceOf(HTMLButtonElement);
    const from = view.getByRole('button', { name: 'Start from' });
    await waitFor(() => expect(from.textContent).toBe('main'));
    fireEvent.change(view.getByRole('textbox', { name: 'Name' }), { target: { value: 'Login' } });
    fireEvent.click(view.getByRole('button', { name: 'Create and start' }));
    expect(await view.findByText('A branch já existe.')).toBeInstanceOf(HTMLElement);
    expect(onShow.mock.calls).toStrictEqual([]);
    answers['sandboxes:create'] = ok(login);
    fireEvent.click(view.getByRole('button', { name: 'Create and start' }));
    await waitFor(() =>
      expect(onShow.mock.calls).toStrictEqual([[{ kind: 'sandbox', slug: 'login' }]]),
    );
    unmount();
    expect(asked(calls).filter((call) => call.channel === 'sandboxes:create')).toStrictEqual([
      {
        channel: 'sandboxes:create',
        input: { project: shop, name: 'Login', from: 'main', branch: 'sandbox/login' },
      },
      {
        channel: 'sandboxes:create',
        input: { project: shop, name: 'Login', from: 'main', branch: 'sandbox/login' },
      },
    ]);
  });

  test('[SANDBO-BUS-U02] the window of a sandbox has its state and name on top, and its buttons stop it and work in it', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [login] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:stop': ok({ ...login, status: 'stopped', url: null }),
    });
    const { onSelect, view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' }, shop);
    expect(await view.findByText('Login')).toBeInstanceOf(HTMLElement);
    expect(view.getAllByRole('img', { name: 'running' })).toHaveLength(2);
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    fireEvent.click(view.getByRole('button', { name: 'Work here' }));
    expect(onSelect.mock.calls).toStrictEqual([[login.path]]);
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:stop', input: { id: 'login' } }]),
    );
    unmount();
  });

  test('[SANDBO-BUS-U03] deleting the sandbox one works in goes back to its project; deleting another stays where it is', async () => {
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [login] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:remove': ok({ id: 'login' }),
    };
    const calls = mainAnswering(answers);
    const inside = windowOf({ kind: 'sandbox', slug: 'login' }, login.path);
    await inside.view.findByText('Login');
    expect(
      inside.view.getByRole('button', { name: 'You are working here' }).hasAttribute('disabled'),
    ).toBe(true);
    fireEvent.click(inside.view.getByRole('button', { name: 'Delete sandbox' }));
    expect(inside.onSelect.mock.calls).toStrictEqual([[shop]]);
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:remove', input: { id: 'login' } }]),
    );
    inside.unmount();
    const outside = windowOf({ kind: 'sandbox', slug: 'login' }, shop);
    await outside.view.findByText('Login');
    fireEvent.click(outside.view.getByRole('button', { name: 'Delete sandbox' }));
    expect(outside.onSelect.mock.calls).toStrictEqual([]);
    await waitFor(() => expect(asked(calls)).toHaveLength(2));
    outside.unmount();
  });

  test('[SANDBO-BUS-U04] the start button starts a stopped sandbox', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [{ ...login, status: 'stopped', url: null }] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:start': ok(login),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' }, shop);
    fireEvent.click(await view.findByRole('button', { name: 'Start' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:start', input: { id: 'login' } }]),
    );
    unmount();
  });

  test('[SANDBO-BUS-U05] a sandbox not listed yet is still being made; once the list comes without it, it is gone', async () => {
    mainAnswering({ 'sandboxes:list': ok({ sandboxes: [] }) });
    const { container, view, unmount } = windowOf({ kind: 'sandbox', slug: 'nada' }, shop);
    expect(container.textContent).toBe('SandboxesFecharCreating the copy…');
    expect(await view.findByText('This sandbox no longer exists.')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toBe('SandboxesFecharThis sandbox no longer exists.');
    unmount();
  });

  test('[SANDBO-BUS-U06] the tests window has the tests title on top and runs the code of where one works; without a place, the project itself', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [] }),
      'tests:list': ok({
        parallel: 1,
        suites: [{ id: 'unit', run: 'pnpm test', timeout: 1800 }],
        runs: [],
      }),
      'tests:run': fail({ code: 'no-tests', message: 'Sem testes.' }),
    };
    const calls = mainAnswering(answers);
    const inside = windowOf({ kind: 'tests', slug: shop }, login.path);
    expect(inside.view.getByRole('banner').textContent).toBe('TestsFechar');
    fireEvent.click(await inside.view.findByRole('button', { name: 'Run all' }));
    expect(await inside.view.findByText('Sem testes.')).toBeInstanceOf(HTMLElement);
    inside.unmount();
    const nowhere = windowOf({ kind: 'tests', slug: shop });
    fireEvent.click(await nowhere.view.findByRole('button', { name: 'Run all' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'tests:run')).toStrictEqual([
        { channel: 'tests:run', input: { source: login.path, suites: [] } },
        { channel: 'tests:run', input: { source: shop, suites: [] } },
      ]),
    );
    expect(calls.filter((call) => call.channel === 'tests:list').at(0)).toStrictEqual({
      channel: 'tests:list',
      input: { project: shop, limit: 50 },
    });
    nowhere.unmount();
  });
});

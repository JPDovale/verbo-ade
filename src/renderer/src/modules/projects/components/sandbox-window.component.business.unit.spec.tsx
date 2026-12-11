import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Sandbox } from '../../../../../shared/schemas/sandbox.schema';
import { SandboxWindowComponent, type SandboxWindowProps } from './sandbox-window.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    // O consumo, relido sozinho, não importa aqui: nada gasto.
    return Promise.resolve(answers[channel] ?? ok({ usage: [] }));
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

/** Monta a janela, anotando o que ela pede para mostrar. */
function windowOf(target: SandboxWindowProps['target']) {
  const onShow = vi.fn();
  const element = render(
    <SandboxWindowComponent
      close={<button type="button">Fechar</button>}
      onShow={onShow}
      target={target}
    />,
  );
  return { onShow, ...element, view: within(element.container) };
}

/** As leituras que se repetem sozinhas: a lista, a saída e o consumo. */
const READS = ['sandboxes:list', 'sandboxes:log', 'sandboxes:usage'];

/** Os canais pedidos, fora as leituras que se repetem. */
function asked(calls: readonly Call[]): Call[] {
  return calls.filter((call) => !READS.includes(call.channel));
}

describe('SandboxWindowComponent', () => {
  test('[SANDBO-BUS-U01] the creation window starts the application in the folder of the project and then shows it; a refusal stays, showing why', async () => {
    document.documentElement.lang = 'en';
    const answers: Record<string, unknown> = {
      'sandboxes:list': ok({ sandboxes: [] }),
      'projects:branches': ok({ branches: ['main'], current: 'main', base: null }),
      'sandboxes:recipe': ok({ text: null, suggested: 'version: 1\n' }),
      'sandboxes:create': fail({ code: 'no-recipe', message: 'O projeto não tem a receita.' }),
    };
    const calls = mainAnswering(answers);
    const { onShow, view, unmount } = windowOf({ kind: 'new-sandbox', slug: shop });
    expect(view.getByText('New sandbox')).toBeInstanceOf(HTMLElement);
    expect(view.getByRole('button', { name: 'Fechar' })).toBeInstanceOf(HTMLButtonElement);
    expect(view.getByText(shop)).toBeInstanceOf(HTMLElement);
    fireEvent.click(view.getByRole('button', { name: 'Start here' }));
    expect(await view.findByText('O projeto não tem a receita.')).toBeInstanceOf(HTMLElement);
    expect(onShow.mock.calls).toStrictEqual([]);
    answers['sandboxes:create'] = ok(login);
    fireEvent.click(view.getByRole('button', { name: 'Start here' }));
    await waitFor(() =>
      expect(onShow.mock.calls).toStrictEqual([[{ kind: 'sandbox', slug: 'login' }]]),
    );
    unmount();
    expect(asked(calls).filter((call) => call.channel === 'sandboxes:create')).toStrictEqual([
      { channel: 'sandboxes:create', input: { folder: shop } },
      { channel: 'sandboxes:create', input: { folder: shop } },
    ]);
  });

  test('[SANDBO-BUS-U02] the window of a sandbox has its state and name on top, and its button stops it', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [login] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:stop': ok({ ...login, status: 'stopped', url: null }),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' });
    expect(await view.findByText('Login')).toBeInstanceOf(HTMLElement);
    expect(view.getAllByRole('img', { name: 'running' })).toHaveLength(2);
    fireEvent.click(view.getByRole('button', { name: 'Stop' }));
    expect(view.queryByRole('button', { name: 'Work here' })).toBe(null);
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:stop', input: { id: 'login' } }]),
    );
    unmount();
  });

  test('[SANDBO-BUS-U03] deleting a sandbox asks to remove it, with nothing about where one works', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [login] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:remove': ok({ id: 'login' }),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' });
    await view.findByText('Login');
    expect(view.queryByRole('button', { name: 'You are working here' })).toBe(null);
    expect(view.queryByRole('button', { name: 'Work here' })).toBe(null);
    const remove = view.getByRole('button', { name: 'Delete sandbox' });
    expect(remove.hasAttribute('disabled')).toBe(false);
    fireEvent.click(remove);
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:remove', input: { id: 'login' } }]),
    );
    expect(view.getByRole('button', { name: 'Fechar' })).toBeInstanceOf(HTMLButtonElement);
    unmount();
  });

  test('[SANDBO-BUS-U04] the start button starts a stopped sandbox', async () => {
    const calls = mainAnswering({
      'sandboxes:list': ok({ sandboxes: [{ ...login, status: 'stopped', url: null }] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:start': ok(login),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' });
    fireEvent.click(await view.findByRole('button', { name: 'Start' }));
    await waitFor(() =>
      expect(asked(calls)).toStrictEqual([{ channel: 'sandboxes:start', input: { id: 'login' } }]),
    );
    unmount();
  });

  test('[SANDBO-BUS-U05] a sandbox not listed yet is still being made; once the list comes without it, it is gone', async () => {
    mainAnswering({ 'sandboxes:list': ok({ sandboxes: [] }) });
    const { container, view, unmount } = windowOf({ kind: 'sandbox', slug: 'nada' });
    expect(container.textContent).toBe('SandboxesFecharStarting…');
    expect(await view.findByText('This sandbox no longer exists.')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toBe('SandboxesFecharThis sandbox no longer exists.');
    unmount();
  });

  test('[SANDBO-BUS-U06] the tests window has the tests title on top and runs the code of the project itself', async () => {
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
    const inside = windowOf({ kind: 'tests', slug: shop });
    expect(inside.view.getByRole('banner').textContent).toBe('TestsFechar');
    fireEvent.click(await inside.view.findByRole('button', { name: 'Run the tests' }));
    expect(await inside.view.findByText('Sem testes.')).toBeInstanceOf(HTMLElement);
    inside.unmount();
    const nowhere = windowOf({ kind: 'tests', slug: shop });
    fireEvent.click(await nowhere.view.findByRole('button', { name: 'Run the tests' }));
    await waitFor(() =>
      expect(calls.filter((call) => call.channel === 'tests:run')).toStrictEqual([
        { channel: 'tests:run', input: { source: shop, suites: [] } },
        { channel: 'tests:run', input: { source: shop, suites: [] } },
      ]),
    );
    expect(calls.filter((call) => call.channel === 'tests:list').at(0)).toStrictEqual({
      channel: 'tests:list',
      input: { project: shop, limit: 50 },
    });
    nowhere.unmount();
  });

  test('[SANDBO-BUS-U07] a removal that is refused says why', async () => {
    document.documentElement.lang = 'en';
    mainAnswering({
      'sandboxes:list': ok({ sandboxes: [login] }),
      'sandboxes:log': ok({ text: '' }),
      'sandboxes:remove': fail({ code: 'unpushed-work', message: 'Faça o push antes de apagar.' }),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' });
    await view.findByText('Login');
    fireEvent.click(view.getByRole('button', { name: 'Delete sandbox' }));
    expect((await view.findByText('Faça o push antes de apagar.')).tagName).toBe('P');
    unmount();
  });

  test('[SANDBO-BUS-U08] the name of the sandbox on top of its window, cut short, shows itself entire on hover', async () => {
    document.documentElement.lang = 'en';
    const named: Sandbox = { ...login, name: 'Limites globais e painel inferior legível' };
    mainAnswering({
      'sandboxes:list': ok({ sandboxes: [named] }),
      'sandboxes:log': ok({ text: '' }),
    });
    const { view, unmount } = windowOf({ kind: 'sandbox', slug: 'login' });
    await view.findByText('Limites globais e painel inferior legível');
    expect(
      within(view.getByRole('banner'))
        .getByText('Limites globais e painel inferior legível')
        .getAttribute('title'),
    ).toBe('Limites globais e painel inferior legível');
    unmount();
  });
});

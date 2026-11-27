import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import { AccountComponent } from './account.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** Uma resposta que só chega quando o caso manda (`release`). */
function held() {
  const gate: { release: (answer: unknown) => void } = { release: () => {} };
  const answer = new Promise((resolve) => {
    gate.release = resolve;
  });
  return { answer, release: (value: unknown) => gate.release(value) };
}

/** As partes da linha, na ordem: o elemento, o nome, a classe, o ícone (o dela ou o de dentro), o texto e se está desligada. */
function partsOf(container: HTMLElement) {
  return Array.from(container.firstElementChild?.children ?? []).map((part) => ({
    tag: part.nodeName,
    label: part.getAttribute('aria-label'),
    className: part.getAttribute('class'),
    icon: part.getAttribute('data-icon') ?? part.querySelector('svg')?.getAttribute('data-icon'),
    text: part.textContent,
    disabled: part.hasAttribute('disabled'),
  }));
}

/** A conta com as ações anotadas. */
function accountOf(connection: Connection) {
  const actions: unknown[] = [];
  const { container } = render(
    <AccountComponent
      connection={connection}
      onReconnect={(account) => actions.push(['reconnect', account])}
      onRemove={(id) => actions.push(['remove', id])}
      onMcps={(account) => actions.push(['mcps', account])}
    />,
  );
  return { container, actions };
}

const ROW = 'flex min-h-11 flex-wrap items-center gap-2.5 px-3 py-1.5';
const BUTTON =
  'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-8 rounded-md text-faint';
const part = { label: null, icon: undefined, text: '', disabled: false };
const dot = (label: string, tone: string) => ({
  ...part,
  tag: 'svg',
  label,
  className: `size-2 shrink-0 fill-current ${tone}`,
  text: label,
});
const auth = (icon: string, drawing: string) => ({
  ...part,
  tag: 'svg',
  className: `lucide ${drawing} shrink-0 size-4 text-faint`,
  icon,
});
const name = (text: string, tone: string) => ({
  ...part,
  tag: 'SPAN',
  className: `min-w-0 truncate text-xs ${tone}`,
  text,
});
const spacer = { ...part, tag: 'DIV', className: 'flex-1' };
const checked = {
  ...part,
  tag: 'svg',
  className: 'lucide lucide-check shrink-0 size-4 text-positive',
  icon: 'ok',
};
const relogin = {
  ...part,
  tag: 'BUTTON',
  label: 'Sign in again',
  className: `${BUTTON} hover:bg-line hover:text-text`,
  icon: 'login',
};
const mcps = {
  ...part,
  tag: 'BUTTON',
  label: 'MCP servers',
  className: `${BUTTON} hover:bg-line hover:text-text`,
  icon: 'mcp',
};
const tester = (disabled: boolean, icon = 'test') => ({
  ...part,
  tag: 'BUTTON',
  label: 'Test',
  className: `${BUTTON} hover:bg-line hover:text-text`,
  icon,
  disabled,
});
const remover = {
  ...part,
  tag: 'BUTTON',
  label: 'Remove',
  className: `${BUTTON} hover:bg-danger hover:text-canvas`,
  icon: 'remove',
};

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const SUBSCRIPTION = 'subscription';
const signedIn = ok({ id: 'personal', signedIn: true, detail: 'Logado.' });
const signedOut = ok({ id: 'personal', signedIn: false, detail: 'Faça login.' });

describe('AccountComponent', () => {
  test('[STACOC-BUS-U01] while checking, is a row with the pending dot, the kind and the name; Test is off', () => {
    const calls = mainAnswering({ 'connections:status': new Promise(() => {}) });
    const { container } = accountOf(personal);
    expect(container.firstElementChild?.className).toBe(ROW);
    expect(partsOf(container)).toStrictEqual([
      dot('Checking', 'animate-pulse text-faint'),
      auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
      name('Pessoal', 'text-text'),
      spacer,
      mcps,
      tester(true),
      remover,
    ]);
    expect(calls).toStrictEqual([{ channel: 'connections:status', input: { id: 'personal' } }]);
  });

  test('[STACOC-BUS-U02] signed in, shows Connected and can be tested', async () => {
    mainAnswering({ 'connections:status': signedIn });
    const { container } = accountOf(personal);
    await within(container).findByLabelText('Connected');
    expect(partsOf(container)).toStrictEqual([
      dot('Connected', 'text-positive'),
      auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
      name('Pessoal', 'text-text'),
      spacer,
      mcps,
      tester(false),
      remover,
    ]);
  });

  test('[STACOC-BUS-U03] a subscription signed out shows why and offers to sign in again', async () => {
    mainAnswering({ 'connections:status': signedOut });
    const { container, actions } = accountOf(personal);
    const view = within(container);
    fireEvent.click(await view.findByLabelText('Sign in again'));
    expect(partsOf(container)).toStrictEqual([
      dot('Faça login.', 'text-danger'),
      auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
      name('Pessoal', 'text-text'),
      spacer,
      relogin,
      mcps,
      tester(true),
      remover,
    ]);
    expect(actions).toStrictEqual([['reconnect', personal]]);
  });

  test('[STACOC-BUS-U04] an API key signed out shows the key and does not offer to sign in', async () => {
    mainAnswering({
      'connections:status': ok({ id: 'work', signedIn: false, detail: 'Chave inválida.' }),
    });
    const { container } = accountOf(work);
    await within(container).findByLabelText('Chave inválida.');
    expect(partsOf(container)).toStrictEqual([
      dot('Chave inválida.', 'text-danger'),
      auth('key', 'lucide-key-round'),
      name('Trabalho', 'text-text'),
      spacer,
      mcps,
      tester(true),
      remover,
    ]);
  });

  test('[STACOC-BUS-U05] Test spins while testing and, when it works, shows a check', async () => {
    const reply = held();
    const calls = mainAnswering({
      'connections:status': signedIn,
      'connections:test': reply.answer,
    });
    const { container } = accountOf(personal);
    const view = within(container);
    await view.findByLabelText('Connected');
    fireEvent.click(view.getByLabelText('Test'));
    expect(partsOf(container)).toStrictEqual([
      dot('Connected', 'text-positive'),
      auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
      name('Pessoal', 'text-text'),
      spacer,
      mcps,
      tester(true, 'loading'),
      remover,
    ]);
    reply.release(ok({ id: 'personal', reply: 'oi' }));
    await waitFor(() =>
      expect(partsOf(container)).toStrictEqual([
        dot('Connected', 'text-positive'),
        auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
        name('Pessoal', 'text-text'),
        spacer,
        checked,
        mcps,
        tester(false),
        remover,
      ]),
    );
    expect(calls).toStrictEqual([
      { channel: 'connections:status', input: { id: 'personal' } },
      { channel: 'connections:test', input: { id: 'personal' } },
    ]);
  });

  test('[STACOC-BUS-U06] a failed test shows its message on the right, where the check would be', async () => {
    mainAnswering({
      'connections:status': signedIn,
      'connections:test': fail({ code: 'test-failed', message: 'Sem créditos.' }),
    });
    const { container } = accountOf(personal);
    const view = within(container);
    await view.findByLabelText('Connected');
    fireEvent.click(view.getByLabelText('Test'));
    await view.findByText('Sem créditos.');
    expect(partsOf(container)).toStrictEqual([
      dot('Connected', 'text-positive'),
      auth(SUBSCRIPTION, 'lucide-user-round lucide-user-2'),
      name('Pessoal', 'text-text'),
      spacer,
      name('Sem créditos.', 'text-danger'),
      mcps,
      tester(false),
      remover,
    ]);
  });

  test('[STACOC-BUS-U07] Remove hands the id of the account to onRemove', () => {
    mainAnswering({ 'connections:status': new Promise(() => {}) });
    const { container, actions } = accountOf(work);
    fireEvent.click(within(container).getByLabelText('Remove'));
    expect(actions).toStrictEqual([['remove', 'work']]);
  });

  test('[STACOC-BUS-U08] MCP servers hands the account to onMcps', () => {
    mainAnswering({ 'connections:status': new Promise(() => {}) });
    const { container, actions } = accountOf(work);
    fireEvent.click(within(container).getByLabelText('MCP servers'));
    expect(actions).toStrictEqual([['mcps', work]]);
  });
});

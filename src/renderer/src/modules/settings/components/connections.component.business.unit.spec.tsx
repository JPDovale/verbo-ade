import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { ConnectionsComponent } from './connections.component';

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o processo principal respondendo por canal e anotando cada chamada. */
function mainAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.imago = bridgeOf(imagoContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

/** O navegador do sistema: anota cada página aberta. */
function browserOpening(): string[] {
  const opened: string[] = [];
  window.open = (url?: string | URL) => {
    opened.push(String(url));
    return null;
  };
  return opened;
}

/** As partes da lista, na ordem: o texto de cada filho da pilha. */
function partsOf(container: HTMLElement) {
  return Array.from(container.firstElementChild?.children ?? []).map((part) => part.textContent);
}

/** As chamadas, sem as de status (cada conta pergunta a sua). */
function withoutStatus(calls: readonly Call[]) {
  return calls.filter((call) => call.channel !== 'connections:status');
}

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const signedOut = ok({ id: 'personal', signedIn: false, detail: 'Fora.' });
const list = { channel: 'connections:list', input: {} } as const;

describe('ConnectionsComponent', () => {
  test('[STCNSC-BUS-U01] shows nothing while the accounts have not come', () => {
    mainAnswering({ 'connections:list': new Promise(() => {}) });
    const { container } = render(<ConnectionsComponent />);
    expect(container.innerHTML).toBe('<div class="flex flex-col gap-2 items-stretch"></div>');
  });

  test('[STCNSC-BUS-U02] shows why the accounts did not come', async () => {
    mainAnswering({
      'connections:list': fail({ code: 'connections-unreadable', message: 'Sem pasta.' }),
    });
    const { container } = render(<ConnectionsComponent />);
    await within(container).findByText('Sem pasta.');
    expect(container.innerHTML).toBe(
      '<div class="flex flex-col gap-2 items-stretch"><p class="text-xs text-danger">Sem pasta.</p></div>',
    );
  });

  test('[STCNSC-BUS-U03] shows Claude Code and then Codex, each with its own accounts', async () => {
    mainAnswering({
      'connections:list': ok({ connections: [work, personal] }),
      'connections:status': new Promise(() => {}),
    });
    const { container } = render(<ConnectionsComponent />);
    await within(container).findByText('Trabalho');
    expect(partsOf(container)).toStrictEqual([
      'Claude CodeVerificandoPessoal',
      'CodexVerificandoTrabalho',
    ]);
  });

  test('[STCNSC-BUS-U04] Conectar creates the account, reloads the list and follows the login in the dialog', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [] }),
      'connections:status': new Promise(() => {}),
      'connections:add': ok({
        ...work,
        id: 'assinatura',
        label: 'Assinatura',
        auth: 'subscription',
      }),
      'connections:login': ok({
        id: 'assinatura',
        url: 'https://openai.com/login',
        needsCode: false,
      }),
      'connections:finish': new Promise(() => {}),
    };
    const calls = mainAnswering(answers);
    const opened = browserOpening();
    const { container } = render(<ConnectionsComponent />);
    const view = within(container);
    await view.findByText('Codex');
    answers['connections:list'] = ok({
      connections: [{ ...work, id: 'assinatura', label: 'Assinatura', auth: 'subscription' }],
    });
    fireEvent.click(
      within(view.getByText('Codex').closest('section') ?? container).getByText('Conectar'),
    );
    await view.findByText('Continue no navegador');
    expect(view.getByRole('dialog').getAttribute('aria-label')).toBe('Conectar Codex');
    expect(await view.findByText('Assinatura')).toBeInstanceOf(HTMLSpanElement);
    expect(opened).toStrictEqual(['https://openai.com/login']);
    expect(withoutStatus(calls)).toStrictEqual([
      list,
      {
        channel: 'connections:add',
        input: { provider: 'codex', auth: 'subscription', label: 'Assinatura' },
      },
      list,
      { channel: 'connections:login', input: { id: 'assinatura' } },
      { channel: 'connections:finish', input: { id: 'assinatura' } },
    ]);
  });

  test('[STCNSC-BUS-U05] Remover removes the account and reloads the list without it', async () => {
    const answers: Record<string, unknown> = {
      'connections:list': ok({ connections: [personal, work] }),
      'connections:status': new Promise(() => {}),
      'connections:remove': ok({ id: 'work' }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(<ConnectionsComponent />);
    const view = within(container);
    await view.findByText('Trabalho');
    answers['connections:list'] = ok({ connections: [personal] });
    fireEvent.click(view.getAllByLabelText('Remover')[1] ?? container);
    await waitFor(() => expect(view.queryByText('Trabalho')).toBe(null));
    expect(partsOf(container)).toStrictEqual(['Claude CodeVerificandoPessoal', 'CodexConectar']);
    expect(withoutStatus(calls)).toStrictEqual([
      list,
      { channel: 'connections:remove', input: { id: 'work' } },
      list,
    ]);
  });

  test('[STCNSC-BUS-U06] Entrar de novo signs the account in again in the dialog', async () => {
    const calls = mainAnswering({
      'connections:list': ok({ connections: [personal] }),
      'connections:status': signedOut,
      'connections:login': new Promise(() => {}),
    });
    const { container } = render(<ConnectionsComponent />);
    const view = within(container);
    fireEvent.click(await view.findByLabelText('Entrar de novo'));
    expect(view.getByRole('dialog').getAttribute('aria-label')).toBe('Conectar Claude Code');
    expect(view.getByText('Abrindo o login…').nodeName).toBe('P');
    expect(withoutStatus(calls)).toStrictEqual([
      list,
      { channel: 'connections:login', input: { id: 'personal' } },
    ]);
  });
});

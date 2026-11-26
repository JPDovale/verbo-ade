import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { PanelComponent } from './panel.component';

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

/** As partes da seção, na ordem: o texto de cada filho da pilha (e a classe dela). */
function sectionOf(container: HTMLElement) {
  const stack = within(container).getByText('Configurações').closest('.gap-8');
  return {
    className: stack?.className,
    parts: Array.from(stack?.children ?? []).map((part) => part.textContent),
  };
}

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const STACK = 'flex flex-col gap-8 items-start';
const HEADER =
  'ConfiguraçõesOs harnesses que rodam os agentes. Cada conta roda isolada, na sua própria pasta: dá para ter mais de uma conta do mesmo harness.';
const FORM = 'Claude CodeCodexAssinaturaAPI keyRótuloAdicionar conta';
const answers = {
  'connections:status': new Promise(() => {}),
  'system:versions': new Promise(() => {}),
};

describe('PanelComponent', () => {
  test('[STPANC-BUS-U01] shows the header, the form, that it is loading the accounts and the versions', () => {
    mainAnswering({ ...answers, 'connections:list': new Promise(() => {}) });
    const { container } = render(<PanelComponent />);
    expect(sectionOf(container)).toStrictEqual({
      className: STACK,
      parts: [HEADER, FORM, 'Carregando contas…', 'Carregando versões…'],
    });
    expect(within(container).getByText('Configurações').className).toBe(
      'text-lg font-bold text-text',
    );
    expect(within(container).getByText('Carregando contas…').className).toBe(
      'text-base font-semibold text-muted',
    );
  });

  test('[STPANC-BUS-U02] shows why the accounts did not come', async () => {
    mainAnswering({
      ...answers,
      'connections:list': fail({ code: 'connections-unreadable', message: 'Sem pasta.' }),
    });
    const { container } = render(<PanelComponent />);
    const reason = await within(container).findByText('Sem pasta.');
    expect(reason.className).toBe('text-base font-semibold text-muted');
    expect(sectionOf(container).parts).toStrictEqual([
      HEADER,
      FORM,
      'Sem pasta.',
      'Carregando versões…',
    ]);
  });

  test('[STPANC-BUS-U03] shows a card per account, between the form and the versions', async () => {
    mainAnswering({ ...answers, 'connections:list': ok({ connections: [personal, work] }) });
    const { container } = render(<PanelComponent />);
    await within(container).findByText('Trabalho');
    expect(sectionOf(container).parts).toStrictEqual([
      HEADER,
      FORM,
      'PessoalClaude CodeAssinaturaVerificando…TestarRemover',
      'TrabalhoCodexAPI keyVerificando…TestarRemover',
      'Carregando versões…',
    ]);
  });

  test('[STPANC-BUS-U04] adding an account reloads the list with it', async () => {
    const live: Record<string, unknown> = {
      ...answers,
      'connections:list': ok({ connections: [] }),
      'connections:add': ok(personal),
    };
    const calls = mainAnswering(live);
    const { container } = render(<PanelComponent />);
    const view = within(container);
    await waitFor(() => expect(calls).toHaveLength(2));
    live['connections:list'] = ok({ connections: [personal] });
    fireEvent.change(view.getByLabelText('Rótulo'), { target: { value: 'Pessoal' } });
    fireEvent.click(view.getByText('Adicionar conta'));
    await view.findByText('Pessoal');
    expect(calls.filter((call) => call.channel.startsWith('connections:'))).toStrictEqual([
      { channel: 'connections:list', input: {} },
      {
        channel: 'connections:add',
        input: { provider: 'claude-code', auth: 'subscription', label: 'Pessoal' },
      },
      { channel: 'connections:list', input: {} },
      { channel: 'connections:status', input: { id: 'personal' } },
    ]);
  });

  test('[STPANC-BUS-U05] removing an account removes it by id and reloads the list without it', async () => {
    const live: Record<string, unknown> = {
      ...answers,
      'connections:list': ok({ connections: [personal, work] }),
      'connections:remove': ok({ id: 'work' }),
    };
    const calls = mainAnswering(live);
    const { container } = render(<PanelComponent />);
    const view = within(container);
    const card = (await view.findByText('Trabalho')).closest('section');
    live['connections:list'] = ok({ connections: [personal] });
    fireEvent.click(within(card ?? container).getByText('Remover'));
    await waitFor(() => expect(view.queryByText('Trabalho')).toBe(null));
    expect(view.getByText('Pessoal').nodeName).toBe('P');
    expect(calls.filter((call) => !call.channel.endsWith(':status'))).toStrictEqual([
      { channel: 'system:versions', input: {} },
      { channel: 'connections:list', input: {} },
      { channel: 'connections:remove', input: { id: 'work' } },
      { channel: 'connections:list', input: {} },
    ]);
  });
});

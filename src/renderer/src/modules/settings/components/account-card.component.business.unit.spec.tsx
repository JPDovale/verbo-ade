import { fireEvent, render, waitFor, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { imagoContracts } from '../../../../../shared/bridge/imago.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { fail, ok } from '../../../../../shared/kernel/result';
import { AccountCardComponent } from './account-card.component';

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

/** O cartão como quem usa o app o vê: a moldura, os textos e etiquetas, e os botões. */
function cardOf(container: HTMLElement) {
  const card = container.firstElementChild;
  return {
    layout: [card, ...Array.from(card?.children ?? [])].map((element) => element?.className),
    texts: Array.from(container.querySelectorAll('p, span')).map((element) => ({
      text: element.textContent,
      className: element.className,
    })),
    buttons: within(container)
      .getAllByRole('button')
      .map((button) => ({
        text: button.textContent,
        disabled: button.hasAttribute('disabled'),
        icon: button.querySelector('svg')?.getAttribute('class'),
        className: button.className,
      })),
  };
}

const BADGE = 'rounded-full border px-2 py-0.5 text-xs font-semibold';
const BUTTON =
  'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-semibold transition disabled:opacity-40';
const CARD = 'flex flex-col gap-3 rounded-lg border border-border bg-surface p-4';
const ROW = 'flex flex-row gap-2 items-center';
const detail = (text: string) => ({ text, className: 'text-sm font-semibold text-muted' });
const login = (disabled: boolean) => ({
  text: 'Fazer login',
  disabled,
  icon: 'lucide lucide-log-in size-3.5',
  className: `${BUTTON} bg-accent text-background hover:opacity-90`,
});
const testing = (disabled: boolean) => ({
  text: 'Testar',
  disabled,
  icon: 'lucide lucide-play size-3.5',
  className: `${BUTTON} border border-border text-text hover:bg-surface-raised`,
});
const remove = {
  text: 'Remover',
  disabled: false,
  icon: 'lucide lucide-trash lucide-trash-2 size-3.5',
  className: `${BUTTON} border border-border text-muted hover:border-danger hover:text-danger`,
};

const personal = {
  id: 'personal',
  provider: 'claude-code',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;
const signedOut = { id: 'personal', signedIn: false, detail: 'Faça login no Claude Code.' };
const signedIn = { id: 'personal', signedIn: true, detail: 'Logado como ana@exemplo.com.' };

describe('AccountCardComponent', () => {
  test('[STACCC-BUS-U01] while the status is being checked, shows the account and Verificando…', () => {
    const calls = mainAnswering({ 'connections:status': new Promise(() => {}) });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    expect(cardOf(container)).toStrictEqual({
      layout: [CARD, ROW, ROW],
      texts: [
        { text: 'Pessoal', className: 'text-base font-semibold text-text' },
        { text: 'Claude Code', className: `${BADGE} border-border text-muted` },
        { text: 'Assinatura', className: `${BADGE} border-border text-muted` },
        { text: 'Verificando…', className: `${BADGE} border-border text-muted` },
      ],
      buttons: [testing(false), remove],
    });
    expect(calls).toStrictEqual([{ channel: 'connections:status', input: { id: 'personal' } }]);
  });

  test('[STACCC-BUS-U02] a signed-in account is Conectada, with the detail and no login', async () => {
    mainAnswering({ 'connections:status': ok(signedIn) });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    await within(container).findByText('Conectada');
    expect(cardOf(container)).toStrictEqual({
      layout: [CARD, ROW, 'text-sm font-semibold text-muted', ROW],
      texts: [
        { text: 'Pessoal', className: 'text-base font-semibold text-text' },
        { text: 'Claude Code', className: `${BADGE} border-border text-muted` },
        { text: 'Assinatura', className: `${BADGE} border-border text-muted` },
        { text: 'Conectada', className: `${BADGE} border-success text-success` },
        detail('Logado como ana@exemplo.com.'),
      ],
      buttons: [testing(false), remove],
    });
  });

  test('[STACCC-BUS-U03] a subscription account not signed in is Não conectada and offers Fazer login', async () => {
    mainAnswering({ 'connections:status': ok(signedOut) });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    await within(container).findByText('Não conectada');
    expect(cardOf(container)).toStrictEqual({
      layout: [CARD, ROW, 'text-sm font-semibold text-muted', ROW],
      texts: [
        { text: 'Pessoal', className: 'text-base font-semibold text-text' },
        { text: 'Claude Code', className: `${BADGE} border-border text-muted` },
        { text: 'Assinatura', className: `${BADGE} border-border text-muted` },
        { text: 'Não conectada', className: `${BADGE} border-warning text-warning` },
        detail('Faça login no Claude Code.'),
      ],
      buttons: [login(false), testing(false), remove],
    });
  });

  test('[STACCC-BUS-U04] an API key account not signed in does not offer Fazer login', async () => {
    mainAnswering({
      'connections:status': ok({ id: 'work', signedIn: false, detail: 'Chave recusada.' }),
    });
    const { container } = render(<AccountCardComponent connection={work} onRemove={() => {}} />);
    await within(container).findByText('Chave recusada.');
    expect(cardOf(container)).toStrictEqual({
      layout: [CARD, ROW, 'text-sm font-semibold text-muted', ROW],
      texts: [
        { text: 'Trabalho', className: 'text-base font-semibold text-text' },
        { text: 'Codex', className: `${BADGE} border-border text-muted` },
        { text: 'API key', className: `${BADGE} border-border text-muted` },
        { text: 'Não conectada', className: `${BADGE} border-warning text-warning` },
        detail('Chave recusada.'),
      ],
      buttons: [testing(false), remove],
    });
  });

  test('[STACCC-BUS-U05] Fazer login logs in, shows how it ended and checks the status again', async () => {
    const answers: Record<string, unknown> = {
      'connections:status': ok(signedOut),
      'connections:login': ok({ id: 'personal', detail: 'Login concluído.' }),
    };
    const calls = mainAnswering(answers);
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    const view = within(container);
    answers['connections:status'] = ok(signedIn);
    fireEvent.click(await view.findByText('Fazer login'));
    await view.findByText('Conectada');
    expect(cardOf(container)).toStrictEqual({
      layout: [
        CARD,
        ROW,
        'text-sm font-semibold text-muted',
        ROW,
        'text-sm font-semibold text-muted',
      ],
      texts: [
        { text: 'Pessoal', className: 'text-base font-semibold text-text' },
        { text: 'Claude Code', className: `${BADGE} border-border text-muted` },
        { text: 'Assinatura', className: `${BADGE} border-border text-muted` },
        { text: 'Conectada', className: `${BADGE} border-success text-success` },
        detail('Logado como ana@exemplo.com.'),
        detail('Login concluído.'),
      ],
      buttons: [testing(false), remove],
    });
    expect(calls).toStrictEqual([
      { channel: 'connections:status', input: { id: 'personal' } },
      { channel: 'connections:login', input: { id: 'personal' } },
      { channel: 'connections:status', input: { id: 'personal' } },
    ]);
  });

  test('[STACCC-BUS-U06] Testar shows the reply of the account', async () => {
    const calls = mainAnswering({
      'connections:status': ok(signedIn),
      'connections:test': ok({ id: 'personal', reply: 'oi' }),
    });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    const view = within(container);
    await view.findByText('Conectada');
    fireEvent.click(view.getByText('Testar'));
    expect((await view.findByText('Resposta: oi')).className).toBe(
      'text-sm font-semibold text-muted',
    );
    await waitFor(() => expect(calls).toHaveLength(3));
    expect(calls.slice(1)).toStrictEqual([
      { channel: 'connections:test', input: { id: 'personal' } },
      { channel: 'connections:status', input: { id: 'personal' } },
    ]);
  });

  test('[STACCC-BUS-U07] a failed test shows the message', async () => {
    mainAnswering({
      'connections:status': ok(signedIn),
      'connections:test': fail({ code: 'test-failed', message: 'Sem créditos.' }),
    });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    const view = within(container);
    await view.findByText('Conectada');
    fireEvent.click(view.getByText('Testar'));
    expect((await view.findByText('Sem créditos.')).nodeName).toBe('P');
  });

  test('[STACCC-BUS-U08] a failed status check shows the message and keeps Verificando…', async () => {
    mainAnswering({
      'connections:status': fail({ code: 'runtime-unknown', message: 'O CLI não respondeu.' }),
    });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    await within(container).findByText('O CLI não respondeu.');
    expect(cardOf(container).texts).toStrictEqual([
      { text: 'Pessoal', className: 'text-base font-semibold text-text' },
      { text: 'Claude Code', className: `${BADGE} border-border text-muted` },
      { text: 'Assinatura', className: `${BADGE} border-border text-muted` },
      { text: 'Verificando…', className: `${BADGE} border-border text-muted` },
      detail('O CLI não respondeu.'),
    ]);
  });

  test('[STACCC-BUS-U09] while logging in, Fazer login and Testar are disabled but Remover is not', async () => {
    mainAnswering({
      'connections:status': ok(signedOut),
      'connections:login': new Promise(() => {}),
    });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    const view = within(container);
    await view.findByText('Fazer login');
    expect(cardOf(container).buttons).toStrictEqual([login(false), testing(false), remove]);
    fireEvent.click(view.getByText('Fazer login'));
    await waitFor(() =>
      expect(cardOf(container).buttons).toStrictEqual([login(true), testing(true), remove]),
    );
  });

  test('[STACCC-BUS-U10] while testing, Testar is disabled', async () => {
    mainAnswering({
      'connections:status': ok(signedIn),
      'connections:test': new Promise(() => {}),
    });
    const { container } = render(
      <AccountCardComponent connection={personal} onRemove={() => {}} />,
    );
    const view = within(container);
    await view.findByText('Conectada');
    fireEvent.click(view.getByText('Testar'));
    await waitFor(() => expect(cardOf(container).buttons).toStrictEqual([testing(true), remove]));
  });

  test('[STACCC-BUS-U11] Remover hands the id of the account to onRemove', () => {
    mainAnswering({ 'connections:status': new Promise(() => {}) });
    const removed: string[] = [];
    const { container } = render(
      <AccountCardComponent connection={work} onRemove={(id) => removed.push(id)} />,
    );
    fireEvent.click(within(container).getByText('Remover'));
    expect(removed).toStrictEqual(['work']);
  });
});

import { fireEvent, render, within } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import { ScriptedMock } from '../../../../../server/shared/providers/harness/mocks/scripted.mock';
import type { Connection, Provider } from '../../../../../shared/schemas/connection.schema';
import { ProviderComponent } from './provider.component';

/** A ponte de verdade, com o processo principal respondendo por canal. */
function mainAnswering(answers: Record<string, unknown>): void {
  window.verbo = bridgeOf(verboContracts, (channel) => Promise.resolve(answers[channel]));
}

/** O harness com as ações anotadas. */
function providerOf(provider: Provider, connections: readonly Connection[]) {
  const actions: unknown[] = [];
  const { container } = render(
    <ProviderComponent
      connections={connections}
      label={ScriptedMock.harnesses.find((harness) => harness.id === provider)?.label ?? provider}
      onConnect={() => actions.push('connect')}
      onReconnect={(connection) => actions.push(['reconnect', connection.id])}
      onRemove={(id) => actions.push(['remove', id])}
      onMcps={(connection) => actions.push(['mcps', connection.id])}
      provider={provider}
    />,
  );
  return { container, actions, view: within(container) };
}

/** As linhas do cartão: o texto de cada uma. */
function rowsOf(container: HTMLElement) {
  return Array.from(container.firstElementChild?.children ?? []).map((row) => row.textContent);
}

/** As partes do topo do cartão: o elemento, o nome, a classe e o texto. */
function headerOf(container: HTMLElement) {
  return Array.from(container.firstElementChild?.firstElementChild?.children ?? []).map((part) => ({
    tag: part.nodeName,
    label: part.getAttribute('aria-label'),
    className: part.getAttribute('class'),
    icon: part.querySelector('svg')?.getAttribute('class'),
    text: part.textContent,
  }));
}

const CARD = 'flex w-full flex-col divide-y divide-line rounded-xl bg-surface';
const brand = (label: string, colour: string) => ({
  tag: 'svg',
  label,
  className: `shrink-0 overflow-visible ${colour} size-7`,
  icon: undefined,
  text: '',
});
const title = (text: string) => ({
  tag: 'SPAN',
  label: null,
  className: 'min-w-0 truncate text-sm text-text',
  icon: undefined,
  text,
});
const spacer = { tag: 'DIV', label: null, className: 'flex-1', icon: undefined, text: '' };
const personal = {
  id: 'personal',
  provider: 'codex',
  label: 'Pessoal',
  auth: 'subscription',
} as const;
const work = { id: 'work', provider: 'codex', label: 'Trabalho', auth: 'api-key' } as const;

describe('ProviderComponent', () => {
  test('[STPRVC-BUS-U01] with no account, is a card with the mark, the name and a Connect button', () => {
    mainAnswering({});
    const { container, actions, view } = providerOf('claude-code', []);
    expect(container.firstElementChild?.className).toBe(CARD);
    expect(headerOf(container)).toStrictEqual([
      brand('Claude Code', 'text-mascot-coral'),
      title('Claude Code'),
      spacer,
      {
        tag: 'BUTTON',
        label: null,
        className:
          'flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:pointer-events-none disabled:opacity-40 border border-line text-text hover:bg-surface',
        icon: 'lucide lucide-plus shrink-0 size-4',
        text: 'Connect',
      },
    ]);
    expect(rowsOf(container)).toStrictEqual(['Claude CodeConnect']);
    fireEvent.click(view.getByText('Connect'));
    expect(actions).toStrictEqual(['connect']);
  });

  test('[STPRVC-BUS-U02] with accounts, offers to connect another one and shows a row per account', async () => {
    mainAnswering({ 'connections:status': ok({ id: 'x', signedIn: false, detail: 'Fora.' }) });
    const { container, actions, view } = providerOf('codex', [personal, work]);
    expect(headerOf(container)).toStrictEqual([
      brand('Codex', 'text-mascot-indigo'),
      title('Codex'),
      spacer,
      {
        tag: 'BUTTON',
        label: 'Connect another account',
        className:
          'no-drag flex shrink-0 items-center justify-center transition-colors disabled:pointer-events-none disabled:opacity-40 size-8 rounded-md text-faint hover:bg-line hover:text-text',
        icon: 'lucide lucide-plus shrink-0 size-4',
        text: '',
      },
    ]);
    expect(rowsOf(container)).toStrictEqual(['Codex', 'CheckingPessoal', 'CheckingTrabalho']);
    fireEvent.click(view.getByLabelText('Connect another account'));
    fireEvent.click(await view.findByLabelText('Sign in again'));
    fireEvent.click(view.getAllByLabelText('Remove')[1] ?? container);
    expect(actions).toStrictEqual(['connect', ['reconnect', 'personal'], ['remove', 'work']]);
  });
});

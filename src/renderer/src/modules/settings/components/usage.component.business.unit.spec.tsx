import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'vitest';
import { verboContracts } from '../../../../../shared/bridge/verbo.bridge';
import { bridgeOf } from '../../../../../shared/kernel/bridge';
import { ok } from '../../../../../shared/kernel/result';
import type { AccountUsage } from '../../../../../shared/schemas/connection.schema';
import type { TokenCount, TokensSummary } from '../../../../../shared/schemas/tokens.schema';
import { UsageComponent } from './usage.component';

afterEach(cleanup);

interface Call {
  readonly channel: string;
  readonly input: unknown;
}

/** A ponte de verdade, com o servidor respondendo por canal e anotando cada chamada. */
function serverAnswering(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  window.verbo = bridgeOf(verboContracts, (channel, input) => {
    calls.push({ channel, input });
    return Promise.resolve(answers[channel]);
  });
  return calls;
}

const codex: AccountUsage = {
  connection: 'codex-trabalho',
  provider: 'codex',
  label: 'Trabalho',
  status: 'warning',
  plan: 'plus',
  windows: [{ kind: 'weekly', used: 91 }],
};

/** Tokens com a entrada (com o cache) e a saída dadas. */
function spent(input: number, output: number): TokenCount {
  return { input, cacheRead: Math.floor(input / 2), cacheWrite: 0, output };
}

const SUMMARY: TokensSummary = {
  total: spent(11_000, 1500),
  days: [
    {
      day: '2026-12-07',
      accounts: [{ key: 'claude-casa', label: 'Casa', tokens: spent(4000, 500) }],
    },
    {
      day: '2026-12-08',
      accounts: [
        { key: 'claude-casa', label: 'Casa', tokens: spent(5000, 500) },
        { key: 'codex-trabalho', label: 'Trabalho', tokens: spent(2000, 500) },
      ],
    },
  ],
  accounts: [
    { key: 'claude-casa', label: 'Casa', provider: 'claude-code', tokens: spent(9000, 1000) },
    { key: 'codex-trabalho', label: 'Trabalho', provider: 'codex', tokens: spent(2000, 500) },
  ],
  agents: [
    { key: 'revisor', label: 'Revisor', tokens: spent(8000, 1000) },
    { key: '', label: '', tokens: spent(3000, 500) },
  ],
  models: [{ key: 'claude-opus-5-5', label: 'claude-opus-5-5', tokens: spent(11_000, 1500) }],
  projects: [
    { key: '/loja', label: 'Loja', tokens: spent(10_000, 1000) },
    { key: '', label: '', tokens: spent(1000, 500) },
  ],
};

const EMPTY: TokensSummary = {
  total: spent(0, 0),
  days: [],
  accounts: [],
  agents: [],
  models: [],
  projects: [],
};

/** As linhas de um gráfico de barras, pelo que cada uma diz a quem não a vê. */
function rowsOf(view: ReturnType<typeof within>, title: string): (string | null)[] {
  return within(view.getByRole('figure', { name: title }))
    .getAllByRole('button')
    .map((row) => row.getAttribute('aria-label'));
}

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** O pedido do uso de um período, no fuso da máquina. */
const summaryOf = (days: number): Call => ({
  channel: 'tokens:summary',
  input: { days, timeZone },
});

describe('UsageComponent (settings)', () => {
  test('[STUSGC-BUS-U01] shows the plan of each account, the tokens per day in lines and the bars by account, agent, model and project', async () => {
    document.documentElement.lang = 'en';
    serverAnswering({
      'connections:usage': ok({ accounts: [codex] }),
      'tokens:summary': ok(SUMMARY),
    });
    const view = within(render(<UsageComponent />).container);
    expect((await view.findByText('plus plan')).tagName).toBe('SPAN');
    expect(view.getByText('91%').tagName).toBe('SPAN');
    await view.findByRole('figure', { name: 'Tokens per day' });
    expect(
      within(view.getByRole('figure', { name: 'Tokens per day' })).getAllByRole('button'),
    ).toHaveLength(2);
    expect(rowsOf(view, 'By account')).toStrictEqual([
      'Casa: 10,000 tokens',
      'Trabalho: 2,500 tokens',
    ]);
    expect(rowsOf(view, 'By agent')).toStrictEqual([
      'Revisor: 9,000 tokens',
      'No agent: 3,500 tokens',
    ]);
    expect(rowsOf(view, 'By model')).toStrictEqual(['claude-opus-5-5: 12,500 tokens']);
    expect(rowsOf(view, 'By project')).toStrictEqual([
      'Loja: 11,000 tokens',
      'No project: 1,500 tokens',
    ]);
  });

  test('[STUSGC-BUS-U02] starts on 30 days; another period asks the server again for it', async () => {
    document.documentElement.lang = 'en';
    const calls = serverAnswering({
      'connections:usage': ok({ accounts: [] }),
      'tokens:summary': ok(SUMMARY),
    });
    const view = within(render(<UsageComponent />).container);
    await view.findByRole('figure', { name: 'Tokens per day' });
    expect(
      ['7 days', '30 days', '90 days'].map((name) =>
        view.getByRole('button', { name }).getAttribute('aria-pressed'),
      ),
    ).toStrictEqual(['false', 'true', 'false']);
    fireEvent.click(view.getByRole('button', { name: '7 days' }));
    await waitFor(() =>
      expect(calls.filter(({ channel }) => channel === 'tokens:summary')).toStrictEqual([
        summaryOf(30),
        summaryOf(7),
      ]),
    );
    expect(view.getByRole('button', { name: '7 days' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('[STUSGC-BUS-U03] a period with no tokens says so, with no charts; no account with a plan says so too', async () => {
    document.documentElement.lang = 'pt';
    serverAnswering({
      'connections:usage': ok({ accounts: [] }),
      'tokens:summary': ok(EMPTY),
    });
    const view = within(render(<UsageComponent />).container);
    expect((await view.findByText('Nenhum token gravado no período.')).tagName).toBe('P');
    expect(view.getByText('Nenhuma conta conectada informa o uso do plano.').tagName).toBe('P');
    expect(view.queryByRole('figure')).toBe(null);
    document.documentElement.lang = 'en';
  });
});

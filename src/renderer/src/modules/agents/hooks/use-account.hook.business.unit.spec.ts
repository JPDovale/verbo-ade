import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { AppError } from '../../../../../shared/kernel/error';
import type { Connection } from '../../../../../shared/schemas/connection.schema';
import type { Seats } from '../../projects/hooks/use-seats.hook';
import { useAccount } from './use-account.hook';

const claude = { provider: 'claude-code', auth: 'subscription' } as const;
const CASA: Connection = { ...claude, id: 'claude-casa', label: 'Casa' };
const OBRA: Connection = { ...claude, id: 'claude-obra', label: 'Obra' };
const CODEX: Connection = { provider: 'codex', auth: 'subscription', id: 'codex', label: 'Codex' };

interface Machine {
  readonly accounts?: Readonly<Record<string, string>>;
  /** Cada conta gravada fica anotada aqui. */
  readonly picked?: string[];
  readonly person?: string | null;
  readonly refusal?: AppError;
}

/** O arquivo da pessoa e as contas da máquina. */
function seatsOf(
  connections: readonly Connection[],
  { accounts = {}, picked = [], person = 'ana', refusal }: Machine = {},
): Seats {
  return {
    mine: {
      state: { status: 'ready', person, runtimes: {}, accounts },
      choose: async () => {},
      pick: (agent, connection) => {
        picked.push(`${agent}:${connection ?? ''}`);
        return Promise.resolve(refusal);
      },
    },
    connections,
    all: [],
    pending: [],
  };
}

describe('useAccount', () => {
  test('[AGACNT-BUS-U01] with more than one account of the provider and none saved, it is pending until one is chosen and saved', async () => {
    const picked: string[] = [];
    const seats = seatsOf([CASA, OBRA], { picked });
    const { result } = renderHook(() => useAccount('vega', 'claude-code', '/loja', seats));
    expect(result.current.pending).toBe(true);
    expect(result.current.accounts?.account).toBe(undefined);
    act(() => result.current.accounts?.chooseAccount('claude-obra'));
    expect(result.current.pending).toBe(false);
    expect(result.current.dirty).toBe(true);
    expect(await act(() => result.current.save())).toBe(undefined);
    expect(picked).toStrictEqual(['vega:claude-obra']);
    expect(result.current.dirty).toBe(false);
  });

  test('[AGACNT-BUS-U02] the saved account comes chosen, and with a single account of the provider that one', () => {
    const saved = renderHook(() =>
      useAccount(
        'vega',
        'claude-code',
        '/loja',
        seatsOf([CASA, OBRA], { accounts: { vega: 'claude-obra' } }),
      ),
    );
    expect(saved.result.current.accounts?.account).toBe('claude-obra');
    const only = renderHook(() =>
      useAccount('vega', 'claude-code', '/loja', seatsOf([CASA, CODEX])),
    );
    expect(only.result.current.accounts?.account).toBe('claude-casa');
    expect(only.result.current.pending).toBe(false);
  });

  test('[AGACNT-BUS-U03] without an account of the provider it is missing; outside a project or without the person there is nothing to choose', () => {
    const missing = renderHook(() => useAccount('vega', 'claude-code', '/loja', seatsOf([CODEX])));
    expect(missing.result.current.missing).toBe(true);
    const outside = renderHook(() =>
      useAccount('vega', 'claude-code', undefined, seatsOf([CASA, OBRA])),
    );
    expect(outside.result.current.accounts).toBe(undefined);
    expect(outside.result.current.pending).toBe(false);
    const nobody = renderHook(() =>
      useAccount('vega', 'claude-code', '/loja', seatsOf([CASA, OBRA], { person: null })),
    );
    expect(nobody.result.current.accounts).toBe(undefined);
  });

  test('[AGACNT-BUS-U04] a refused save gives the error and keeps the choice; discarding goes back to the saved one', async () => {
    const picked: string[] = [];
    const seats = seatsOf([CASA, OBRA], {
      accounts: { vega: 'claude-casa' },
      picked,
      refusal: { code: 'not-found', message: 'Não há conta "claude-obra".' },
    });
    const { result } = renderHook(() => useAccount('vega', 'claude-code', '/loja', seats));
    expect(await act(() => result.current.save())).toBe(undefined);
    expect(picked).toStrictEqual([]);
    act(() => result.current.accounts?.chooseAccount('claude-obra'));
    expect(await act(() => result.current.save())).toBe('Não há conta "claude-obra".');
    expect(result.current.accounts?.account).toBe('claude-obra');
    act(() => result.current.discard());
    expect(result.current.accounts?.account).toBe('claude-casa');
    expect(result.current.dirty).toBe(false);
  });
});

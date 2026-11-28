import { describe, expect, test } from 'vitest';
import { seatOf } from './seat';

const ACCOUNTS = [
  { id: 'claude-pessoal', provider: 'claude-code' },
  { id: 'claude-trabalho', provider: 'claude-code' },
  { id: 'codex', provider: 'codex' },
] as const;

describe('seatOf', () => {
  test('[SEAT-BUS-U01] the only account of the provider is ready without a choice', () => {
    expect(seatOf('codex', ACCOUNTS)).toStrictEqual({
      status: 'ready',
      connection: 'codex',
    });
  });

  test('[SEAT-BUS-U02] more than one account of the provider and no choice is pending, with the options', () => {
    expect(seatOf('claude-code', ACCOUNTS)).toStrictEqual({
      status: 'pending',
      options: ['claude-pessoal', 'claude-trabalho'],
    });
  });

  test('[SEAT-BUS-U03] the chosen account of the provider is ready', () => {
    expect(seatOf('claude-code', ACCOUNTS, 'claude-trabalho')).toStrictEqual({
      status: 'ready',
      connection: 'claude-trabalho',
    });
  });

  test('[SEAT-BUS-U04] a choice of another provider, or that is gone, does not count', () => {
    expect(seatOf('claude-code', ACCOUNTS, 'codex')).toStrictEqual({
      status: 'pending',
      options: ['claude-pessoal', 'claude-trabalho'],
    });
    expect(seatOf('codex', ACCOUNTS, 'codex-antiga')).toStrictEqual({
      status: 'ready',
      connection: 'codex',
    });
  });

  test('[SEAT-BUS-U05] without an account of the provider, it is missing', () => {
    expect(seatOf('codex', [], 'codex')).toStrictEqual({ status: 'missing' });
  });
});

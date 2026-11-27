import { describe, expect, test } from 'vitest';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from './mcps.repository';

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: { GITHUB_TOKEN: 'ghp-1' },
};

const denied = { code: 'denied', message: 'Sem chaveiro.' };

describe('McpsRepository', () => {
  test('[CNMCPR-BUS-U01] without a secret the account has no server', () => {
    expect(new McpsRepository(new MemoryMock()).list('codex-trabalho')).toStrictEqual({
      ok: true,
      value: [],
    });
  });

  test('[CNMCPR-BUS-U02] saves the servers of the account as one encrypted secret and reads them back', () => {
    const secrets = new MemoryMock();
    const mcps = new McpsRepository(secrets);
    expect(mcps.save('codex-trabalho', [GITHUB])).toStrictEqual({ ok: true, value: [GITHUB] });
    expect(secrets.read('mcp-codex-trabalho')).toStrictEqual({
      ok: true,
      value: JSON.stringify([GITHUB]),
    });
    expect(mcps.list('codex-trabalho')).toStrictEqual({ ok: true, value: [GITHUB] });
  });

  test('[CNMCPR-BUS-U03] no servers removes the secret', () => {
    const secrets = new MemoryMock({ 'mcp-codex-trabalho': JSON.stringify([GITHUB]) });
    expect(new McpsRepository(secrets).save('codex-trabalho', [])).toStrictEqual({
      ok: true,
      value: [],
    });
    expect(secrets.read('mcp-codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "mcp-codex-trabalho".' },
    });
  });

  test('[CNMCPR-BUS-U04] a keyring that fails, or servers repeating a name, fail', () => {
    expect(
      new McpsRepository(new MemoryMock({}, { read: denied })).list('codex-trabalho'),
    ).toStrictEqual({ ok: false, error: denied });
    expect(
      new McpsRepository(new MemoryMock({}, { save: denied })).save('codex-trabalho', [GITHUB]),
    ).toStrictEqual({ ok: false, error: denied });
    const twice = new MemoryMock({ 'mcp-codex-trabalho': JSON.stringify([GITHUB, GITHUB]) });
    expect(new McpsRepository(twice).list('codex-trabalho')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-mcps',
        message: 'Os MCPs de codex-trabalho: (raiz): Dois servidores MCP com o mesmo nome.',
      },
    });
  });
});

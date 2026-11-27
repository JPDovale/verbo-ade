import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';
import { McpsRepository } from '../repositories/mcps.repository';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta privada com duas contas: uma por assinatura e uma com API key. */
function privateDir(): { dir: string; registry: RegistryRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-account-'));
  dirs.push(dir);
  const registry = new RegistryRepository(new FsAdapter(dir));
  registry.add({
    id: 'claude-code-pessoal',
    provider: 'claude-code',
    label: 'Pessoal',
    auth: 'subscription',
  });
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  return { dir, registry };
}

const denied = { code: 'denied', message: 'Sem permissão.' };

/** Um servidor MCP por HTTP, com o token no cabeçalho. */
const LINEAR = {
  name: 'linear',
  transport: 'http' as const,
  url: 'https://mcp.linear.app/mcp',
  headers: { Authorization: 'Bearer lin-1' },
};

describe('AccountService', () => {
  test('[CNACCS-BUS-U01] prepares the home and the workspace of a subscription account, without reading a key', () => {
    const { dir, registry } = privateDir();
    const secrets = new MemoryMock({ 'claude-code-pessoal': 'sk-perdida' }, { read: denied });
    const service = new AccountService(
      registry,
      secrets,
      new FsAdapter(dir),
      new McpsRepository(new MemoryMock()),
    );
    expect(service.execute('claude-code-pessoal')).toStrictEqual({
      ok: true,
      value: {
        connection: {
          id: 'claude-code-pessoal',
          provider: 'claude-code',
          label: 'Pessoal',
          auth: 'subscription',
        },
        environment: {
          home: join(dir, 'connections', 'claude-code-pessoal', 'home'),
          apiKey: undefined,
        },
        workspace: join(dir, 'connections', 'claude-code-pessoal', 'workspace'),
        mcp: [],
      },
    });
    expect(existsSync(join(dir, 'connections', 'claude-code-pessoal', 'home'))).toBe(true);
    expect(existsSync(join(dir, 'connections', 'claude-code-pessoal', 'workspace'))).toBe(true);
  });

  test('[CNACCS-BUS-U02] an api-key account carries its key in the environment, and its MCP servers', () => {
    const { dir, registry } = privateDir();
    const secrets = new MemoryMock({
      'codex-trabalho': 'sk-1',
      'mcp-codex-trabalho': JSON.stringify([LINEAR]),
    });
    const service = new AccountService(
      registry,
      secrets,
      new FsAdapter(dir),
      new McpsRepository(secrets),
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({
      ok: true,
      value: {
        connection: { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
        environment: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
        workspace: join(dir, 'connections', 'codex-trabalho', 'workspace'),
        mcp: [LINEAR],
      },
    });
  });

  test('[CNACCS-BUS-U07] MCP servers that no longer make sense fail the account', () => {
    const { dir, registry } = privateDir();
    const secrets = new MemoryMock({
      'codex-trabalho': 'sk-1',
      'mcp-codex-trabalho': JSON.stringify([{ name: 'linear', transport: 'ftp' }]),
    });
    const service = new AccountService(
      registry,
      secrets,
      new FsAdapter(dir),
      new McpsRepository(secrets),
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-mcps',
        message:
          "Os MCPs de codex-trabalho: 0.transport: Invalid discriminator value. Expected 'stdio' | 'http'",
      },
    });
  });

  test('[CNACCS-BUS-U03] an api-key account whose key is gone fails', () => {
    const { dir, registry } = privateDir();
    const service = new AccountService(
      registry,
      new MemoryMock(),
      new FsAdapter(dir),
      new McpsRepository(new MemoryMock()),
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "codex-trabalho".' },
    });
  });

  test('[CNACCS-BUS-U04] an unknown account fails before any folder is created', () => {
    const { dir, registry } = privateDir();
    const service = new AccountService(
      registry,
      new MemoryMock(),
      new FsAdapter(dir),
      new McpsRepository(new MemoryMock()),
    );
    expect(service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect(existsSync(join(dir, 'connections'))).toBe(false);
  });

  test('[CNACCS-BUS-U05] fails when the home folder cannot be prepared, before the workspace', () => {
    const { dir, registry } = privateDir();
    const folders = new FaultyMock(new FsAdapter(dir), {
      'connections/codex-trabalho/home': denied,
    });
    const service = new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      folders,
      new McpsRepository(new MemoryMock()),
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: denied });
    expect(existsSync(join(dir, 'connections', 'codex-trabalho', 'workspace'))).toBe(false);
  });

  test('[CNACCS-BUS-U06] fails when the workspace cannot be prepared', () => {
    const { dir, registry } = privateDir();
    const folders = new FaultyMock(new FsAdapter(dir), {
      'connections/codex-trabalho/workspace': denied,
    });
    const service = new AccountService(
      registry,
      new MemoryMock({ 'codex-trabalho': 'sk-1' }),
      folders,
      new McpsRepository(new MemoryMock()),
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: denied });
  });
});

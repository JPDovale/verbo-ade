import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AccountService } from './account.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta privada com duas contas: uma por assinatura e uma com API key. */
function privateDir(): { dir: string; registry: RegistryRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'imago-account-'));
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

describe('AccountService', () => {
  test('[CNACCS-BUS-U01] prepares the home and the workspace of a subscription account, without reading a key', () => {
    const { dir, registry } = privateDir();
    const secrets = new MemoryMock({ 'claude-code-pessoal': 'sk-perdida' }, { read: denied });
    const service = new AccountService(registry, secrets, new FsAdapter(dir));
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
      },
    });
    expect(existsSync(join(dir, 'connections', 'claude-code-pessoal', 'home'))).toBe(true);
    expect(existsSync(join(dir, 'connections', 'claude-code-pessoal', 'workspace'))).toBe(true);
  });

  test('[CNACCS-BUS-U02] an api-key account carries its key in the environment', () => {
    const { dir, registry } = privateDir();
    const secrets = new MemoryMock({ 'codex-trabalho': 'sk-1' });
    const service = new AccountService(registry, secrets, new FsAdapter(dir));
    expect(service.execute('codex-trabalho')).toStrictEqual({
      ok: true,
      value: {
        connection: { id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' },
        environment: { home: join(dir, 'connections', 'codex-trabalho', 'home'), apiKey: 'sk-1' },
        workspace: join(dir, 'connections', 'codex-trabalho', 'workspace'),
      },
    });
  });

  test('[CNACCS-BUS-U03] an api-key account whose key is gone fails', () => {
    const { dir, registry } = privateDir();
    const service = new AccountService(registry, new MemoryMock(), new FsAdapter(dir));
    expect(service.execute('codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "codex-trabalho".' },
    });
  });

  test('[CNACCS-BUS-U04] an unknown account fails before any folder is created', () => {
    const { dir, registry } = privateDir();
    const service = new AccountService(registry, new MemoryMock(), new FsAdapter(dir));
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
    );
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: denied });
  });
});

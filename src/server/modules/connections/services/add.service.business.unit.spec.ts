import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { RegistryRepository } from '../repositories/registry.repository';
import { AddService } from './add.service';
import { ScriptedMock } from '../../../shared/providers/harness/mocks/scripted.mock';
import { RuntimeService } from './runtime.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-add-'));
  dirs.push(dir);
  return dir;
}

const keychainDown = { code: 'encryption-unavailable', message: 'Sem chaveiro.' };

describe('AddService', () => {
  test('[CNADDS-BUS-U01] registers a subscription account named after the provider and the label, with its home folder', () => {
    const dir = tempDir();
    const registry = new RegistryRepository(new FsAdapter(dir));
    const service = new AddService(
      registry,
      new MemoryMock(),
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({
        provider: 'claude-code',
        label: 'Conta Pessoal Açúcar',
        auth: 'subscription',
      }),
    ).toStrictEqual({
      ok: true,
      value: {
        id: 'claude-code-conta-pessoal-acucar',
        provider: 'claude-code',
        label: 'Conta Pessoal Açúcar',
        auth: 'subscription',
      },
    });
    expect(registry.list()).toStrictEqual({
      ok: true,
      value: [
        {
          id: 'claude-code-conta-pessoal-acucar',
          provider: 'claude-code',
          label: 'Conta Pessoal Açúcar',
          auth: 'subscription',
        },
      ],
    });
    expect(existsSync(join(dir, 'connections', 'claude-code-conta-pessoal-acucar', 'home'))).toBe(
      true,
    );
  });

  test('[CNADDS-BUS-U02] a subscription account never touches the secrets', () => {
    const dir = tempDir();
    const secrets = new MemoryMock({}, { save: keychainDown });
    const service = new AddService(
      new RegistryRepository(new FsAdapter(dir)),
      secrets,
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({ provider: 'codex', label: 'Casa', auth: 'subscription' }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' },
    });
  });

  test('[CNADDS-BUS-U03] keeps the api key of the account in the secrets, under the account id', () => {
    const dir = tempDir();
    const secrets = new MemoryMock();
    const service = new AddService(
      new RegistryRepository(new FsAdapter(dir)),
      secrets,
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({
        provider: 'codex',
        label: '  Trabalho  ',
        auth: 'api-key',
        apiKey: 'sk-1',
      }),
    ).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', provider: 'codex', label: '  Trabalho  ', auth: 'api-key' },
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({ ok: true, value: 'sk-1' });
    expect(existsSync(join(dir, 'connections', 'codex-trabalho', 'home'))).toBe(true);
  });

  test('[CNADDS-BUS-U04] refuses a label without letters or digits and registers nothing', () => {
    const dir = tempDir();
    const registry = new RegistryRepository(new FsAdapter(dir));
    const service = new AddService(
      registry,
      new MemoryMock(),
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({ provider: 'codex', label: ' !!! ', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'invalid-label', message: 'O rótulo precisa ter letras ou dígitos.' },
    });
    expect(registry.list()).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(dir, 'connections'))).toBe(false);
  });

  test('[CNADDS-BUS-U05] refuses a second account with the same id and keeps the first key', () => {
    const dir = tempDir();
    const secrets = new MemoryMock();
    const registry = new RegistryRepository(new FsAdapter(dir));
    const service = new AddService(
      registry,
      secrets,
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    service.execute({ provider: 'codex', label: 'Trabalho', auth: 'api-key', apiKey: 'sk-1' });
    expect(
      service.execute({ provider: 'codex', label: 'trabalho', auth: 'api-key', apiKey: 'sk-2' }),
    ).toStrictEqual({
      ok: false,
      error: { code: 'already-exists', message: 'Já existe uma conta "codex-trabalho".' },
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({ ok: true, value: 'sk-1' });
    expect(registry.list()).toStrictEqual({
      ok: true,
      value: [{ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' }],
    });
  });

  test('[CNADDS-BUS-U06] when the key cannot be kept, the account is taken out of the registry', () => {
    const dir = tempDir();
    const registry = new RegistryRepository(new FsAdapter(dir));
    const secrets = new MemoryMock({}, { save: keychainDown });
    const service = new AddService(
      registry,
      secrets,
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({ provider: 'codex', label: 'Trabalho', auth: 'api-key', apiKey: 'sk-1' }),
    ).toStrictEqual({ ok: false, error: keychainDown });
    expect(registry.list()).toStrictEqual({ ok: true, value: [] });
    expect(existsSync(join(dir, 'connections'))).toBe(false);
  });

  test('[CNADDS-BUS-U07] an unreadable registry fails the same way and keeps no key', () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'connections.yaml'), 'version: 0\nconnections: []\n');
    const secrets = new MemoryMock();
    const service = new AddService(
      new RegistryRepository(new FsAdapter(dir)),
      secrets,
      new FsAdapter(dir),
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({ provider: 'codex', label: 'Trabalho', auth: 'api-key', apiKey: 'sk-1' }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-connections',
        message: 'connections.yaml: version: Invalid input: expected 1',
      },
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "codex-trabalho".' },
    });
  });

  test('[CNADDS-BUS-U08] fails when the home folder cannot be prepared', () => {
    const dir = tempDir();
    const denied = { code: 'denied', message: 'Sem permissão.' };
    const folders = new FaultyMock(new FsAdapter(dir), { 'connections/codex-casa/home': denied });
    const service = new AddService(
      new RegistryRepository(new FsAdapter(dir)),
      new MemoryMock(),
      folders,
      new RuntimeService(new ScriptedMock(), new ScriptedMock({ harness: 'codex' })),
    );
    expect(
      service.execute({ provider: 'codex', label: 'Casa', auth: 'subscription' }),
    ).toStrictEqual({
      ok: false,
      error: denied,
    });
  });
});

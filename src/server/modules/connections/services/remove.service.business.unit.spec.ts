import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { BindingsRepository } from '../repositories/bindings.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { RemoveService } from './remove.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

/** Uma pasta privada com a conta `codex-trabalho` (pasta, chave e um agente ligado) e outra conta. */
function privateDir(): { dir: string; registry: RegistryRepository; bindings: BindingsRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-remove-'));
  dirs.push(dir);
  const documents = new FsAdapter(dir);
  const registry = new RegistryRepository(documents);
  const bindings = new BindingsRepository(documents);
  registry.add({ id: 'codex-trabalho', provider: 'codex', label: 'Trabalho', auth: 'api-key' });
  registry.add({ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' });
  documents.prepare('connections/codex-trabalho/home');
  bindings.bind('revisor', 'codex-trabalho');
  bindings.bind('autor', 'codex-casa');
  return { dir, registry, bindings };
}

const denied = { code: 'denied', message: 'Sem permissão.' };
const locked = { code: 'locked', message: 'Chaveiro bloqueado.' };

describe('RemoveService', () => {
  test('[CNREMS-BUS-U01] removes the account, its key, its MCP servers, its folder and the agents bound to it', () => {
    const { dir, registry, bindings } = privateDir();
    const secrets = new MemoryMock({ 'codex-trabalho': 'sk-1', 'mcp-codex-trabalho': '[]' });
    const service = new RemoveService(registry, secrets, new FsAdapter(dir), bindings);
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: true, value: 'codex-trabalho' });
    expect(registry.list()).toStrictEqual({
      ok: true,
      value: [{ id: 'codex-casa', provider: 'codex', label: 'Casa', auth: 'subscription' }],
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "codex-trabalho".' },
    });
    expect(secrets.read('mcp-codex-trabalho')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há segredo "mcp-codex-trabalho".' },
    });
    expect(existsSync(join(dir, 'connections', 'codex-trabalho'))).toBe(false);
    expect(bindings.all()).toStrictEqual({ ok: true, value: { autor: 'codex-casa' } });
  });

  test('[CNREMS-BUS-U02] an unknown account fails and nothing else is touched', () => {
    const { dir, registry, bindings } = privateDir();
    const secrets = new MemoryMock({ 'codex-trabalho': 'sk-1' });
    const service = new RemoveService(registry, secrets, new FsAdapter(dir), bindings);
    expect(service.execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
    expect(secrets.read('codex-trabalho')).toStrictEqual({ ok: true, value: 'sk-1' });
    expect(bindings.all()).toStrictEqual({
      ok: true,
      value: { revisor: 'codex-trabalho', autor: 'codex-casa' },
    });
  });

  test('[CNREMS-BUS-U03] a key that cannot be removed fails, after the folder and the bindings are cleaned', () => {
    const { dir, registry, bindings } = privateDir();
    const secrets = new MemoryMock({ 'codex-trabalho': 'sk-1' }, { remove: locked });
    const service = new RemoveService(registry, secrets, new FsAdapter(dir), bindings);
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: locked });
    expect(existsSync(join(dir, 'connections', 'codex-trabalho'))).toBe(false);
    expect(bindings.all()).toStrictEqual({ ok: true, value: { autor: 'codex-casa' } });
  });

  test('[CNREMS-BUS-U04] a folder that cannot be removed fails', () => {
    const { dir, registry, bindings } = privateDir();
    const folders = new FaultyMock(new FsAdapter(dir), { 'connections/codex-trabalho': denied });
    const service = new RemoveService(registry, new MemoryMock(), folders, bindings);
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: denied });
  });

  test('[CNREMS-BUS-U05] bindings that cannot be released fail', () => {
    const { dir, registry } = privateDir();
    const bindings = new BindingsRepository(
      new FaultyMock(new FsAdapter(dir), { 'bindings.yaml': denied }),
    );
    const service = new RemoveService(registry, new MemoryMock(), new FsAdapter(dir), bindings);
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: denied });
  });

  test('[CNREMS-BUS-U06] with several failures, the first one is the answer', () => {
    const { dir, registry, bindings } = privateDir();
    const secrets = new MemoryMock({}, { remove: locked });
    const folders = new FaultyMock(new FsAdapter(dir), { 'connections/codex-trabalho': denied });
    const service = new RemoveService(registry, secrets, folders, bindings);
    expect(service.execute('codex-trabalho')).toStrictEqual({ ok: false, error: locked });
  });
});

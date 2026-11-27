import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { ConfigureService } from './configure.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: {},
};

/** A conta `claude-casa`, sem servidores MCP. */
function world(): { mcps: McpsRepository; service: ConfigureService } {
  const dir = mkdtempSync(join(tmpdir(), 'imago-configure-'));
  dirs.push(dir);
  const registry = new RegistryRepository(new FsAdapter(dir));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const mcps = new McpsRepository(new MemoryMock());
  return { mcps, service: new ConfigureService(registry, mcps) };
}

describe('ConfigureService', () => {
  test('[CNCFGS-BUS-U01] replaces the MCP servers of the account', () => {
    const { mcps, service } = world();
    expect(service.execute({ id: 'claude-casa', servers: [GITHUB] })).toStrictEqual({
      ok: true,
      value: { id: 'claude-casa', servers: [GITHUB] },
    });
    expect(mcps.list('claude-casa')).toStrictEqual({ ok: true, value: [GITHUB] });
  });

  test('[CNCFGS-BUS-U02] an unknown account saves nothing', () => {
    const { mcps, service } = world();
    expect(service.execute({ id: 'claude-fantasma', servers: [GITHUB] })).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "claude-fantasma".' },
    });
    expect(mcps.list('claude-fantasma')).toStrictEqual({ ok: true, value: [] });
  });
});

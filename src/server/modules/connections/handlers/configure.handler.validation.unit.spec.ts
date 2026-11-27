import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { ConfigureService } from '../services/configure.service';
import { ConfigureHandler } from './configure.handler';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const GITHUB = {
  name: 'github',
  transport: 'stdio' as const,
  command: 'npx',
  args: ['-y', 'server-github'],
  env: { GITHUB_TOKEN: 'ghp-1' },
};

/** A conta `claude-casa`, sem servidores MCP. */
function world(): { mcps: McpsRepository; handler: ConfigureHandler } {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-configure-handler-'));
  dirs.push(dir);
  const registry = new RegistryRepository(new FsAdapter(dir));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const mcps = new McpsRepository(new MemoryMock());
  return { mcps, handler: new ConfigureHandler(new ConfigureService(registry, mcps)) };
}

describe('ConfigureHandler (validation)', () => {
  test('[CNCFGH-VAL-U01] refuses two servers with the same name, and a server name with spaces', async () => {
    const { mcps, handler } = world();
    expect(await dispatch(handler, { id: 'claude-casa', servers: [GITHUB, GITHUB] })).toStrictEqual(
      {
        ok: false,
        error: { code: 'invalid-input', message: 'servers: Dois servidores MCP com o mesmo nome.' },
      },
    );
    expect(
      await dispatch(handler, { id: 'claude-casa', servers: [{ ...GITHUB, name: 'meu github' }] }),
    ).toStrictEqual({
      ok: false,
      error: {
        code: 'invalid-input',
        message: 'servers.0.name: Use letras, dígitos, hífens e sublinhados.',
      },
    });
    expect(mcps.list('claude-casa')).toStrictEqual({ ok: true, value: [] });
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { connectionsContract } from '../../../../shared/contracts/connections.contract';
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

describe('ConfigureHandler (contract)', () => {
  test('[CNCFGH-CTR-U01] serves the configure operation of the connections contract', () => {
    expect(world().handler.contract).toBe(connectionsContract.configure);
  });

  test('[CNCFGH-CTR-U02] what comes back through the IPC is the output of the contract', async () => {
    expect(await dispatch(world().handler, { id: 'claude-casa', servers: [GITHUB] })).toStrictEqual(
      {
        ok: true,
        value: { id: 'claude-casa', servers: [GITHUB] },
      },
    );
  });
});

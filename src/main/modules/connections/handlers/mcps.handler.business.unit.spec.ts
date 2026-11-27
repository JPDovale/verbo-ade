import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { McpsService } from '../services/mcps.service';
import { McpsHandler } from './mcps.handler';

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

/** A conta `claude-casa`, com o servidor `github`. */
function handler(): McpsHandler {
  const dir = mkdtempSync(join(tmpdir(), 'imago-mcps-handler-'));
  dirs.push(dir);
  const registry = new RegistryRepository(new FsAdapter(dir));
  registry.add({ id: 'claude-casa', provider: 'claude-code', label: 'Casa', auth: 'subscription' });
  const secrets = new MemoryMock({ 'mcp-claude-casa': JSON.stringify([GITHUB]) });
  return new McpsHandler(new McpsService(registry, new McpsRepository(secrets)));
}

describe('McpsHandler', () => {
  test('[CNMCPH-BUS-U01] answers the MCP servers of the account through the service', async () => {
    expect(await handler().handle({ id: 'claude-casa' })).toStrictEqual({
      ok: true,
      value: { id: 'claude-casa', servers: [GITHUB] },
    });
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { MemoryMock } from '../../../shared/providers/secrets/mocks/memory.mock';
import { McpsRepository } from '../repositories/mcps.repository';
import { RegistryRepository } from '../repositories/registry.repository';
import { McpsService } from './mcps.service';

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const LINEAR = {
  name: 'linear',
  transport: 'http' as const,
  url: 'https://mcp.linear.app/mcp',
  headers: { Authorization: 'Bearer lin-1' },
};

/** A conta `codex-trabalho`, com um servidor MCP. */
function service(): McpsService {
  const dir = mkdtempSync(join(tmpdir(), 'imago-mcps-'));
  dirs.push(dir);
  const registry = new RegistryRepository(new FsAdapter(dir));
  registry.add({
    id: 'codex-trabalho',
    provider: 'codex',
    label: 'Trabalho',
    auth: 'subscription',
  });
  const secrets = new MemoryMock({ 'mcp-codex-trabalho': JSON.stringify([LINEAR]) });
  return new McpsService(registry, new McpsRepository(secrets));
}

describe('McpsService', () => {
  test('[CNMCPS-BUS-U01] the MCP servers of the account', () => {
    expect(service().execute('codex-trabalho')).toStrictEqual({
      ok: true,
      value: { id: 'codex-trabalho', servers: [LINEAR] },
    });
  });

  test('[CNMCPS-BUS-U02] an unknown account fails', () => {
    expect(service().execute('codex-fantasma')).toStrictEqual({
      ok: false,
      error: { code: 'not-found', message: 'Não há conta "codex-fantasma".' },
    });
  });
});

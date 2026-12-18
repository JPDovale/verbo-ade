import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitsService } from '../services/limits.service';
import { LimitsHandler } from './limits.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limits-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitsHandler', () => {
  test('[MCLMS-BUS-U01] answers the limits of the machine through the service', async () => {
    const dir = folder();
    writeFileSync(join(dir, 'machine.yaml'), 'version: 1\nlimits:\n  tests: 2\n  commands: 6\n');
    const handler = new LimitsHandler(new LimitsService(new LimitsRepository(new FsAdapter(dir))));
    expect(await handler.handle({})).toStrictEqual({
      ok: true,
      value: { tests: 2, sandboxes: null, commands: 6, background: 8 },
    });
  });
});

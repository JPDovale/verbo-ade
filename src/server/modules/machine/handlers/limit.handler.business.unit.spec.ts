import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitService } from '../services/limit.service';
import { LimitHandler } from './limit.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limit-handler-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitHandler', () => {
  test('[MCLMT-BUS-U01] saves the limits of the machine through the service, and they are read back', async () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    const handler = new LimitHandler(new LimitService(limits, new RecordedMock()));
    expect(await handler.handle({ tests: 20, sandboxes: 1, commands: null })).toStrictEqual({
      ok: true,
      value: { tests: 20, sandboxes: 1, commands: null, background: 8 },
    });
    expect(limits.read()).toStrictEqual({
      ok: true,
      value: { tests: 20, sandboxes: 1, commands: null, background: 8 },
    });
  });

  test('[MCLMT-BUS-U02] a write that fails comes back as the error of the documents', async () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    const handler = new LimitHandler(new LimitService(limits, new RecordedMock()));
    expect(await handler.handle({ tests: 1, sandboxes: null, commands: 64 })).toStrictEqual({
      ok: false,
      error,
    });
  });

  test('[MCLMT-BUS-U03] saves the background limit, and a client that does not send it keeps the one saved', async () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    const handler = new LimitHandler(new LimitService(limits, new RecordedMock()));
    await handler.handle({ tests: null, sandboxes: null, commands: null, background: 32 });
    expect(await handler.handle({ tests: null, sandboxes: 2, commands: null })).toStrictEqual({
      ok: true,
      value: { tests: null, sandboxes: 2, commands: null, background: 32 },
    });
  });
});

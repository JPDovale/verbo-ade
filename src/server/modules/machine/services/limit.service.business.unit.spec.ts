import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitService } from './limit.service';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limit-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitService', () => {
  test('[MCLMTS-BUS-U01] saves the limits and tells the clients they changed', () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    const transport = new RecordedMock();
    expect(
      new LimitService(limits, transport).execute({ tests: 2, sandboxes: null, commands: 5 }),
    ).toStrictEqual({ ok: true, value: { tests: 2, sandboxes: null, commands: 5, background: 8 } });
    expect(transport.published).toStrictEqual([{ name: 'machine:changed', data: {} }]);
    expect(limits.read()).toStrictEqual({
      ok: true,
      value: { tests: 2, sandboxes: null, commands: 5, background: 8 },
    });
  });

  test('[MCLMTS-BUS-U02] a write that fails comes back as the error, and nothing is told', () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    const transport = new RecordedMock();
    expect(
      new LimitService(limits, transport).execute({ tests: 1, sandboxes: 1, commands: 1 }),
    ).toStrictEqual({ ok: false, error });
    expect(transport.published).toStrictEqual([]);
  });

  test('[MCLMTS-BUS-U03] without background (a client that does not know it) the one saved stays; changing it stops nothing that runs', () => {
    const dir = folder();
    const limits = new LimitsRepository(new FsAdapter(dir));
    const service = new LimitService(limits, new RecordedMock());
    service.execute({ tests: null, sandboxes: null, commands: null, background: 4 });
    expect(service.execute({ tests: 1, sandboxes: null, commands: null })).toStrictEqual({
      ok: true,
      value: { tests: 1, sandboxes: null, commands: null, background: 4 },
    });
    expect(limits.limit('background')).toBe(4);
  });
});

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { machineContract } from '../../../../shared/contracts/machine.contract';
import { dispatch } from '../../../../shared/kernel/dispatch';
import { FsAdapter } from '../../../shared/providers/documents/adapters/fs.adapter';
import { FaultyMock } from '../../../shared/providers/documents/mocks/faulty.mock';
import { RecordedMock } from '../../../shared/providers/transport/mocks/recorded.mock';
import { LimitsRepository } from '../repositories/limits.repository';
import { LimitService } from '../services/limit.service';
import { LimitHandler } from './limit.handler';

const roots: string[] = [];

function folder(): string {
  const dir = mkdtempSync(join(tmpdir(), 'verbo-machine-limit-contract-'));
  roots.push(dir);
  return dir;
}

afterEach(() => {
  roots.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

describe('LimitHandler (contract)', () => {
  test('[MCLMT-CTR-U01] serves the limit operation of the machine contract', () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    expect(new LimitHandler(new LimitService(limits, new RecordedMock())).contract).toBe(
      machineContract.limit,
    );
  });

  test('[MCLMT-CTR-U02] what comes back through the transport is the output of the contract', async () => {
    const limits = new LimitsRepository(new FsAdapter(folder()));
    const handler = new LimitHandler(new LimitService(limits, new RecordedMock()));
    expect(await dispatch(handler, { tests: 1, sandboxes: 20, commands: 64 })).toStrictEqual({
      ok: true,
      value: { tests: 1, sandboxes: 20, commands: 64, background: 8 },
    });
  });

  test('[MCLMT-CTR-U03] a write that fails comes back through the transport as the error', async () => {
    const error = { code: 'io-failed', message: 'disco cheio' };
    const limits = new LimitsRepository(
      new FaultyMock(new FsAdapter(folder()), { 'machine.yaml': error }),
    );
    const handler = new LimitHandler(new LimitService(limits, new RecordedMock()));
    expect(await dispatch(handler, { tests: null, sandboxes: null, commands: null })).toStrictEqual(
      { ok: false, error },
    );
  });
});
